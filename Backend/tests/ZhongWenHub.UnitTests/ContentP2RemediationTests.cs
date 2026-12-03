using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using Xunit;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Business.Content.Excel;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class ContentP2RemediationTests
{
    private static ApplicationDbContext CreateDb(string? dbName = null)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName ?? $"ContentP2_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task RF04_FIX04_PreviewTokenSurvivesAcrossInstancesAndPrunesExpired()
    {
        var dbName = $"CrossInstance_{Guid.NewGuid()}";
        var actorId = Guid.NewGuid();
        string token;

        // Instance 1 creates preview and also has an old expired token
        await using (var db1 = CreateDb(dbName))
        {
            db1.ExcelImportPreviews.Add(new ExcelImportPreviewEntity
            {
                Id = Guid.NewGuid(),
                Token = "expired-old-token",
                Module = "vocabularies",
                ActorUserId = actorId,
                DuplicateStrategy = "SKIP",
                PayloadHash = "abc",
                PayloadJson = "[]",
                ExpiresAtUtc = DateTime.UtcNow.AddMinutes(-30)
            });
            await db1.SaveChangesAsync();

            var svc1 = new ContentExcelService(db1, new ContentService(db1));
            var bytes = svc1.GenerateTemplate("vocabularies");
            using var ms = new MemoryStream(bytes);
            var preview = await svc1.PreviewImportAsync("vocabularies", ms, "v.xlsx", null, bytes.Length, "SKIP", actorId);
            token = preview.PreviewToken;

            Assert.Null(await db1.ExcelImportPreviews.FirstOrDefaultAsync(p => p.Token == "expired-old-token"));
        }

        // Instance 2 confirms using the same durable DB store
        await using (var db2 = CreateDb(dbName))
        {
            var svc2 = new ContentExcelService(db2, new ContentService(db2));
            var commit = await svc2.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = token }, actorId);
            Assert.Equal(1, commit.CreatedCount);
        }
    }

    [Fact]
    public async Task RF04_FIX05_RecoverableConfirmFailure_PreservesTokenForRetry()
    {
        await using var db = CreateDb();
        var course = new CourseEntity { Id = Guid.NewGuid(), Code = "HSK1", Title = "HSK 1", HskLevel = 1, Status = "DRAFT" };
        db.Courses.Add(course);
        await db.SaveChangesAsync();

        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();
        var bytes = svc.GenerateTemplate("lessons");
        using var ms = new MemoryStream(bytes);
        var preview = await svc.PreviewImportAsync("lessons", ms, "l.xlsx", null, bytes.Length, "SKIP", actorId);
        Assert.True(preview.CanConfirm);

        // Simulate course disappearing before confirm -> recoverable KeyNotFoundException
        db.Courses.Remove(course);
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<KeyNotFoundException>(() =>
            svc.ConfirmImportAsync("lessons", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, actorId));

        // Token must still be unconsumed; restore course and retry successfully
        db.Courses.Add(new CourseEntity { Id = Guid.NewGuid(), Code = "HSK1", Title = "HSK 1", HskLevel = 1, Status = "DRAFT" });
        await db.SaveChangesAsync();

        var commit = await svc.ConfirmImportAsync("lessons", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, actorId);
        Assert.Equal(1, commit.CreatedCount);
    }

    [Fact]
    public async Task RF04_FIX06_QuestionBankAndLessonsValidation_RejectsInvalidRowsAtPreview()
    {
        await using var db = CreateDb();
        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();

        // Question Bank invalid type, skill, difficulty, out-of-bounds index, answer mismatch
        var qbBytes = ExcelWorkbookSecurity.BuildWorkbookBytes(
            "QuestionBank",
            ["Title", "Type", "Skill", "HskLevel", "Difficulty", "Instruction", "PromptHanzi", "PromptPinyin", "OptionsPipe", "CorrectOptionIndex", "CorrectAnswer", "Explanation"],
            [
                ["Bad1", "invalid-type", "invalid-skill", "1", "ULTRA", "Inst", "好", "hao", "OnlyOne", "5", "Wrong", "Exp"],
                ["Bad2", "multiple-choice", "reading", "1", "EASY", "Inst", "好", "hao", "A|B", "0", "B", "Exp"]
            ]);
        using (var ms = new MemoryStream(qbBytes))
        {
            var preview = await svc.PreviewImportAsync("question-bank", ms, "qb.xlsx", null, qbBytes.Length, "SKIP", actorId);
            Assert.False(preview.CanConfirm);
            Assert.Equal(2, preview.ErrorCount);
            Assert.NotNull(preview.ErrorWorkbookBase64);
        }

        // Lessons with unknown CourseCode must fail at preview
        var lBytes = svc.GenerateTemplate("lessons");
        using (var lms = new MemoryStream(lBytes))
        {
            var preview = await svc.PreviewImportAsync("lessons", lms, "l.xlsx", null, lBytes.Length, "SKIP", actorId);
            Assert.False(preview.CanConfirm);
            Assert.Equal(1, preview.ErrorCount);
            Assert.Contains("HSK1", preview.Rows[0].Errors[0]);
        }
    }

    [Fact]
    public async Task RF04_FIX07_QualityMetrics_ValidatesFiltersAndAggregatesLargeDatasets()
    {
        await using var db = CreateDb();
        var svc = new ContentService(db);

        await Assert.ThrowsAsync<ArgumentException>(() => svc.GetQualityMetricsAsync(hskLevel: 0));
        await Assert.ThrowsAsync<ArgumentException>(() => svc.GetQualityMetricsAsync(hskLevel: 7));
        await Assert.ThrowsAsync<ArgumentException>(() => svc.GetQualityMetricsAsync(contentType: "INVALID_TYPE"));
        await Assert.ThrowsAsync<ArgumentException>(() => svc.GetQualityMetricsAsync(status: "BOGUS"));
        await Assert.ThrowsAsync<ArgumentException>(() => svc.GetQualityMetricsAsync(from: DateTime.UtcNow, to: DateTime.UtcNow.AddDays(-1)));

        // > 150 items to verify no 100-row cap
        for (int i = 0; i < 155; i++)
        {
            db.Vocabularies.Add(new VocabularyEntity
            {
                Id = Guid.NewGuid(),
                Hanzi = $"词{i}",
                Pinyin = $"ci{i}",
                MeaningVi = $"nghĩa {i}",
                HskLevel = (i % 6) + 1,
                Status = i % 2 == 0 ? "PUBLISHED" : "DRAFT",
                CreatedAt = DateTime.UtcNow
            });
        }
        await db.SaveChangesAsync();

        var metrics = await svc.GetQualityMetricsAsync(contentType: "VOCABULARY");
        Assert.Equal(155, metrics.TotalVocabularies);
        Assert.Equal(155, metrics.TotalContentItems);
        Assert.Equal(78, metrics.PublishedCount);
        Assert.Equal(77, metrics.DraftCount);
    }

    [Fact]
    public async Task RF04_FIX08_ExportHonoursSearchContentTypeAndModerationMultiModule()
    {
        await using var db = CreateDb();
        db.Courses.Add(new CourseEntity { Id = Guid.NewGuid(), Code = "HSK1", Title = "Khóa HSK 1", HskLevel = 1, Status = "PUBLISHED", CreatedAt = DateTime.UtcNow });
        db.Vocabularies.Add(new VocabularyEntity { Id = Guid.NewGuid(), Hanzi = "你好", Pinyin = "nǐ hǎo", MeaningVi = "Xin chào", HskLevel = 1, Status = "DRAFT", CreatedAt = DateTime.UtcNow });
        db.Vocabularies.Add(new VocabularyEntity { Id = Guid.NewGuid(), Hanzi = "=EVIL", Pinyin = "evil", MeaningVi = "Xấu", HskLevel = 2, Status = "DRAFT", CreatedAt = DateTime.UtcNow });
        await db.SaveChangesAsync();

        var svc = new ContentExcelService(db, new ContentService(db));

        // Search filter on vocabularies
        var vocabBytes = await svc.ExportModuleAsync("vocabularies", new ContentExcelExportFilterDto { Search = "Xin chào" });
        using (var ms = new MemoryStream(vocabBytes))
        using (var wb = new XLWorkbook(ms))
        {
            var ws = wb.Worksheets.First();
            Assert.Equal(2, ws.RangeUsed()!.RowCount()); // Header + 1 matching row
            Assert.Equal("你好", ws.Cell(2, 2).GetString());
        }

        // Moderation export includes both COURSE and VOCABULARY
        var modBytes = await svc.ExportModuleAsync("moderation", new ContentExcelExportFilterDto());
        using (var ms = new MemoryStream(modBytes))
        using (var wb = new XLWorkbook(ms))
        {
            var ws = wb.Worksheets.First();
            var types = Enumerable.Range(2, ws.RangeUsed()!.RowCount() - 1).Select(r => ws.Cell(r, 1).GetString()).ToList();
            Assert.Contains("COURSE", types);
            Assert.Contains("VOCABULARY", types);
        }

        // Quality metrics export honours ContentType filter
        var qmBytes = await svc.ExportModuleAsync("quality-metrics", new ContentExcelExportFilterDto { ContentType = "COURSE" });
        using (var ms = new MemoryStream(qmBytes))
        using (var wb = new XLWorkbook(ms))
        {
            var ws = wb.Worksheets.First();
            var totalRow = Enumerable.Range(2, ws.RangeUsed()!.RowCount() - 1)
                .First(r => ws.Cell(r, 1).GetString() == "TotalContentItems");
            Assert.Equal("1", ws.Cell(totalRow, 2).GetString());
        }
    }
}
