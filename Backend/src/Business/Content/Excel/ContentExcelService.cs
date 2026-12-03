using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Data;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Content.Excel;

public sealed class ContentExcelService : IContentExcelService
{
    private static readonly ConcurrentDictionary<string, SemaphoreSlim> TokenLocks = new(StringComparer.Ordinal);
    private readonly ApplicationDbContext _dbContext;
    private readonly IContentService _contentService;

    public ContentExcelService(ApplicationDbContext dbContext, IContentService contentService)
    {
        _dbContext = dbContext;
        _contentService = contentService;
    }

    public byte[] GenerateTemplate(string module)
    {
        var mod = NormalizeImportModule(module);
        return mod switch
        {
            "vocabularies" => ExcelWorkbookSecurity.BuildWorkbookBytes(
                "Vocabularies",
                ["Hanzi", "Traditional", "Pinyin", "MeaningVi", "MeaningEn", "HskLevel", "PartOfSpeech"],
                [["你好", "你好", "nǐ hǎo", "Xin chào", "Hello", "1", "Thán từ"]]),
            "grammar" => ExcelWorkbookSecurity.BuildWorkbookBytes(
                "Grammar",
                ["Code", "Title", "PinyinTitle", "HskLevel", "Category", "StructureFormula", "Explanation", "Difficulty"],
                [["GR-HSK1-01", "Câu chữ 是", "shì zì jù", "1", "Cơ bản", "Chủ ngữ + 是 + Danh từ", "Dùng để khẳng định danh tính hoặc tính chất.", "Dễ"]]),
            "question-bank" => ExcelWorkbookSecurity.BuildWorkbookBytes(
                "QuestionBank",
                ["Title", "Type", "Skill", "HskLevel", "Difficulty", "Instruction", "PromptHanzi", "PromptPinyin", "OptionsPipe", "CorrectOptionIndex", "CorrectAnswer", "Explanation"],
                [["Chọn nghĩa đúng của 你好", "multiple-choice", "reading", "1", "EASY", "Chọn đáp án đúng", "你好", "nǐ hǎo", "Xin chào|Tạm biệt|Cảm ơn|Xin lỗi", "0", "Xin chào", "你好 có nghĩa là Xin chào."]]),
            "lessons" => ExcelWorkbookSecurity.BuildWorkbookBytes(
                "Lessons",
                ["CourseCode", "LessonNumber", "TitleZh", "TitleVi", "Pinyin", "Summary", "DurationMinutes", "XpReward"],
                [["HSK1", "1", "第一课：你好", "Bài 1: Xin chào", "Dì yī kè: Nǐ hǎo", "Chào hỏi cơ bản trong tiếng Trung.", "30", "50"]]),
            _ => throw new ArgumentException($"Module '{module}' không hỗ trợ template import.")
        };
    }

