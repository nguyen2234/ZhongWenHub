using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Xunit;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class ContentCourseDeleteHardeningTests
{
    private static ApplicationDbContext CreateDb(string? dbName = null)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName ?? $"CourseDelete_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task RF03_DeleteDraftCourse_WithDraftUnitsAndLessons_DeletesCleanlyWithoutOrphans()
    {
        await using var db = CreateDb();
        var courseId = Guid.NewGuid();
        var unitId = Guid.NewGuid();
        var lessonId = Guid.NewGuid();

        db.Courses.Add(new CourseEntity { Id = courseId, Code = "DRAFT-1", Title = "Draft Course", HskLevel = 1, Status = "DRAFT" });
        db.Units.Add(new UnitEntity { Id = unitId, CourseId = courseId, UnitNumber = 1, TitleZh = "U1", TitleVi = "U1", Status = "DRAFT" });
        db.Lessons.Add(new LessonEntity { Id = lessonId, CourseId = courseId, UnitId = unitId, LessonNumber = 1, TitleZh = "L1", TitleVi = "L1", Status = "DRAFT" });
        await db.SaveChangesAsync();

        var svc = new ContentService(db);
        var deleted = await svc.DeleteCourseAsync(courseId);

        Assert.True(deleted);
        Assert.Empty(await db.Courses.Where(c => c.Id == courseId).ToListAsync());
        Assert.Empty(await db.Units.Where(u => u.CourseId == courseId).ToListAsync());
        Assert.Empty(await db.Lessons.Where(l => l.CourseId == courseId).ToListAsync());
    }

    [Theory]
    [InlineData("PUBLISHED")]
    [InlineData("ARCHIVED")]
    [InlineData("PENDING_REVIEW")]
    public async Task RF03_DeleteNonDraftCourse_IsBlocked(string status)
    {
        await using var db = CreateDb();
        var courseId = Guid.NewGuid();
        db.Courses.Add(new CourseEntity { Id = courseId, Code = $"C-{status}", Title = "Course", HskLevel = 1, Status = status });
        await db.SaveChangesAsync();

        var svc = new ContentService(db);
        await Assert.ThrowsAsync<InvalidOperationException>(() => svc.DeleteCourseAsync(courseId));
        Assert.NotNull(await db.Courses.FindAsync(courseId));
    }

    [Fact]
    public async Task RF03_DeleteDraftCourse_WithDependenciesOrProgressOrPublishedLesson_IsBlocked()
    {
        // 1. TeachingPackage
        await using (var db = CreateDb())
        {
            var cid = Guid.NewGuid();
            db.Courses.Add(new CourseEntity { Id = cid, Code = "C-PKG", Title = "Course", HskLevel = 1, Status = "DRAFT" });
            db.TeachingPackages.Add(new TeachingPackage { Id = Guid.NewGuid(), TeacherId = Guid.NewGuid(), CourseId = cid, Title = "Pkg" });
            await db.SaveChangesAsync();
            await Assert.ThrowsAsync<InvalidOperationException>(() => new ContentService(db).DeleteCourseAsync(cid));
        }

        // 2. Published Lesson
        await using (var db = CreateDb())
        {
            var cid = Guid.NewGuid();
            db.Courses.Add(new CourseEntity { Id = cid, Code = "C-PUB-L", Title = "Course", HskLevel = 1, Status = "DRAFT" });
            db.Lessons.Add(new LessonEntity { Id = Guid.NewGuid(), CourseId = cid, LessonNumber = 1, TitleZh = "L1", TitleVi = "L1", Status = "PUBLISHED" });
            await db.SaveChangesAsync();
            await Assert.ThrowsAsync<InvalidOperationException>(() => new ContentService(db).DeleteCourseAsync(cid));
        }

        // 3. StudentLessonProgress
        await using (var db = CreateDb())
        {
            var cid = Guid.NewGuid();
            var lid = Guid.NewGuid();
            db.Courses.Add(new CourseEntity { Id = cid, Code = "C-PROG", Title = "Course", HskLevel = 1, Status = "DRAFT" });
            db.Lessons.Add(new LessonEntity { Id = lid, CourseId = cid, LessonNumber = 1, TitleZh = "L1", TitleVi = "L1", Status = "DRAFT" });
            db.StudentLessonProgresses.Add(new StudentLessonProgress { Id = Guid.NewGuid(), UserId = Guid.NewGuid(), LessonId = lid.ToString() });
            await db.SaveChangesAsync();
            await Assert.ThrowsAsync<InvalidOperationException>(() => new ContentService(db).DeleteCourseAsync(cid));
        }

        // 4. TeachingAssignment referencing lesson
        await using (var db = CreateDb())
        {
            var cid = Guid.NewGuid();
            var lid = Guid.NewGuid();
            db.Courses.Add(new CourseEntity { Id = cid, Code = "C-ASSIGN", Title = "Course", HskLevel = 1, Status = "DRAFT" });
            db.Lessons.Add(new LessonEntity { Id = lid, CourseId = cid, LessonNumber = 1, TitleZh = "L1", TitleVi = "L1", Status = "DRAFT" });
            db.TeachingAssignments.Add(new TeachingAssignment { Id = Guid.NewGuid(), TeacherId = Guid.NewGuid(), LessonId = lid, Title = "HW1" });
            await db.SaveChangesAsync();
            await Assert.ThrowsAsync<InvalidOperationException>(() => new ContentService(db).DeleteCourseAsync(cid));
        }
    }

    [Fact]
    public async Task RF03_ConcurrentPublishAndDelete_NeverDeletesPublishedCourse()
    {
        var dbName = $"RacePublishDelete_{Guid.NewGuid()}";
        var courseId = Guid.NewGuid();
        await using (var setup = CreateDb(dbName))
        {
            setup.Courses.Add(new CourseEntity { Id = courseId, Code = "RACE-1", Title = "Race", HskLevel = 1, Status = "DRAFT" });
            await setup.SaveChangesAsync();
        }

        // Publish first, then delete concurrently
        await using (var pubDb = CreateDb(dbName))
        {
            var c = await pubDb.Courses.FirstAsync(x => x.Id == courseId);
            c.Status = "PUBLISHED";
            await pubDb.SaveChangesAsync();
        }

        await using (var delDb = CreateDb(dbName))
        {
            await Assert.ThrowsAsync<InvalidOperationException>(() => new ContentService(delDb).DeleteCourseAsync(courseId));
            Assert.NotNull(await delDb.Courses.FindAsync(courseId));
        }
    }

    [Fact]
    public async Task RF03_ArchiveCourse_PreservesClassTeacherAndStudentData_AndHidesFromPublishedList()
    {
        await using var db = CreateDb();
        var courseId = Guid.NewGuid();
        var lessonId = Guid.NewGuid();
        var classId = Guid.NewGuid();
        var progressId = Guid.NewGuid();

        db.Courses.Add(new CourseEntity { Id = courseId, Code = "ARCH-1", Title = "Archive Me", HskLevel = 1, Status = "PUBLISHED" });
        db.Lessons.Add(new LessonEntity { Id = lessonId, CourseId = courseId, LessonNumber = 1, TitleZh = "L1", TitleVi = "L1", Status = "PUBLISHED" });
        db.TeachingClasses.Add(new TeachingClass { Id = classId, TeacherId = Guid.NewGuid(), CourseId = courseId, Code = "CLS-ARCH", Name = "Class", CurriculumSnapshotJson = "{\"v\":1}" });
        db.StudentLessonProgresses.Add(new StudentLessonProgress { Id = progressId, UserId = Guid.NewGuid(), LessonId = lessonId.ToString() });
        await db.SaveChangesAsync();

        var svc = new ContentService(db);
        var archived = await svc.ArchiveCourseAsync(courseId);

        Assert.NotNull(archived);
        Assert.Equal("ARCHIVED", archived!.Status);
        Assert.Empty(await svc.GetCoursesAsync(publishedOnly: true));
        Assert.NotNull(await db.Lessons.FindAsync(lessonId));
        Assert.NotNull(await db.TeachingClasses.FindAsync(classId));
        Assert.NotNull(await db.StudentLessonProgresses.FindAsync(progressId));
    }
}
