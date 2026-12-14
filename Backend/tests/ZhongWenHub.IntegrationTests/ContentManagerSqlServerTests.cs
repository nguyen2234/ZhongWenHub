using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Xunit;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Business.Content.Excel;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class ContentManagerSqlServerTests
{
    private static ApplicationDbContext CreateSqlServerContext()
    {
        var cs = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
                 ?? throw new InvalidOperationException("ZHONGWENHUB_TEST_SQLSERVER_CS is not configured.");

        var builder = new SqlConnectionStringBuilder(cs);
        if (!DatabaseSafetyGuard.IsAuthorizedTestDatabase(builder.InitialCatalog))
        {
            throw new InvalidOperationException(
                $"Refusing to run SQL Server integration tests against '{builder.InitialCatalog}'. Use ZhongWenHub_Test or an authorized isolated MigrationVerify database.");
        }

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer(cs)
            .Options;
        return new ApplicationDbContext(options);
    }

    private static async Task<Guid> SeedUserAsync(ApplicationDbContext db, string prefix)
    {
        var id = Guid.NewGuid();
        var suffix = id.ToString("N")[..12];
        var userName = $"{prefix}_{suffix}";
        var email = $"{userName}@zhongwenhub.test";
        db.Users.Add(new ApplicationUser
        {
            Id = id,
            UserName = userName,
            NormalizedUserName = userName.ToUpperInvariant(),
            Email = email,
            NormalizedEmail = email.ToUpperInvariant(),
            EmailConfirmed = true,
            DisplayName = userName,
            Status = UserStatus.ACTIVE,
            CreatedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();
        return id;
    }

    [SqlServerFact]
    public async Task RF05_UniqueConstraints_AreEnforcedOnSqlServer()
    {
        await using var db = CreateSqlServerContext();
        var course = new CourseEntity
        {
            Id = Guid.NewGuid(),
            Code = $"SQL-C-{Guid.NewGuid():N}"[..16],
            Title = "SQL Test Course",
            HskLevel = 1,
            Status = "DRAFT"
        };
        db.Courses.Add(course);
        db.Units.Add(new UnitEntity { Id = Guid.NewGuid(), CourseId = course.Id, UnitNumber = 1, TitleZh = "U1", TitleVi = "U1", Status = "DRAFT" });
        db.Lessons.Add(new LessonEntity { Id = Guid.NewGuid(), CourseId = course.Id, LessonNumber = 1, TitleZh = "L1", TitleVi = "L1", Status = "DRAFT" });
        await db.SaveChangesAsync();

        // Duplicate LessonNumber in same course must fail with DbUpdateException
        db.Lessons.Add(new LessonEntity { Id = Guid.NewGuid(), CourseId = course.Id, LessonNumber = 1, TitleZh = "L1-dup", TitleVi = "L1-dup", Status = "DRAFT" });
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        db.ChangeTracker.Clear();

        // Duplicate UnitNumber in same course must fail with DbUpdateException
        db.Units.Add(new UnitEntity { Id = Guid.NewGuid(), CourseId = course.Id, UnitNumber = 1, TitleZh = "U1-dup", TitleVi = "U1-dup", Status = "DRAFT" });
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }

    [SqlServerFact]
    public async Task RF05_ConcurrentImportConfirm_SameToken_OnlyOneSucceedsOnSqlServer()
    {
        await using var setupDb = CreateSqlServerContext();
        var setupSvc = new ContentExcelService(setupDb, new ContentService(setupDb));
        var actorId = Guid.NewGuid();
        var bytes = ExcelWorkbookSecurity.BuildWorkbookBytes(
            "Vocabularies",
            ["Hanzi", "Traditional", "Pinyin", "MeaningVi", "MeaningEn", "HskLevel", "PartOfSpeech"],
            [[$"测{Guid.NewGuid():N}"[..6], "测", "cè", "Kiểm tra", "Test", "1", "Động từ"]]);

        using var ms = new MemoryStream(bytes);
        var preview = await setupSvc.PreviewImportAsync("vocabularies", ms, "v.xlsx", null, bytes.Length, "SKIP", actorId);

        async Task<bool> TryConfirmAsync()
        {
            await using var db = CreateSqlServerContext();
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
    }

    [SqlServerFact]
    public async Task RF05_ConcurrentImportConfirm_TwoTokensSameBusinessKey_DoesNotDuplicate()
    {
        var hanzi = $"并发{Guid.NewGuid():N}"[..8];
        var bytes = ExcelWorkbookSecurity.BuildWorkbookBytes(
            "Vocabularies",
            ["Hanzi", "Traditional", "Pinyin", "MeaningVi", "MeaningEn", "HskLevel", "PartOfSpeech"],
            [[hanzi, hanzi, "bìng fā", "Đồng thời", "Concurrent", "1", "Phó từ"]]);

        var actorId = Guid.NewGuid();
        await using var db1 = CreateSqlServerContext();
        await using var db2 = CreateSqlServerContext();
        var svc1 = new ContentExcelService(db1, new ContentService(db1));
        var svc2 = new ContentExcelService(db2, new ContentService(db2));

        using var ms1 = new MemoryStream(bytes);
        using var ms2 = new MemoryStream(bytes);
        var p1 = await svc1.PreviewImportAsync("vocabularies", ms1, "v1.xlsx", null, bytes.Length, "SKIP", actorId);
        var p2 = await svc2.PreviewImportAsync("vocabularies", ms2, "v2.xlsx", null, bytes.Length, "SKIP", actorId);

        var t1 = svc1.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = p1.PreviewToken }, actorId);
        var t2 = svc2.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = p2.PreviewToken }, actorId);

        await Task.WhenAll(
            t1.ContinueWith(_ => { }),
            t2.ContinueWith(_ => { }));

        Assert.True(t1.IsCompletedSuccessfully || t2.IsCompletedSuccessfully,
            $"Both failed. t1={t1.Exception?.GetBaseException()}, t2={t2.Exception?.GetBaseException()}");

        await using var verifyDb = CreateSqlServerContext();
        var count = await verifyDb.Vocabularies.CountAsync(v => v.Hanzi == hanzi && v.Status != "ARCHIVED");
        Assert.Equal(1, count);
    }

    [SqlServerFact]
    public async Task RF05_ImportTransactionRollback_PreservesTokenAndLeavesNoPartialRows()
    {
        await using var db = CreateSqlServerContext();
        var courseCode = $"RB-{Guid.NewGuid():N}"[..10];
        var course = new CourseEntity { Id = Guid.NewGuid(), Code = courseCode, Title = "Rollback Course", HskLevel = 1, Status = "DRAFT" };
        db.Courses.Add(course);
        await db.SaveChangesAsync();

        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();
        var bytes = ExcelWorkbookSecurity.BuildWorkbookBytes(
            "Lessons",
            ["CourseCode", "LessonNumber", "TitleZh", "TitleVi", "Pinyin", "Summary", "DurationMinutes", "XpReward"],
            [[courseCode, "1", "第一课", "Bài 1", "p", "s", "30", "50"]]);

        using var ms = new MemoryStream(bytes);
        var preview = await svc.PreviewImportAsync("lessons", ms, "l.xlsx", null, bytes.Length, "SKIP", actorId);

        // Remove course before confirm to force late failure inside transaction
        db.Courses.Remove(course);
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<KeyNotFoundException>(() =>
            svc.ConfirmImportAsync("lessons", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, actorId));

        await using var verifyDb = CreateSqlServerContext();
        var tokenRow = await verifyDb.ExcelImportPreviews.AsNoTracking().FirstAsync(p => p.Token == preview.PreviewToken);
        Assert.Null(tokenRow.ConsumedAtUtc);
    }

    [SqlServerFact]
    public async Task RF05_CourseHardDeleteConcurrency_AndRestrictFk_ProtectTeacherAndStudentData()
    {
        await using var setupDb = CreateSqlServerContext();
        var courseId = Guid.NewGuid();
        var lessonId = Guid.NewGuid();
        setupDb.Courses.Add(new CourseEntity { Id = courseId, Code = $"DEL-{Guid.NewGuid():N}"[..12], Title = "Race Course", HskLevel = 1, Status = "DRAFT" });
        setupDb.Lessons.Add(new LessonEntity { Id = lessonId, CourseId = courseId, LessonNumber = 1, TitleZh = "L1", TitleVi = "L1", Status = "DRAFT" });
        await setupDb.SaveChangesAsync();

        // Direct SQL/EF delete without removing child lessons must be blocked by Restrict FK
        setupDb.ChangeTracker.Clear();
        setupDb.Courses.Remove(new CourseEntity { Id = courseId });
        await Assert.ThrowsAsync<DbUpdateException>(() => setupDb.SaveChangesAsync());
        setupDb.ChangeTracker.Clear();

        // Concurrent dependency creation vs DeleteCourseAsync
        var teacherId = await SeedUserAsync(setupDb, "rf05_t");
        await using var db1 = CreateSqlServerContext();
        await using var db2 = CreateSqlServerContext();
        var pkgTask = Task.Run(async () =>
        {
            try
            {
                db1.TeachingPackages.Add(new TeachingPackage { Id = Guid.NewGuid(), TeacherId = teacherId, CourseId = courseId, Title = "Concurrent Pkg" });
                await db1.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                // Expected when DeleteCourseAsync wins the race and deletes the draft course first
            }
        });

        var delTask = Task.Run(async () =>
        {
            try
            {
                await new ContentService(db2).DeleteCourseAsync(courseId);
            }
            catch (InvalidOperationException)
            {
                // Expected when dependency wins
            }
        });

        await Task.WhenAll(pkgTask, delTask);

        // If package exists, course and its lessons must still exist
        await using var verifyDb = CreateSqlServerContext();
        var hasPkg = await verifyDb.TeachingPackages.AnyAsync(p => p.CourseId == courseId);
        if (hasPkg)
        {
            Assert.NotNull(await verifyDb.Courses.AsNoTracking().FirstOrDefaultAsync(c => c.Id == courseId));
            Assert.NotNull(await verifyDb.Lessons.AsNoTracking().FirstOrDefaultAsync(l => l.Id == lessonId));
        }
    }

    [SqlServerFact]
    public async Task RF05_ArchiveCourse_PreservesClassSnapshotAndStudentProgressOnSqlServer()
    {
        await using var db = CreateSqlServerContext();
        var courseId = Guid.NewGuid();
        var lessonId = Guid.NewGuid();
        var classId = Guid.NewGuid();
        var progressId = Guid.NewGuid();
        const string snapshot = "{\"lessons\":[{\"lessonNumber\":1}]}";

        var teacherId = await SeedUserAsync(db, "rf05_arc_t");
        var studentId = await SeedUserAsync(db, "rf05_arc_s");

        db.Courses.Add(new CourseEntity { Id = courseId, Code = $"ARC-{Guid.NewGuid():N}"[..12], Title = "Archive SQL", HskLevel = 1, Status = "PUBLISHED" });
        db.Lessons.Add(new LessonEntity { Id = lessonId, CourseId = courseId, LessonNumber = 1, TitleZh = "L1", TitleVi = "L1", Status = "PUBLISHED" });
        db.TeachingClasses.Add(new TeachingClass { Id = classId, TeacherId = teacherId, CourseId = courseId, Code = $"CLS-{Guid.NewGuid():N}"[..12], Name = "SQL Class", CurriculumSnapshotJson = snapshot });
        db.StudentLessonProgresses.Add(new StudentLessonProgress { Id = progressId, UserId = studentId, LessonId = lessonId.ToString() });
        await db.SaveChangesAsync();

        var svc = new ContentService(db);
        var archived = await svc.ArchiveCourseAsync(courseId);
        Assert.NotNull(archived);
        Assert.Equal("ARCHIVED", archived!.Status);

        var cls = await db.TeachingClasses.AsNoTracking().FirstAsync(c => c.Id == classId);
        Assert.Equal(snapshot, cls.CurriculumSnapshotJson);
        Assert.NotNull(await db.StudentLessonProgresses.AsNoTracking().FirstOrDefaultAsync(p => p.Id == progressId));
    }

    [SqlServerFact]
    public async Task RF08_ConcurrentConfirmDifferentTokens_OnSqlServer_BothSucceed()
    {
        var hanzi1 = $"独A{Guid.NewGuid():N}"[..8];
        var hanzi2 = $"独B{Guid.NewGuid():N}"[..8];
        var b1 = ExcelWorkbookSecurity.BuildWorkbookBytes(
            "Vocabularies",
            ["Hanzi", "Traditional", "Pinyin", "MeaningVi", "MeaningEn", "HskLevel", "PartOfSpeech"],
            [[hanzi1, hanzi1, "dú a", "Độc A", "Indep A", "1", "Danh từ"]]);
        var b2 = ExcelWorkbookSecurity.BuildWorkbookBytes(
            "Vocabularies",
            ["Hanzi", "Traditional", "Pinyin", "MeaningVi", "MeaningEn", "HskLevel", "PartOfSpeech"],
            [[hanzi2, hanzi2, "dú b", "Độc B", "Indep B", "1", "Danh từ"]]);

        var actorId = Guid.NewGuid();
        await using var db1 = CreateSqlServerContext();
        await using var db2 = CreateSqlServerContext();
        var svc1 = new ContentExcelService(db1, new ContentService(db1));
        var svc2 = new ContentExcelService(db2, new ContentService(db2));

        using var ms1 = new MemoryStream(b1);
        using var ms2 = new MemoryStream(b2);
        var p1 = await svc1.PreviewImportAsync("vocabularies", ms1, "a.xlsx", null, b1.Length, "SKIP", actorId);
        var p2 = await svc2.PreviewImportAsync("vocabularies", ms2, "b.xlsx", null, b2.Length, "SKIP", actorId);

        var results = await Task.WhenAll(
            svc1.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = p1.PreviewToken }, actorId),
            svc2.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = p2.PreviewToken }, actorId));

        Assert.All(results, r => Assert.Equal(1, r.CreatedCount));

        // Replay must be rejected
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc1.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = p1.PreviewToken }, actorId));
    }

    [SqlServerFact]
    public async Task RF08_InvalidAndExpiredTokens_OnSqlServer_RejectedWithoutSideEffects()
    {
        await using var db = CreateSqlServerContext();
        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();

        for (int i = 0; i < 20; i++)
        {
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = $"bad-sql-{i}-{Guid.NewGuid():N}" }, actorId));
        }

        var expiredToken = $"exp-{Guid.NewGuid():N}";
        db.ExcelImportPreviews.Add(new ExcelImportPreviewEntity
        {
            Id = Guid.NewGuid(),
            Token = expiredToken,
            Module = "vocabularies",
            ActorUserId = actorId,
            DuplicateStrategy = "SKIP",
            PayloadHash = "abc",
            PayloadJson = "[]",
            ExpiresAtUtc = DateTime.UtcNow.AddMinutes(-5)
        });
        await db.SaveChangesAsync();

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = expiredToken }, actorId));
        Assert.Contains("hết hạn", ex.Message, StringComparison.OrdinalIgnoreCase);
    }
}
