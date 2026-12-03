using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Content.Excel;

public sealed class ContentExcelService : IContentExcelService
{
    private sealed record CachedPreview(
        string Module,
        Guid ActorUserId,
        DateTime ExpiresAtUtc,
        List<Dictionary<string, string>> ValidRows);

    private static readonly ConcurrentDictionary<string, CachedPreview> PreviewCache = new();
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

            var isDuplicate = existingKeys.Contains(key);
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
            PruneExpiredCache();
            PreviewCache[token] = new CachedPreview(mod, actorUserId, expiresAt, validRowPayloads);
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
        var strategy = NormalizeDuplicateStrategy(dto.DuplicateStrategy);

        if (string.IsNullOrWhiteSpace(dto.PreviewToken) || !PreviewCache.TryGetValue(dto.PreviewToken, out var cached))
        {
            throw new InvalidOperationException("PreviewToken không hợp lệ hoặc đã được sử dụng.");
        }

        if (cached.ExpiresAtUtc < DateTime.UtcNow || cached.ActorUserId != actorUserId || !string.Equals(cached.Module, mod, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("PreviewToken đã hết hạn hoặc không khớp người dùng/module.");
        }

        if (!PreviewCache.TryRemove(dto.PreviewToken, out _))
        {
            throw new InvalidOperationException("PreviewToken đã được sử dụng.");
        }

        int created = 0, updated = 0, skipped = 0;

        if (_dbContext.Database.IsRelational())
        {
            await using var tx = await _dbContext.Database.BeginTransactionAsync(cancellationToken);
            (created, updated, skipped) = await ApplyImportRowsAsync(mod, cached.ValidRows, strategy, actorUserId, cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
        }
        else
        {
            (created, updated, skipped) = await ApplyImportRowsAsync(mod, cached.ValidRows, strategy, actorUserId, cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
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
        return mod switch
        {
            "vocabularies" => (await _dbContext.Vocabularies.AsNoTracking().Select(v => $"{v.Hanzi}|{v.Pinyin}|{v.HskLevel}").ToListAsync(cancellationToken)).ToHashSet(StringComparer.OrdinalIgnoreCase),
            "grammar" => (await _dbContext.GrammarPoints.AsNoTracking().Select(g => g.Code).ToListAsync(cancellationToken)).ToHashSet(StringComparer.OrdinalIgnoreCase),
            "question-bank" => (await _dbContext.Exercises.AsNoTracking().Select(e => $"{e.Title}|{e.HskLevel}").ToListAsync(cancellationToken)).ToHashSet(StringComparer.OrdinalIgnoreCase),
            "lessons" => (await _dbContext.Lessons.AsNoTracking().Include(l => l.Course).Select(l => $"{l.Course!.Code}|{l.LessonNumber}").ToListAsync(cancellationToken)).ToHashSet(StringComparer.OrdinalIgnoreCase),
            _ => []
        };
    }

    private static (string Key, List<string> Errors) ValidateModuleRow(string mod, Dictionary<string, string> row)
    {
        var errors = new List<string>();
        static string Get(Dictionary<string, string> r, string k) => r.TryGetValue(k, out var v) ? v : string.Empty;

        switch (mod)
        {
            case "vocabularies":
            {
                var hanzi = Get(row, "Hanzi");
                var pinyin = Get(row, "Pinyin");
                var meaning = Get(row, "MeaningVi");
                var hskStr = Get(row, "HskLevel");
                if (string.IsNullOrWhiteSpace(hanzi)) errors.Add("Thiếu Hanzi.");
                if (string.IsNullOrWhiteSpace(pinyin)) errors.Add("Thiếu Pinyin.");
                if (string.IsNullOrWhiteSpace(meaning)) errors.Add("Thiếu MeaningVi.");
                if (!int.TryParse(hskStr, out var hsk) || hsk < 1 || hsk > 6) errors.Add("HskLevel phải từ 1 đến 6.");
                return ($"{hanzi}|{pinyin}|{hskStr}", errors);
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
                return (code, errors);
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
                return ($"{title}|{hskStr}", errors);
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
                return ($"{courseCode}|{numStr}", errors);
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
        static string Get(Dictionary<string, string> r, string k) => r.TryGetValue(k, out var v) ? v : string.Empty;

        foreach (var r in rows)
        {
            switch (mod)
            {
                case "vocabularies":
                {
                    var hanzi = Get(r, "Hanzi");
                    var pinyin = Get(r, "Pinyin");
                    var hsk = int.Parse(Get(r, "HskLevel"));
                    var existing = await _dbContext.Vocabularies.FirstOrDefaultAsync(v => v.Hanzi == hanzi && v.Pinyin == pinyin && v.HskLevel == hsk, cancellationToken);
                    if (existing != null)
                    {
                        if (strategy != "UPDATE") { skipped++; continue; }
                        existing.MeaningVi = Get(r, "MeaningVi");
                        existing.MeaningEn = Get(r, "MeaningEn");
                        existing.Traditional = string.IsNullOrWhiteSpace(Get(r, "Traditional")) ? existing.Traditional : Get(r, "Traditional");
                        existing.PartOfSpeech = string.IsNullOrWhiteSpace(Get(r, "PartOfSpeech")) ? existing.PartOfSpeech : Get(r, "PartOfSpeech");
                        existing.UpdatedByUserId = actorUserId;
                        existing.UpdatedAt = DateTime.UtcNow;
                        updated++;
                    }
                    else
                    {
                        _dbContext.Vocabularies.Add(new VocabularyEntity
                        {
                            Id = Guid.NewGuid(),
                            Hanzi = hanzi,
                            Traditional = Get(r, "Traditional"),
                            Pinyin = pinyin,
                            MeaningVi = Get(r, "MeaningVi"),
                            MeaningEn = Get(r, "MeaningEn"),
                            HskLevel = hsk,
                            PartOfSpeech = Get(r, "PartOfSpeech"),
                            Status = "DRAFT",
                            UpdatedByUserId = actorUserId,
                            CreatedAt = DateTime.UtcNow
                        });
                        created++;
                    }
                    break;
                }
                case "grammar":
                {
                    var code = Get(r, "Code");
                    var existing = await _dbContext.GrammarPoints.FirstOrDefaultAsync(g => g.Code == code, cancellationToken);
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
                        updated++;
                    }
                    else
                    {
                        _dbContext.GrammarPoints.Add(new GrammarPointEntity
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
                        });
                        created++;
                    }
                    break;
                }
                case "question-bank":
                {
                    var title = Get(r, "Title");
                    var hsk = int.Parse(Get(r, "HskLevel"));
                    var existing = await _dbContext.Exercises.FirstOrDefaultAsync(e => e.Title == title && e.HskLevel == hsk, cancellationToken);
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
                        updated++;
                    }
                    else
                    {
                        _dbContext.Exercises.Add(new ExerciseEntity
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
                        });
                        created++;
                    }
                    break;
                }
                case "lessons":
                {
                    var courseCode = Get(r, "CourseCode");
                    var lessonNum = int.Parse(Get(r, "LessonNumber"));
                    var course = await _dbContext.Courses.FirstOrDefaultAsync(c => c.Code == courseCode, cancellationToken)
                        ?? throw new KeyNotFoundException($"Không tìm thấy giáo trình mã '{courseCode}'.");

                    var existing = await _dbContext.Lessons.FirstOrDefaultAsync(l => l.CourseId == course.Id && l.LessonNumber == lessonNum, cancellationToken);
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
                        updated++;
                    }
                    else
                    {
                        _dbContext.Lessons.Add(new LessonEntity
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
                        });
                        created++;
                    }
                    break;
                }
            }
        }

        return (created, updated, skipped);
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
        return s == "UPDATE" ? "UPDATE" : "SKIP";
    }

    private static void PruneExpiredCache()
    {
        var now = DateTime.UtcNow;
        foreach (var kv in PreviewCache)
        {
            if (kv.Value.ExpiresAtUtc < now) PreviewCache.TryRemove(kv.Key, out _);
        }
    }
}
