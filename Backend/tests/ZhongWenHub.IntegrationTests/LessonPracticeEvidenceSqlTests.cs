using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.AILearning.Services.Competency;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public sealed class LessonPracticeEvidenceSqlTests
{
    [SqlServerFact]
    public async Task ConcurrentChoices_AreStoredOnceAndFeedOnlyTheOwnersProfile()
    {
        var anchor = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated migration verification anchor is required.");
        await using var database = await IsolatedIntegrationDatabase.CreateAsync(anchor);
        var options = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlServer(database.ConnectionString).Options;
        var student = Guid.NewGuid();
        var otherStudent = Guid.NewGuid();
        var attemptId = Guid.NewGuid();
        var course = new CourseEntity { Code = "QA-" + Guid.NewGuid().ToString("N")[..12], Title = "Synthetic course", Status = "PUBLISHED" };
        var lesson = new LessonEntity { CourseId = course.Id, TitleZh = "你好", TitleVi = "Xin chào", Status = "PUBLISHED" };
        var exercise = new ExerciseEntity
        {
            LessonId = lesson.Id, Title = "Synthetic choice", Type = "multiple-choice",
            Skill = "vocabulary", HskLevel = 1, Status = "PUBLISHED",
            OptionsJson = "[\"A\",\"B\"]", CorrectOptionIndex = 1,
        };
        await using (var setup = new ApplicationDbContext(options))
        {
            await setup.Database.MigrateAsync();
            setup.Users.AddRange(
                new ApplicationUser { Id = student, UserName = "qa_student" },
                new ApplicationUser { Id = otherStudent, UserName = "qa_other" });
            setup.Courses.Add(course);
            setup.Lessons.Add(lesson);
            setup.Exercises.Add(exercise);
            setup.StudentPracticeAttempts.Add(new StudentPracticeAttempt
            {
                UserId = student, ExerciseId = PracticeAttemptSource.MarkLegacy("synthetic"),
                Category = "grammar", IsCorrect = true,
            });
            await setup.SaveChangesAsync();
        }

        var submissions = await Task.WhenAll(Enumerable.Range(0, 4).Select(async _ =>
        {
            await using var db = new ApplicationDbContext(options);
            return await new LessonPracticeGradingService(db)
                .SubmitAsync(student, lesson.Id, exercise.Id, new(attemptId, 1));
        }));
        Assert.All(submissions, result => Assert.True(result.IsCorrect));
        await using var readback = new ApplicationDbContext(options);
        Assert.Equal(1, await readback.StudentPracticeAttempts.CountAsync(a =>
            a.UserId == student && a.ExerciseId == "lesson:" + lesson.Id));
        var competency = new CompetencyProfileService(readback);
        var profile = await competency.GetCompetencyProfileAsync(student);
        Assert.Equal(1, profile.TotalEvaluations);
        Assert.Equal(1, profile.MacroSkills.Single(s => s.SkillCategory == "vocabulary").TotalAttempts);
        Assert.Equal(0, (await competency.GetCompetencyProfileAsync(otherStudent)).TotalEvaluations);
        await Assert.ThrowsAsync<InvalidOperationException>(() => new LessonPracticeGradingService(readback)
            .SubmitAsync(student, lesson.Id, exercise.Id, new(attemptId, 0)));
    }
}
