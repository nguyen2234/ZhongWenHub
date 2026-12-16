using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class LessonPracticeGradingTests
{
    private static async Task<(ApplicationDbContext Db, Guid LessonId, Guid ExerciseId)> CreateFixture()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        var db = new ApplicationDbContext(options);
        var course = new CourseEntity { Title = "Synthetic course", Status = "PUBLISHED", HskLevel = 1 };
        var lesson = new LessonEntity { CourseId = course.Id, TitleZh = "你好", Status = "PUBLISHED" };
        var exercise = new ExerciseEntity
        {
            LessonId = lesson.Id, Type = "multiple-choice", Skill = "vocabulary", HskLevel = 1,
            Title = "Synthetic choice", Status = "PUBLISHED", OptionsJson = "[\"A\",\"B\"]", CorrectOptionIndex = 1,
            Explanation = "Synthetic explanation",
        };
        db.Courses.Add(course);
        db.Lessons.Add(lesson);
        db.Exercises.Add(exercise);
        await db.SaveChangesAsync();
        return (db, lesson.Id, exercise.Id);
    }

    [Fact]
    public async Task GradesFromStoredKey_AndReplaysOnlyIdenticalSubmission()
    {
        var (db, lessonId, exerciseId) = await CreateFixture();
        await using var owned = db;
        var service = new LessonPracticeGradingService(db);
        var userId = Guid.NewGuid();
        var attempt = Guid.NewGuid();
        var first = await service.SubmitAsync(userId, lessonId, exerciseId, new(attempt, 0));
        Assert.False(first.IsCorrect);
        Assert.Equal(1, first.CorrectOptionIndex);
        Assert.Equal("Synthetic explanation", first.Explanation);
        var replay = await service.SubmitAsync(userId, lessonId, exerciseId, new(attempt, 0));
        Assert.Equal(first, replay);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.SubmitAsync(userId, lessonId, exerciseId, new(attempt, 1)));
        var other = await service.SubmitAsync(Guid.NewGuid(), lessonId, exerciseId, new(attempt, 1));
        Assert.True(other.IsCorrect);
        Assert.Equal(1, other.CorrectOptionIndex);
        Assert.Equal(2, await db.StudentPracticeAttempts.CountAsync());
        var row = await db.StudentPracticeAttempts.SingleAsync(a => a.UserId == userId);
        Assert.Equal("vocabulary", row.Category);
        Assert.Equal(exerciseId.ToString("D"), row.QuestionId);
        Assert.False(row.IsCorrect);
    }

    [Fact]
    public async Task RejectsUnlinkedUnpublishedUnsupportedAndInvalidChoices()
    {
        var (db, lessonId, exerciseId) = await CreateFixture();
        await using var owned = db;
        var service = new LessonPracticeGradingService(db);
        var userId = Guid.NewGuid();
        await Assert.ThrowsAsync<KeyNotFoundException>(() =>
            service.SubmitAsync(userId, Guid.NewGuid(), exerciseId, new(Guid.NewGuid(), 0)));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.SubmitAsync(userId, lessonId, exerciseId, new(Guid.NewGuid(), 2)));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.SubmitAsync(userId, lessonId, exerciseId, new(Guid.Empty, 0)));
        var exercise = await db.Exercises.SingleAsync(e => e.Id == exerciseId);
        exercise.Type = "matching";
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.SubmitAsync(userId, lessonId, exerciseId, new(Guid.NewGuid(), 0)));
        exercise.Type = "multiple-choice";
        exercise.Status = "DRAFT";
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<KeyNotFoundException>(() =>
            service.SubmitAsync(userId, lessonId, exerciseId, new(Guid.NewGuid(), 0)));
        Assert.Empty(await db.StudentPracticeAttempts.ToListAsync());
    }
}
