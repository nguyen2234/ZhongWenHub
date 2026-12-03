using System;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Xunit;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Business.Content.DTOs;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class ContentManagerCompletionTests
{
    private static ApplicationDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"ContentManagerV2_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task CM02_DeleteCourseAsync_AllowsUnusedDraft_AndBlocksPublishedOrReferenced()
    {
        await using var db = CreateDb();
        var service = new ContentService(db);

        // 1. Unused DRAFT course can be hard-deleted
        var draftCourse = new CourseEntity { Id = Guid.NewGuid(), Code = "DRAFT-1", Title = "Draft Course", Status = "DRAFT" };
        db.Courses.Add(draftCourse);
        await db.SaveChangesAsync();

        Assert.True(await service.DeleteCourseAsync(draftCourse.Id));
        Assert.Null(await db.Courses.FindAsync(draftCourse.Id));

        // 2. PUBLISHED course cannot be hard-deleted, must archive
        var pubCourse = new CourseEntity { Id = Guid.NewGuid(), Code = "PUB-1", Title = "Published Course", Status = "PUBLISHED" };
        db.Courses.Add(pubCourse);
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.DeleteCourseAsync(pubCourse.Id));
        var archived = await service.ArchiveCourseAsync(pubCourse.Id);
        Assert.NotNull(archived);
        Assert.Equal("ARCHIVED", archived!.Status);

        // 3. DRAFT course referenced by TeachingClass cannot be hard-deleted
        var referencedCourse = new CourseEntity { Id = Guid.NewGuid(), Code = "REF-1", Title = "Referenced", Status = "DRAFT" };
        db.Courses.Add(referencedCourse);
        db.TeachingClasses.Add(new TeachingClass { Id = Guid.NewGuid(), TeacherId = Guid.NewGuid(), Name = "Cls", Code = "CLS-1", CourseId = referencedCourse.Id });
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.DeleteCourseAsync(referencedCourse.Id));
    }

    [Fact]
    public async Task CM02_ArchiveCourseAsync_PreservesClassesAndTeacherCopies()
    {
        await using var db = CreateDb();
        var service = new ContentService(db);
        var course = new CourseEntity { Id = Guid.NewGuid(), Code = "HSK1", Title = "HSK 1", Status = "PUBLISHED" };
        var cls = new TeachingClass { Id = Guid.NewGuid(), TeacherId = Guid.NewGuid(), Name = "Lớp 1", Code = "L1", CourseId = course.Id };
        var copy = new TeacherCurriculum { Id = Guid.NewGuid(), TeacherId = Guid.NewGuid(), SourceSystemCourseId = course.Id, Title = "Bản sao" };
        db.Courses.Add(course);
        db.TeachingClasses.Add(cls);
        db.TeacherCurricula.Add(copy);
        await db.SaveChangesAsync();

        var archived = await service.ArchiveCourseAsync(course.Id);
        Assert.Equal("ARCHIVED", archived!.Status);

        var reloadedClass = await db.TeachingClasses.FindAsync(cls.Id);
        var reloadedCopy = await db.TeacherCurricula.FindAsync(copy.Id);
        Assert.Equal(course.Id, reloadedClass!.CourseId);
        Assert.Equal(course.Id, reloadedCopy!.SourceSystemCourseId);
    }

    [Fact]
    public async Task CM04_GetQualityMetricsAsync_HandlesEmptyAndLargeDatasetsWithRealFormulas()
    {
        await using var db = CreateDb();
        var service = new ContentService(db);

        // 1. Empty dataset -> NO_DATA & null QualityPassRate
        var empty = await service.GetQualityMetricsAsync();
        Assert.Equal(0, empty.TotalContentItems);
        Assert.Equal("NO_DATA", empty.QualityStatus);
        Assert.Null(empty.QualityPassRate);

        // 2. > 100 items (120 vocabs: 110 complete PUBLISHED, 10 missing MeaningVi DRAFT) + 1 invalid exercise
        for (int i = 0; i < 110; i++)
        {
            db.Vocabularies.Add(new VocabularyEntity { Id = Guid.NewGuid(), Hanzi = $"词{i}", Pinyin = "cí", MeaningVi = "Từ", HskLevel = 1, Status = "PUBLISHED" });
        }
        for (int i = 0; i < 10; i++)
        {
            db.Vocabularies.Add(new VocabularyEntity { Id = Guid.NewGuid(), Hanzi = $"缺{i}", Pinyin = "quē", MeaningVi = "", HskLevel = 2, Status = "DRAFT" });
        }
        db.Exercises.Add(new ExerciseEntity { Id = Guid.NewGuid(), Title = "Câu hỏi lỗi", HskLevel = 1, Status = "DRAFT", CorrectAnswer = "", CorrectOptionIndex = null });
        await db.SaveChangesAsync();

        var metrics = await service.GetQualityMetricsAsync();
        Assert.Equal("READY", metrics.QualityStatus);
        Assert.Equal(121, metrics.TotalContentItems);
        Assert.Equal(120, metrics.TotalVocabularies);
        Assert.Equal(110, metrics.PublishedCount);
        Assert.Equal(11, metrics.DraftCount);
        Assert.Equal(10, metrics.MissingRequiredFieldsCount);
        Assert.Equal(1, metrics.InvalidAnswerExercisesCount);
        Assert.Equal(11, metrics.IncompleteCount);
        Assert.Equal(90.9, metrics.QualityPassRate);

        // 3. Filter by HskLevel = 2
        var hsk2 = await service.GetQualityMetricsAsync(hskLevel: 2);
        Assert.Equal(10, hsk2.TotalContentItems);
        Assert.Equal(0.0, hsk2.QualityPassRate);
    }
}
