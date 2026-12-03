using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using Xunit;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Business.Content.Excel;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class ContentExcelImportIntegrityTests
{
    private static ApplicationDbContext CreateDb(string? dbName = null)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName ?? $"ContentExcelIntegrity_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    private static byte[] BuildXlsx(string sheetName, string[] headers, string[][] rows)
    {
        return ExcelWorkbookSecurity.BuildWorkbookBytes(sheetName, headers, rows);
    }

    [Theory]
    [InlineData("SKIP", 1, 0, 1)]
    [InlineData("UPDATE", 1, 1, 0)]
    public async Task RF02_DuplicateInSameWorkbook_IsDetectedAndHandledDeterministically(
        string strategy,
        int expectedCreated,
        int expectedUpdated,
        int expectedSkipped)
    {
        await using var db = CreateDb();
        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();

        var bytes = BuildXlsx(
            "Vocabularies",
            ["Hanzi", "Traditional", "Pinyin", "MeaningVi", "MeaningEn", "HskLevel", "PartOfSpeech"],
            [
                ["你好", "你好", "nǐ hǎo", "Xin chào 1", "Hello 1", "1", "Thán từ"],
                ["你好", "你好", "nǐ  hǎo", "Xin chào 2", "Hello 2", "1", "Thán từ"]
            ]);

        using var ms = new MemoryStream(bytes);
        var preview = await svc.PreviewImportAsync("vocabularies", ms, "dup.xlsx", null, bytes.Length, strategy, actorId);

        Assert.True(preview.CanConfirm);
        Assert.Equal(1, preview.CreateCount);
        Assert.Equal(strategy == "UPDATE" ? 1 : 0, preview.UpdateCount);
        Assert.Equal(strategy == "SKIP" ? 1 : 0, preview.SkipCount);

        var commit = await svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto
        {
            PreviewToken = preview.PreviewToken,
            DuplicateStrategy = strategy
        }, actorId);

        Assert.Equal(expectedCreated, commit.CreatedCount);
        Assert.Equal(expectedUpdated, commit.UpdatedCount);
        Assert.Equal(expectedSkipped, commit.SkippedCount);

        var all = await db.Vocabularies.ToListAsync();
        Assert.Single(all);
        Assert.Equal(strategy == "UPDATE" ? "Xin chào 2" : "Xin chào 1", all[0].MeaningVi);
    }

    [Fact]
    public async Task RF02_DuplicateInSameWorkbook_WorksForGrammarQuestionBankAndLessons()
    {
        await using var db = CreateDb();
        db.Courses.Add(new CourseEntity { Id = Guid.NewGuid(), Code = "HSK1", Title = "HSK 1", HskLevel = 1, Status = "DRAFT" });
        await db.SaveChangesAsync();

        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();

        // Grammar
        var gBytes = BuildXlsx("Grammar",
            ["Code", "Title", "PinyinTitle", "HskLevel", "Category", "StructureFormula", "Explanation", "Difficulty"],
            [
                ["GR-1", "Title A", "p1", "1", "Cơ bản", "S+V", "Exp 1", "Dễ"],
                ["gr-1", "Title B", "p2", "1", "Cơ bản", "S+V", "Exp 2", "Dễ"]
            ]);
        using (var gms = new MemoryStream(gBytes))
        {
            var gp = await svc.PreviewImportAsync("grammar", gms, "g.xlsx", null, gBytes.Length, "SKIP", actorId);
            Assert.Equal(1, gp.CreateCount);
            Assert.Equal(1, gp.SkipCount);
            await svc.ConfirmImportAsync("grammar", new ConfirmExcelImportDto { PreviewToken = gp.PreviewToken }, actorId);
            Assert.Single(await db.GrammarPoints.ToListAsync());
        }

        // Question Bank
        var qBytes = BuildXlsx("QuestionBank",
            ["Title", "Type", "Skill", "HskLevel", "Difficulty", "Instruction", "PromptHanzi", "PromptPinyin", "OptionsPipe", "CorrectOptionIndex", "CorrectAnswer", "Explanation"],
            [
                ["Q1", "multiple-choice", "reading", "1", "EASY", "Inst", "好", "hao", "A|B", "0", "A", "Exp"],
                [" q1 ", "multiple-choice", "reading", "1", "EASY", "Inst", "好", "hao", "A|B", "0", "A", "Exp"]
            ]);
        using (var qms = new MemoryStream(qBytes))
        {
            var qp = await svc.PreviewImportAsync("question-bank", qms, "q.xlsx", null, qBytes.Length, "SKIP", actorId);
            Assert.Equal(1, qp.CreateCount);
            Assert.Equal(1, qp.SkipCount);
            await svc.ConfirmImportAsync("question-bank", new ConfirmExcelImportDto { PreviewToken = qp.PreviewToken }, actorId);
            Assert.Single(await db.Exercises.ToListAsync());
        }

        // Lessons
        var lBytes = BuildXlsx("Lessons",
            ["CourseCode", "LessonNumber", "TitleZh", "TitleVi", "Pinyin", "Summary", "DurationMinutes", "XpReward"],
            [
                ["HSK1", "1", "第一课", "Bài 1", "p", "s1", "30", "50"],
                ["hsk1", "1", "第一课 v2", "Bài 1 v2", "p", "s2", "30", "50"]
            ]);
        using (var lms = new MemoryStream(lBytes))
        {
            var lp = await svc.PreviewImportAsync("lessons", lms, "l.xlsx", null, lBytes.Length, "UPDATE", actorId);
            Assert.Equal(1, lp.CreateCount);
            Assert.Equal(1, lp.UpdateCount);
            await svc.ConfirmImportAsync("lessons", new ConfirmExcelImportDto { PreviewToken = lp.PreviewToken, DuplicateStrategy = "UPDATE" }, actorId);
            var lesson = await db.Lessons.SingleAsync();
            Assert.Equal("Bài 1 v2", lesson.TitleVi);
        }
    }

    [Fact]
    public async Task RF02_ConcurrentConfirmSameToken_OnlyOneSucceeds()
    {
        var dbName = $"ConcurrentToken_{Guid.NewGuid()}";
        await using var setupDb = CreateDb(dbName);
        var setupSvc = new ContentExcelService(setupDb, new ContentService(setupDb));
        var actorId = Guid.NewGuid();
        var bytes = setupSvc.GenerateTemplate("vocabularies");
        using var ms = new MemoryStream(bytes);
        var preview = await setupSvc.PreviewImportAsync("vocabularies", ms, "v.xlsx", null, bytes.Length, "SKIP", actorId);

        async Task<bool> TryConfirmAsync()
        {
            await using var db = CreateDb(dbName);
            var svc = new ContentExcelService(db, new ContentService(db));
            try
            {
                await svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, actorId);
                return true;
            }
            catch (InvalidOperationException)
            {
                return false;
            }
        }

        var results = await Task.WhenAll(TryConfirmAsync(), TryConfirmAsync());
        Assert.Equal(1, results.Count(r => r));
        Assert.Equal(1, results.Count(r => !r));
        Assert.Single(await setupDb.Vocabularies.ToListAsync());
    }

    [Fact]
    public async Task RF02_DataChangedAfterPreview_TwoTokensSameKey_RevalidatesAndDoesNotDuplicate()
    {
        await using var db = CreateDb();
        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();

        var bytes = svc.GenerateTemplate("vocabularies");
        using var ms1 = new MemoryStream(bytes);
        using var ms2 = new MemoryStream(bytes);

        var preview1 = await svc.PreviewImportAsync("vocabularies", ms1, "v1.xlsx", null, bytes.Length, "SKIP", actorId);
        var preview2 = await svc.PreviewImportAsync("vocabularies", ms2, "v2.xlsx", null, bytes.Length, "SKIP", actorId);

        Assert.Equal(1, preview1.CreateCount);
        Assert.Equal(1, preview2.CreateCount);

        var c1 = await svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview1.PreviewToken }, actorId);
        var c2 = await svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview2.PreviewToken }, actorId);

        Assert.Equal(1, c1.CreatedCount);
        Assert.Equal(0, c2.CreatedCount);
        Assert.Equal(1, c2.SkippedCount);
        Assert.Single(await db.Vocabularies.ToListAsync());
    }

    [Fact]
    public async Task RF02_TokenValidation_ExpiredWrongUserWrongModuleAndStrategyTamper_AreRejected()
    {
        await using var db = CreateDb();
        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();
        var bytes = svc.GenerateTemplate("vocabularies");
        using var ms = new MemoryStream(bytes);
        var preview = await svc.PreviewImportAsync("vocabularies", ms, "v.xlsx", null, bytes.Length, "SKIP", actorId);

        // Wrong user
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, Guid.NewGuid()));

        // Wrong module
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.ConfirmImportAsync("grammar", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, actorId));

        // Strategy tamper
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken, DuplicateStrategy = "UPDATE" }, actorId));

        // Expired token
        var row = await db.ExcelImportPreviews.FirstAsync(p => p.Token == preview.PreviewToken);
        row.ExpiresAtUtc = DateTime.UtcNow.AddMinutes(-1);
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, actorId));
    }

    [Fact]
    public async Task RF02_LessonImportUpdate_DoesNotModifyExistingTeachingClassSnapshot()
    {
        await using var db = CreateDb();
        var courseId = Guid.NewGuid();
        db.Courses.Add(new CourseEntity { Id = courseId, Code = "HSK1", Title = "HSK 1", HskLevel = 1, Status = "PUBLISHED" });
        db.Lessons.Add(new LessonEntity { Id = Guid.NewGuid(), CourseId = courseId, LessonNumber = 1, TitleZh = "Old", TitleVi = "Cũ", Status = "PUBLISHED" });
        const string frozenSnapshot = "{\"lessons\":[{\"lessonNumber\":1,\"titleVi\":\"Cũ\"}]}";
        db.TeachingClasses.Add(new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = Guid.NewGuid(),
            CourseId = courseId,
            Code = "CLS-01",
            Name = "Class 1",
            CurriculumVersion = 1,
            CurriculumSnapshotJson = frozenSnapshot
        });
        await db.SaveChangesAsync();

        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();
        var bytes = svc.GenerateTemplate("lessons");
        using var ms = new MemoryStream(bytes);
        var preview = await svc.PreviewImportAsync("lessons", ms, "lessons.xlsx", null, bytes.Length, "UPDATE", actorId);
        await svc.ConfirmImportAsync("lessons", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken, DuplicateStrategy = "UPDATE" }, actorId);

        var cls = await db.TeachingClasses.SingleAsync();
        Assert.Equal(frozenSnapshot, cls.CurriculumSnapshotJson);
    }

    [Fact]
    public async Task RF08_NoUnboundedTokenLockDictionary_AndManyInvalidTokensDoNotGrowResources()
    {
        var dictFields = typeof(ContentExcelService)
            .GetFields(System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public)
            .Where(f => f.FieldType.IsGenericType && f.FieldType.GetGenericTypeDefinition() == typeof(System.Collections.Concurrent.ConcurrentDictionary<,>))
            .ToList();
        Assert.Empty(dictFields);

        var stripeField = typeof(ContentExcelService)
            .GetField("InMemoryTokenStripes", System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.NonPublic);
        Assert.NotNull(stripeField);
        var stripes = Assert.IsType<System.Threading.SemaphoreSlim[]>(stripeField!.GetValue(null));
        Assert.Equal(64, stripes.Length);

        await using var db = CreateDb();
        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();

        for (int i = 0; i < 300; i++)
        {
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = $"invalid-{i}-{Guid.NewGuid():N}" }, actorId));
        }

        Assert.Equal(64, stripes.Length);
        Assert.All(stripes, s => Assert.Equal(1, s.CurrentCount));
    }

    [Fact]
    public async Task RF08_ManyCompletedValidTokens_ReleaseAllResourcesAndBlockReplay()
    {
        var dbName = $"RF08_Valid_{Guid.NewGuid()}";
        var actorId = Guid.NewGuid();

        for (int i = 0; i < 80; i++)
        {
            await using var db = CreateDb(dbName);
            var svc = new ContentExcelService(db, new ContentService(db));
            var bytes = ExcelWorkbookSecurity.BuildWorkbookBytes(
                "Vocabularies",
                ["Hanzi", "Traditional", "Pinyin", "MeaningVi", "MeaningEn", "HskLevel", "PartOfSpeech"],
                [[$"词{i}", $"词{i}", $"ci{i}", $"Nghĩa {i}", $"Meaning {i}", "1", "Danh từ"]]);
            using var ms = new MemoryStream(bytes);
            var preview = await svc.PreviewImportAsync("vocabularies", ms, $"v{i}.xlsx", null, bytes.Length, "SKIP", actorId);
            var commit = await svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, actorId);
            Assert.Equal(1, commit.CreatedCount);

            // Replay must fail
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, actorId));
        }

        var stripeField = typeof(ContentExcelService)
            .GetField("InMemoryTokenStripes", System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.NonPublic);
        var stripes = Assert.IsType<System.Threading.SemaphoreSlim[]>(stripeField!.GetValue(null));
        Assert.All(stripes, s => Assert.Equal(1, s.CurrentCount));
    }

    [Fact]
    public async Task RF08_ConcurrentConfirmDifferentTokens_SucceedsIndependently()
    {
        var dbName = $"RF08_Conc_{Guid.NewGuid()}";
        var actorId = Guid.NewGuid();
        string token1;
        string token2;

        await using (var setupDb = CreateDb(dbName))
        {
            var svc = new ContentExcelService(setupDb, new ContentService(setupDb));
            var b1 = ExcelWorkbookSecurity.BuildWorkbookBytes(
                "Vocabularies",
                ["Hanzi", "Traditional", "Pinyin", "MeaningVi", "MeaningEn", "HskLevel", "PartOfSpeech"],
                [["独立一", "独立一", "dú lì yī", "Độc lập 1", "Indep 1", "1", "Danh từ"]]);
            var b2 = ExcelWorkbookSecurity.BuildWorkbookBytes(
                "Vocabularies",
                ["Hanzi", "Traditional", "Pinyin", "MeaningVi", "MeaningEn", "HskLevel", "PartOfSpeech"],
                [["独立二", "独立二", "dú lì èr", "Độc lập 2", "Indep 2", "1", "Danh từ"]]);

            using var ms1 = new MemoryStream(b1);
            using var ms2 = new MemoryStream(b2);
            token1 = (await svc.PreviewImportAsync("vocabularies", ms1, "1.xlsx", null, b1.Length, "SKIP", actorId)).PreviewToken;
            token2 = (await svc.PreviewImportAsync("vocabularies", ms2, "2.xlsx", null, b2.Length, "SKIP", actorId)).PreviewToken;
        }

        await using var db1 = CreateDb(dbName);
        await using var db2 = CreateDb(dbName);
        var svc1 = new ContentExcelService(db1, new ContentService(db1));
        var svc2 = new ContentExcelService(db2, new ContentService(db2));

        var results = await Task.WhenAll(
            svc1.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = token1 }, actorId),
            svc2.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = token2 }, actorId));

        Assert.All(results, r => Assert.Equal(1, r.CreatedCount));
    }
}