    public async Task<ExcelImportPreviewDto> PreviewImportAsync(
        string module,
        Stream fileStream,
        string? fileName,
        string? contentType,
        long fileLength,
        string duplicateStrategy,
        Guid actorUserId,
        CancellationToken cancellationToken = default)
    {
        var mod = NormalizeImportModule(module);
        var strategy = NormalizeDuplicateStrategy(duplicateStrategy);

        ExcelWorkbookSecurity.ValidateFileMetadata(fileName, contentType, fileLength);
        using var buffered = ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(fileStream, cancellationToken: cancellationToken);
        using var wb = ExcelWorkbookSecurity.OpenValidatedWorkbook(buffered, cancellationToken: cancellationToken);

        var ws = wb.Worksheets.First();
        var used = ws.RangeUsed()!;
        var headerRow = used.FirstRow();
        var headers = headerRow.Cells()
            .Select((c, idx) => new { Name = c.GetString().Trim(), Index = idx + 1 })
            .Where(h => !string.IsNullOrWhiteSpace(h.Name))
            .ToDictionary(h => h.Name, h => h.Index, StringComparer.OrdinalIgnoreCase);

        var previewRows = new List<ExcelImportRowPreviewDto>();
        var validRowPayloads = new List<Dictionary<string, string>>();
        var errorWorkbookRows = new List<IReadOnlyList<string?>>();

        var existingKeys = await LoadExistingKeysAsync(mod, cancellationToken);
        var seenInWorkbook = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        int rowCount = used.RowCount();
        for (int r = 2; r <= rowCount; r++)
        {
            var rowValues = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            bool allBlank = true;
            foreach (var h in headers)
            {
                var val = used.Cell(r, h.Value).GetString().Trim();
                if (!string.IsNullOrEmpty(val)) allBlank = false;
                rowValues[h.Key] = val;
            }
            if (allBlank) continue;

            var (key, errors) = ValidateModuleRow(mod, rowValues);
            if (errors.Count > 0)
            {
                previewRows.Add(new ExcelImportRowPreviewDto
                {
                    RowNumber = r,
                    Action = "ERROR",
                    KeySummary = key,
                    Errors = errors
                });
                errorWorkbookRows.Add([r.ToString(), key, string.Join("; ", errors)]);
                continue;
            }

            var isDuplicate = existingKeys.Contains(key) || seenInWorkbook.Contains(key);
            seenInWorkbook.Add(key);

            var action = isDuplicate ? (strategy == "UPDATE" ? "UPDATE" : "SKIP") : "CREATE";
            previewRows.Add(new ExcelImportRowPreviewDto
            {
                RowNumber = r,
                Action = action,
                KeySummary = key,
                Errors = []
            });
            validRowPayloads.Add(rowValues);
        }

        var errorCount = previewRows.Count(x => x.Action == "ERROR");
        var canConfirm = errorCount == 0 && previewRows.Count > 0;
        var token = canConfirm ? Guid.NewGuid().ToString("N") : string.Empty;
        var expiresAt = DateTime.UtcNow.AddMinutes(15);

        if (canConfirm)
        {
            await PruneExpiredPreviewsAsync(cancellationToken);
            var payloadJson = JsonSerializer.Serialize(validRowPayloads);
            var payloadHash = ComputeSha256(payloadJson);

            _dbContext.ExcelImportPreviews.Add(new ExcelImportPreviewEntity
            {
                Id = Guid.NewGuid(),
                Token = token,
                Module = mod,
                ActorUserId = actorUserId,
                DuplicateStrategy = strategy,
                PayloadHash = payloadHash,
                PayloadJson = payloadJson,
                ExpiresAtUtc = expiresAt,
                CreatedAtUtc = DateTime.UtcNow
            });
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        string? errorBase64 = null;
        if (errorWorkbookRows.Count > 0)
        {
            var errBytes = ExcelWorkbookSecurity.BuildWorkbookBytes("Errors", ["RowNumber", "Key", "Errors"], errorWorkbookRows);
            errorBase64 = Convert.ToBase64String(errBytes);
        }

        return new ExcelImportPreviewDto
        {
            Module = mod,
            PreviewToken = token,
            ExpiresAtUtc = expiresAt,
            DuplicateStrategy = strategy,
            TotalRows = previewRows.Count,
            CreateCount = previewRows.Count(x => x.Action == "CREATE"),
            UpdateCount = previewRows.Count(x => x.Action == "UPDATE"),
            SkipCount = previewRows.Count(x => x.Action == "SKIP"),
            ErrorCount = errorCount,
            CanConfirm = canConfirm,
            ErrorWorkbookBase64 = errorBase64,
            Rows = previewRows
        };
    }

    public async Task<ExcelImportCommitResultDto> ConfirmImportAsync(
        string module,
        ConfirmExcelImportDto dto,
        Guid actorUserId,
        CancellationToken cancellationToken = default)
    {
        var mod = NormalizeImportModule(module);
        if (string.IsNullOrWhiteSpace(dto.PreviewToken))
        {
            throw new InvalidOperationException("PreviewToken không hợp lệ hoặc đã được sử dụng.");
        }

        var tokenLock = TokenLocks.GetOrAdd(dto.PreviewToken, _ => new SemaphoreSlim(1, 1));
        await tokenLock.WaitAsync(cancellationToken);
        try
        {
            if (_dbContext.Database.IsRelational())
            {
                await using var tx = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
                try
                {
                    var result = await ExecuteConfirmInsideScopeAsync(mod, dto, actorUserId, cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                    return result;
                }
                catch (DbUpdateException ex)
                {
                    await tx.RollbackAsync(cancellationToken);
                    _dbContext.ChangeTracker.Clear();
                    throw new InvalidOperationException("Xung đột dữ liệu hoặc vi phạm ràng buộc duy nhất khi xác nhận import. Vui lòng xem trước lại và thử lại.", ex);
                }
                catch
                {
                    await tx.RollbackAsync(cancellationToken);
                    throw;
                }
            }
            else
            {
                return await ExecuteConfirmInsideScopeAsync(mod, dto, actorUserId, cancellationToken);
            }
        }
        finally
        {
            tokenLock.Release();
        }
    }

    private async Task<ExcelImportCommitResultDto> ExecuteConfirmInsideScopeAsync(
        string mod,
        ConfirmExcelImportDto dto,
        Guid actorUserId,
        CancellationToken cancellationToken)
    {
        var preview = await _dbContext.ExcelImportPreviews
            .FirstOrDefaultAsync(p => p.Token == dto.PreviewToken, cancellationToken);

        if (preview == null || preview.ConsumedAtUtc.HasValue)
        {
            throw new InvalidOperationException("PreviewToken không hợp lệ hoặc đã được sử dụng.");
        }

        if (preview.ExpiresAtUtc < DateTime.UtcNow ||
            preview.ActorUserId != actorUserId ||
            !string.Equals(preview.Module, mod, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("PreviewToken đã hết hạn hoặc không khớp người dùng/module.");
        }

        if (!string.IsNullOrWhiteSpace(dto.DuplicateStrategy))
        {
            var requestedStrategy = NormalizeDuplicateStrategy(dto.DuplicateStrategy);
            if (!string.Equals(requestedStrategy, preview.DuplicateStrategy, StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("Chiến lược xử lý trùng lặp không khớp với bản xem trước.");
            }
        }

        if (!string.Equals(ComputeSha256(preview.PayloadJson), preview.PayloadHash, StringComparison.Ordinal))
        {
            throw new InvalidOperationException("Dữ liệu bản xem trước không toàn vẹn.");
        }

        var rows = JsonSerializer.Deserialize<List<Dictionary<string, string>>>(preview.PayloadJson)
            ?? throw new InvalidOperationException("Dữ liệu bản xem trước không hợp lệ.");

        var (created, updated, skipped) = await ApplyImportRowsAsync(
            mod,
            rows,
            preview.DuplicateStrategy,
            actorUserId,
            cancellationToken);

        preview.ConsumedAtUtc = DateTime.UtcNow;
        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            preview.ConsumedAtUtc = null;
            throw;
        }

        return new ExcelImportCommitResultDto
        {
            Module = mod,
            CreatedCount = created,
            UpdatedCount = updated,
            SkippedCount = skipped,
            DefaultStatus = "DRAFT",
            CommittedAtUtc = DateTime.UtcNow
        };
    }

    public async Task<byte[]> ExportModuleAsync(
        string module,
        ContentExcelExportFilterDto filter,
        CancellationToken cancellationToken = default)
    {
        var mod = (module ?? string.Empty).Trim().ToLowerInvariant();
        var selected = filter.SelectedIds?.ToHashSet();

        switch (mod)
        {
            case "vocabularies":
            {
                var q = _dbContext.Vocabularies.AsNoTracking().AsQueryable();
                if (filter.HskLevel.HasValue) q = q.Where(x => x.HskLevel == filter.HskLevel.Value);
                if (!string.IsNullOrWhiteSpace(filter.Status) && filter.Status != "ALL") q = q.Where(x => x.Status == filter.Status);
                if (selected is { Count: > 0 }) q = q.Where(x => selected.Contains(x.Id));
                var list = await q.OrderBy(x => x.HskLevel).ThenBy(x => x.Hanzi).ToListAsync(cancellationToken);
                return ExcelWorkbookSecurity.BuildWorkbookBytes(
                    "Vocabularies",
                    ["Id", "Hanzi", "Traditional", "Pinyin", "MeaningVi", "MeaningEn", "HskLevel", "PartOfSpeech", "Status"],
                    list.Select(v => (IReadOnlyList<string?>)[v.Id.ToString(), v.Hanzi, v.Traditional, v.Pinyin, v.MeaningVi, v.MeaningEn, v.HskLevel.ToString(), v.PartOfSpeech, v.Status]));
            }
            case "grammar":
            {
                var q = _dbContext.GrammarPoints.AsNoTracking().AsQueryable();
                if (filter.HskLevel.HasValue) q = q.Where(x => x.HskLevel == filter.HskLevel.Value);
                if (!string.IsNullOrWhiteSpace(filter.Status) && filter.Status != "ALL") q = q.Where(x => x.Status == filter.Status);
                if (selected is { Count: > 0 }) q = q.Where(x => selected.Contains(x.Id));
                var list = await q.OrderBy(x => x.HskLevel).ThenBy(x => x.Code).ToListAsync(cancellationToken);
                return ExcelWorkbookSecurity.BuildWorkbookBytes(
                    "Grammar",
                    ["Id", "Code", "Title", "PinyinTitle", "HskLevel", "Category", "StructureFormula", "Explanation", "Difficulty", "Status"],
                    list.Select(g => (IReadOnlyList<string?>)[g.Id.ToString(), g.Code, g.Title, g.PinyinTitle, g.HskLevel.ToString(), g.Category, g.StructureFormula, g.Explanation, g.Difficulty, g.Status]));
            }
            case "question-bank":
            {
                var q = _dbContext.Exercises.AsNoTracking().AsQueryable();
                if (filter.HskLevel.HasValue) q = q.Where(x => x.HskLevel == filter.HskLevel.Value);
                if (!string.IsNullOrWhiteSpace(filter.Status) && filter.Status != "ALL") q = q.Where(x => x.Status == filter.Status);
                if (selected is { Count: > 0 }) q = q.Where(x => selected.Contains(x.Id));
                var list = await q.OrderBy(x => x.HskLevel).ThenBy(x => x.Title).ToListAsync(cancellationToken);
                return ExcelWorkbookSecurity.BuildWorkbookBytes(
                    "QuestionBank",
                    ["Id", "Title", "Type", "Skill", "HskLevel", "Difficulty", "PromptHanzi", "PromptPinyin", "CorrectAnswer", "Status"],
                    list.Select(e => (IReadOnlyList<string?>)[e.Id.ToString(), e.Title, e.Type, e.Skill, e.HskLevel.ToString(), e.Difficulty, e.PromptHanzi, e.PromptPinyin, e.CorrectAnswer, e.Status]));
            }
            case "lessons":
            {
                var q = _dbContext.Lessons.AsNoTracking().Include(l => l.Course).AsQueryable();
                if (filter.HskLevel.HasValue) q = q.Where(l => l.Course != null && l.Course.HskLevel == filter.HskLevel.Value);
                if (!string.IsNullOrWhiteSpace(filter.Status) && filter.Status != "ALL") q = q.Where(l => l.Status == filter.Status);
                if (selected is { Count: > 0 }) q = q.Where(l => selected.Contains(l.Id));
                var list = await q.OrderBy(l => l.CourseId).ThenBy(l => l.LessonNumber).ToListAsync(cancellationToken);
                return ExcelWorkbookSecurity.BuildWorkbookBytes(
                    "Lessons",
                    ["Id", "CourseCode", "LessonNumber", "TitleZh", "TitleVi", "Pinyin", "Summary", "DurationMinutes", "XpReward", "Status"],
                    list.Select(l => (IReadOnlyList<string?>)[l.Id.ToString(), l.Course?.Code, l.LessonNumber.ToString(), l.TitleZh, l.TitleVi, l.Pinyin, l.Summary, l.DurationMinutes.ToString(), l.XpReward.ToString(), l.Status]));
            }
            case "curriculum":
            {
                var q = _dbContext.Courses.AsNoTracking().AsQueryable();
                if (filter.HskLevel.HasValue) q = q.Where(c => c.HskLevel == filter.HskLevel.Value);
                if (!string.IsNullOrWhiteSpace(filter.Status) && filter.Status != "ALL") q = q.Where(c => c.Status == filter.Status);
                if (selected is { Count: > 0 }) q = q.Where(c => selected.Contains(c.Id));
                var list = await q.OrderBy(c => c.OrderIndex).ToListAsync(cancellationToken);
                return ExcelWorkbookSecurity.BuildWorkbookBytes(
                    "Curriculum",
                    ["Id", "Code", "Title", "Description", "HskLevel", "Status", "OrderIndex"],
                    list.Select(c => (IReadOnlyList<string?>)[c.Id.ToString(), c.Code, c.Title, c.Description, c.HskLevel.ToString(), c.Status, c.OrderIndex.ToString()]));
            }
            case "exams":
            {
                var q = _dbContext.Exams.AsNoTracking().AsQueryable();
                if (filter.HskLevel.HasValue) q = q.Where(e => e.HskLevel == filter.HskLevel.Value);
                if (!string.IsNullOrWhiteSpace(filter.Status) && filter.Status != "ALL") q = q.Where(e => e.Status == filter.Status);
                if (selected is { Count: > 0 }) q = q.Where(e => selected.Contains(e.Id));
                var list = await q.OrderBy(e => e.HskLevel).ThenBy(e => e.Code).ToListAsync(cancellationToken);
                return ExcelWorkbookSecurity.BuildWorkbookBytes(
                    "Exams",
                    ["Id", "Code", "Title", "ExamType", "HskLevel", "DurationMinutes", "PassingScore", "Status"],
                    list.Select(e => (IReadOnlyList<string?>)[e.Id.ToString(), e.Code, e.Title, e.ExamType, e.HskLevel.ToString(), e.DurationMinutes.ToString(), e.PassingScore.ToString(), e.Status]));
            }
            case "moderation":
            {
                var lessonItems = await _dbContext.Lessons.AsNoTracking()
                    .Where(l => filter.Status == null || filter.Status == "ALL" || l.Status == filter.Status)
                    .Select(l => new { l.Id, l.TitleZh, l.Status, l.ReviewedAt })
                    .ToListAsync(cancellationToken);
                var lessons = lessonItems
                    .Select(l => (IReadOnlyList<string?>)["LESSON", l.Id.ToString(), l.TitleZh, l.Status, l.ReviewedAt.HasValue ? l.ReviewedAt.Value.ToString("O") : ""])
                    .ToList();
                return ExcelWorkbookSecurity.BuildWorkbookBytes("Moderation", ["Type", "Id", "Title", "Status", "ReviewedAt"], lessons);
            }
            case "quality-metrics":
            {
                var m = await _contentService.GetQualityMetricsAsync(filter.HskLevel, null, filter.Status, filter.From, filter.To, cancellationToken);
                IReadOnlyList<IReadOnlyList<string?>> rows =
                [
                    ["TotalContentItems", m.TotalContentItems.ToString()],
                    ["PublishedCount", m.PublishedCount.ToString()],
                    ["DraftCount", m.DraftCount.ToString()],
                    ["PendingReviewCount", m.PendingReviewCount.ToString()],
                    ["ArchivedCount", m.ArchivedCount.ToString()],
                    ["IncompleteCount", m.IncompleteCount.ToString()],
                    ["MissingRequiredFieldsCount", m.MissingRequiredFieldsCount.ToString()],
                    ["InvalidAnswerExercisesCount", m.InvalidAnswerExercisesCount.ToString()],
                    ["QualityPassRate", m.QualityPassRate?.ToString("0.0") ?? "N/A"],
                    ["QualityStatus", m.QualityStatus]
                ];
                return ExcelWorkbookSecurity.BuildWorkbookBytes("QualityMetrics", ["Metric", "Value"], rows);
            }
            default:
                throw new ArgumentException($"Module '{module}' không hỗ trợ export Excel.");
        }
    }

    private async Task<HashSet<string>> LoadExistingKeysAsync(string mod, CancellationToken cancellationToken)
    {
        switch (mod)
        {
            case "vocabularies":
            {
                var rows = await _dbContext.Vocabularies.AsNoTracking()
                    .Where(v => v.Status != "ARCHIVED")
                    .Select(v => new { v.HskLevel, v.Hanzi, v.Pinyin, v.NormalizedPinyin })
                    .ToListAsync(cancellationToken);
                return rows
                    .Select(v => BuildVocabularyKey(v.HskLevel, v.Hanzi, string.IsNullOrEmpty(v.NormalizedPinyin) ? v.Pinyin : v.NormalizedPinyin))
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);
            }
            case "grammar":
            {
                var rows = await _dbContext.GrammarPoints.AsNoTracking()
                    .Select(g => g.Code)
                    .ToListAsync(cancellationToken);
                return rows.Select(BuildGrammarKey).ToHashSet(StringComparer.OrdinalIgnoreCase);
            }
            case "question-bank":
            {
                var rows = await _dbContext.Exercises.AsNoTracking()
                    .Select(e => new { e.HskLevel, e.Title })
                    .ToListAsync(cancellationToken);
                return rows.Select(e => BuildQuestionBankKey(e.HskLevel, e.Title)).ToHashSet(StringComparer.OrdinalIgnoreCase);
            }
            case "lessons":
            {
                var rows = await _dbContext.Lessons.AsNoTracking()
                    .Include(l => l.Course)
                    .Where(l => l.Course != null)
                    .Select(l => new { CourseCode = l.Course!.Code, l.LessonNumber })
                    .ToListAsync(cancellationToken);
                return rows.Select(l => BuildLessonKey(l.CourseCode, l.LessonNumber)).ToHashSet(StringComparer.OrdinalIgnoreCase);
            }
            default:
                return [];
        }
    }

    private static (string Key, List<string> Errors) ValidateModuleRow(string mod, Dictionary<string, string> row)
    {
        var errors = new List<string>();
        static string Get(Dictionary<string, string> r, string k) => r.TryGetValue(k, out var v) ? v.Trim() : string.Empty;

        switch (mod)
        {
            case "vocabularies":
            {
                var hanzi = VocabularyKeyNormalizer.NormalizeHanzi(Get(row, "Hanzi"));
                var pinyin = Get(row, "Pinyin");
                var meaning = Get(row, "MeaningVi");
                var hskStr = Get(row, "HskLevel");
                if (string.IsNullOrWhiteSpace(hanzi)) errors.Add("Thiếu Hanzi.");
                if (string.IsNullOrWhiteSpace(pinyin)) errors.Add("Thiếu Pinyin.");
                if (string.IsNullOrWhiteSpace(meaning)) errors.Add("Thiếu MeaningVi.");
                if (!int.TryParse(hskStr, out var hsk) || hsk < 1 || hsk > 6) errors.Add("HskLevel phải từ 1 đến 6.");
                var key = int.TryParse(hskStr, out var parsedHsk)
                    ? BuildVocabularyKey(parsedHsk, hanzi, pinyin)
                    : $"{hskStr}|{hanzi}|{VocabularyKeyNormalizer.NormalizePinyin(pinyin)}";
                return (key, errors);
            }
            case "grammar":
            {
                var code = Get(row, "Code");
                var title = Get(row, "Title");
                var formula = Get(row, "StructureFormula");
                var exp = Get(row, "Explanation");
                var hskStr = Get(row, "HskLevel");
                if (string.IsNullOrWhiteSpace(code)) errors.Add("Thiếu Code.");
                if (string.IsNullOrWhiteSpace(title)) errors.Add("Thiếu Title.");
                if (string.IsNullOrWhiteSpace(formula)) errors.Add("Thiếu StructureFormula.");
                if (string.IsNullOrWhiteSpace(exp)) errors.Add("Thiếu Explanation.");
                if (!int.TryParse(hskStr, out var hsk) || hsk < 1 || hsk > 6) errors.Add("HskLevel phải từ 1 đến 6.");
                return (BuildGrammarKey(code), errors);
            }
            case "question-bank":
            {
                var title = Get(row, "Title");
                var hskStr = Get(row, "HskLevel");
                var ans = Get(row, "CorrectAnswer");
                var idxStr = Get(row, "CorrectOptionIndex");
                if (string.IsNullOrWhiteSpace(title)) errors.Add("Thiếu Title.");
                if (!int.TryParse(hskStr, out var hsk) || hsk < 1 || hsk > 6) errors.Add("HskLevel phải từ 1 đến 6.");
                if (string.IsNullOrWhiteSpace(ans) && !int.TryParse(idxStr, out _)) errors.Add("Thiếu đáp án hợp lệ (CorrectAnswer hoặc CorrectOptionIndex).");
                var key = int.TryParse(hskStr, out var parsedHsk)
                    ? BuildQuestionBankKey(parsedHsk, title)
                    : $"{hskStr}|{title.ToUpperInvariant()}";
                return (key, errors);
            }
            case "lessons":
            {
                var courseCode = Get(row, "CourseCode");
                var numStr = Get(row, "LessonNumber");
                var titleZh = Get(row, "TitleZh");
                var titleVi = Get(row, "TitleVi");
                if (string.IsNullOrWhiteSpace(courseCode)) errors.Add("Thiếu CourseCode.");
                if (!int.TryParse(numStr, out var num) || num < 1) errors.Add("LessonNumber phải >= 1.");
                if (string.IsNullOrWhiteSpace(titleZh)) errors.Add("Thiếu TitleZh.");
                if (string.IsNullOrWhiteSpace(titleVi)) errors.Add("Thiếu TitleVi.");
                var key = int.TryParse(numStr, out var parsedNum)
                    ? BuildLessonKey(courseCode, parsedNum)
                    : $"{courseCode.ToUpperInvariant()}|{numStr}";
                return (key, errors);
            }
            default:
                return (string.Empty, ["Module không hợp lệ."]);
        }
    }

    private async Task<(int Created, int Updated, int Skipped)> ApplyImportRowsAsync(
        string mod,
        List<Dictionary<string, string>> rows,
        string strategy,
        Guid actorUserId,
        CancellationToken cancellationToken)
    {
        int created = 0, updated = 0, skipped = 0;
        static string Get(Dictionary<string, string> r, string k) => r.TryGetValue(k, out var v) ? v.Trim() : string.Empty;

        var stagedVocabs = new Dictionary<string, VocabularyEntity>(StringComparer.OrdinalIgnoreCase);
        var stagedGrammar = new Dictionary<string, GrammarPointEntity>(StringComparer.OrdinalIgnoreCase);
        var stagedExercises = new Dictionary<string, ExerciseEntity>(StringComparer.OrdinalIgnoreCase);
        var stagedLessons = new Dictionary<string, LessonEntity>(StringComparer.OrdinalIgnoreCase);

        foreach (var r in rows)
        {
            switch (mod)
            {
                case "vocabularies":
                {
                    var hanzi = VocabularyKeyNormalizer.NormalizeHanzi(Get(r, "Hanzi"));
                    var pinyin = Get(r, "Pinyin");
                    var normPinyin = VocabularyKeyNormalizer.NormalizePinyin(pinyin);
                    var hsk = int.Parse(Get(r, "HskLevel"));
                    var key = BuildVocabularyKey(hsk, hanzi, normPinyin);

                    if (!stagedVocabs.TryGetValue(key, out var existing))
                    {
                        existing = await _dbContext.Vocabularies.FirstOrDefaultAsync(
                            v => v.HskLevel == hsk &&
                                 v.Hanzi == hanzi &&
                                 v.NormalizedPinyin == normPinyin &&
                                 v.NormalizedHomograph == "" &&
                                 v.Status != "ARCHIVED",
                            cancellationToken);
                    }

                    if (existing != null)
                    {
                        if (strategy != "UPDATE") { skipped++; continue; }
                        existing.MeaningVi = Get(r, "MeaningVi");
                        existing.MeaningEn = Get(r, "MeaningEn");
                        existing.Traditional = string.IsNullOrWhiteSpace(Get(r, "Traditional")) ? existing.Traditional : Get(r, "Traditional");
                        existing.PartOfSpeech = string.IsNullOrWhiteSpace(Get(r, "PartOfSpeech")) ? existing.PartOfSpeech : Get(r, "PartOfSpeech");
                        existing.UpdatedByUserId = actorUserId;
                        existing.UpdatedAt = DateTime.UtcNow;
                        stagedVocabs[key] = existing;
                        updated++;
                    }
                    else
                    {
                        var entity = new VocabularyEntity
                        {
                            Id = Guid.NewGuid(),
                            Hanzi = hanzi,
                            Traditional = Get(r, "Traditional"),
                            Pinyin = pinyin,
                            NormalizedPinyin = normPinyin,
                            NormalizedHomograph = string.Empty,
                            MeaningVi = Get(r, "MeaningVi"),
                            MeaningEn = Get(r, "MeaningEn"),
                            HskLevel = hsk,
                            PartOfSpeech = Get(r, "PartOfSpeech"),
                            Status = "DRAFT",
                            UpdatedByUserId = actorUserId,
                            CreatedAt = DateTime.UtcNow
                        };
                        _dbContext.Vocabularies.Add(entity);
                        stagedVocabs[key] = entity;
                        created++;
                    }
                    break;
                }
                case "grammar":
                {
                    var code = Get(r, "Code");
                    var key = BuildGrammarKey(code);
                    if (!stagedGrammar.TryGetValue(key, out var existing))
                    {
                        existing = await _dbContext.GrammarPoints.FirstOrDefaultAsync(
                            g => g.Code.ToLower() == code.ToLower(),
                            cancellationToken);
                    }

                    if (existing != null)
                    {
                        if (strategy != "UPDATE") { skipped++; continue; }
                        existing.Title = Get(r, "Title");
                        existing.PinyinTitle = Get(r, "PinyinTitle");
                        existing.HskLevel = int.Parse(Get(r, "HskLevel"));
                        existing.Category = string.IsNullOrWhiteSpace(Get(r, "Category")) ? existing.Category : Get(r, "Category");
                        existing.StructureFormula = Get(r, "StructureFormula");
                        existing.Explanation = Get(r, "Explanation");
                        existing.UpdatedByUserId = actorUserId;
                        existing.UpdatedAt = DateTime.UtcNow;
                        stagedGrammar[key] = existing;
                        updated++;
                    }
                    else
                    {
                        var entity = new GrammarPointEntity
                        {
                            Id = Guid.NewGuid(),
                            Code = code,
                            Title = Get(r, "Title"),
                            PinyinTitle = Get(r, "PinyinTitle"),
                            HskLevel = int.Parse(Get(r, "HskLevel")),
                            Category = string.IsNullOrWhiteSpace(Get(r, "Category")) ? "cơ bản" : Get(r, "Category"),
                            StructureFormula = Get(r, "StructureFormula"),
                            Explanation = Get(r, "Explanation"),
                            Difficulty = string.IsNullOrWhiteSpace(Get(r, "Difficulty")) ? "Dễ" : Get(r, "Difficulty"),
                            Status = "DRAFT",
                            UpdatedByUserId = actorUserId,
                            CreatedAt = DateTime.UtcNow
                        };
                        _dbContext.GrammarPoints.Add(entity);
                        stagedGrammar[key] = entity;
                        created++;
                    }
                    break;
                }
                case "question-bank":
                {
                    var title = Get(r, "Title");
                    var hsk = int.Parse(Get(r, "HskLevel"));
                    var key = BuildQuestionBankKey(hsk, title);
                    if (!stagedExercises.TryGetValue(key, out var existing))
                    {
                        existing = await _dbContext.Exercises.FirstOrDefaultAsync(
                            e => e.HskLevel == hsk && e.Title.ToLower() == title.ToLower(),
                            cancellationToken);
                    }

                    var optsRaw = Get(r, "OptionsPipe");
                    var optsJson = string.IsNullOrWhiteSpace(optsRaw) ? null : JsonSerializer.Serialize(optsRaw.Split('|', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries));
                    int? correctIdx = int.TryParse(Get(r, "CorrectOptionIndex"), out var ci) ? ci : null;

                    if (existing != null)
                    {
                        if (strategy != "UPDATE") { skipped++; continue; }
                        existing.Instruction = Get(r, "Instruction");
                        existing.PromptHanzi = Get(r, "PromptHanzi");
                        existing.PromptPinyin = Get(r, "PromptPinyin");
                        existing.OptionsJson = optsJson ?? existing.OptionsJson;
                        existing.CorrectOptionIndex = correctIdx ?? existing.CorrectOptionIndex;
                        existing.CorrectAnswer = Get(r, "CorrectAnswer");
                        existing.Explanation = Get(r, "Explanation");
                        existing.UpdatedAt = DateTime.UtcNow;
                        stagedExercises[key] = existing;
                        updated++;
                    }
                    else
                    {
                        var entity = new ExerciseEntity
                        {
                            Id = Guid.NewGuid(),
                            Title = title,
                            Type = string.IsNullOrWhiteSpace(Get(r, "Type")) ? "multiple-choice" : Get(r, "Type"),
                            Skill = string.IsNullOrWhiteSpace(Get(r, "Skill")) ? "reading" : Get(r, "Skill"),
                            HskLevel = hsk,
                            Difficulty = string.IsNullOrWhiteSpace(Get(r, "Difficulty")) ? "MEDIUM" : Get(r, "Difficulty"),
                            Instruction = Get(r, "Instruction"),
                            PromptHanzi = Get(r, "PromptHanzi"),
                            PromptPinyin = Get(r, "PromptPinyin"),
                            OptionsJson = optsJson,
                            CorrectOptionIndex = correctIdx,
                            CorrectAnswer = Get(r, "CorrectAnswer"),
                            Explanation = Get(r, "Explanation"),
                            Status = "DRAFT",
                            ReviewStatus = "DRAFT",
                            CreatedAt = DateTime.UtcNow
                        };
                        _dbContext.Exercises.Add(entity);
                        stagedExercises[key] = entity;
                        created++;
                    }
                    break;
                }
                case "lessons":
                {
                    var courseCode = Get(r, "CourseCode");
                    var lessonNum = int.Parse(Get(r, "LessonNumber"));
                    var course = await _dbContext.Courses.FirstOrDefaultAsync(c => c.Code.ToLower() == courseCode.ToLower(), cancellationToken)
                        ?? throw new KeyNotFoundException($"Không tìm thấy giáo trình mã '{courseCode}'.");

                    var key = BuildLessonKey(course.Code, lessonNum);
                    if (!stagedLessons.TryGetValue(key, out var existing))
                    {
                        existing = await _dbContext.Lessons.FirstOrDefaultAsync(l => l.CourseId == course.Id && l.LessonNumber == lessonNum, cancellationToken);
                    }

                    var duration = int.TryParse(Get(r, "DurationMinutes"), out var d) ? Math.Max(1, d) : 30;
                    var xp = int.TryParse(Get(r, "XpReward"), out var x) ? Math.Max(0, x) : 50;

                    if (existing != null)
                    {
                        if (strategy != "UPDATE") { skipped++; continue; }
                        existing.TitleZh = Get(r, "TitleZh");
                        existing.TitleVi = Get(r, "TitleVi");
                        existing.Pinyin = Get(r, "Pinyin");
                        existing.Summary = Get(r, "Summary");
                        existing.DurationMinutes = duration;
                        existing.XpReward = xp;
                        existing.UpdatedByUserId = actorUserId;
                        existing.UpdatedAt = DateTime.UtcNow;
                        stagedLessons[key] = existing;
                        updated++;
                    }
                    else
                    {
                        var entity = new LessonEntity
                        {
                            Id = Guid.NewGuid(),
                            CourseId = course.Id,
                            LessonNumber = lessonNum,
                            OrderIndex = lessonNum,
                            TitleZh = Get(r, "TitleZh"),
                            TitleVi = Get(r, "TitleVi"),
                            Pinyin = Get(r, "Pinyin"),
                            Summary = Get(r, "Summary"),
                            DurationMinutes = duration,
                            XpReward = xp,
                            Status = "DRAFT",
                            UpdatedByUserId = actorUserId,
                            CreatedAt = DateTime.UtcNow
                        };
                        _dbContext.Lessons.Add(entity);
                        stagedLessons[key] = entity;
                        created++;
                    }
                    break;
                }
            }
        }

        return (created, updated, skipped);
    }

    private async Task PruneExpiredPreviewsAsync(CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        var consumedCutoff = now.AddHours(-1);

        if (_dbContext.Database.IsRelational())
        {
            await _dbContext.ExcelImportPreviews
                .Where(p => p.ExpiresAtUtc < now || (p.ConsumedAtUtc != null && p.ConsumedAtUtc < consumedCutoff))
                .ExecuteDeleteAsync(cancellationToken);
        }
        else
        {
            var expired = await _dbContext.ExcelImportPreviews
                .Where(p => p.ExpiresAtUtc < now || (p.ConsumedAtUtc != null && p.ConsumedAtUtc < consumedCutoff))
                .ToListAsync(cancellationToken);
            if (expired.Count > 0)
            {
                _dbContext.ExcelImportPreviews.RemoveRange(expired);
            }
        }
    }

    private static string BuildVocabularyKey(int hskLevel, string hanzi, string pinyin) =>
        $"{hskLevel}|{VocabularyKeyNormalizer.NormalizeHanzi(hanzi)}|{VocabularyKeyNormalizer.NormalizePinyin(pinyin)}";

    private static string BuildGrammarKey(string code) =>
        code.Trim().ToUpperInvariant();

    private static string BuildQuestionBankKey(int hskLevel, string title) =>
        $"{hskLevel}|{title.Trim().ToUpperInvariant()}";

    private static string BuildLessonKey(string courseCode, int lessonNumber) =>
        $"{courseCode.Trim().ToUpperInvariant()}|{lessonNumber}";

    private static string ComputeSha256(string input)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes);
    }

    private static string NormalizeImportModule(string module)
    {
        var mod = (module ?? string.Empty).Trim().ToLowerInvariant();
        if (mod is "vocabularies" or "grammar" or "question-bank" or "lessons") return mod;
        throw new ArgumentException($"Module '{module}' không hỗ trợ import Excel.");
    }

    private static string NormalizeDuplicateStrategy(string strategy)
    {
        var s = (strategy ?? "SKIP").Trim().ToUpperInvariant();
        if (s is "SKIP" or "UPDATE") return s;
        throw new ArgumentException("DuplicateStrategy phải là SKIP hoặc UPDATE.");
    }
}
