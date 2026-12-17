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
    public async Task BehaviorTelemetry_PersistsAndLowReliabilitySessionIsExcludedFromCompetency()
    {
        var anchor = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated migration verification anchor is required.");
        await using var database = await IsolatedIntegrationDatabase.CreateAsync(anchor);
        var options = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlServer(database.ConnectionString).Options;
        var studentId = Guid.NewGuid();
        var sessionId = "qa-fast-" + Guid.NewGuid().ToString("N");
        var now = DateTime.UtcNow;

        await using (var setup = new ApplicationDbContext(options))
        {
            await setup.Database.MigrateAsync();
            setup.Users.Add(new ApplicationUser { Id = studentId, UserName = "qa_telemetry_" + studentId.ToString("N") });
            setup.StudentPracticeAttempts.AddRange(Enumerable.Range(0, 4).Select(i => new StudentPracticeAttempt
            {
                UserId = studentId,
                ExerciseId = "synthetic-telemetry",
                QuestionId = "q" + i,
                KnowledgePointId = "grammar:synthetic",
                TopicTitle = "Synthetic grammar concept",
                Category = "grammar",
                HskLevel = 2,
                IsCorrect = i == 0,
                SessionId = sessionId,
                ResponseTimeMs = 150 + i * 20,
                SelectionChangeCount = i,
                AnswerRevisionCount = i * 2,
                HintOpenCount = i % 2,
                WasSkipped = i == 3,
                AttemptedAt = now.AddSeconds(i),
            }));
            await setup.SaveChangesAsync();
        }

        await using (var readback = new ApplicationDbContext(options))
        {
            var saved = await readback.StudentPracticeAttempts
                .Where(a => a.UserId == studentId)
                .OrderBy(a => a.QuestionId)
                .ToListAsync();
            Assert.Equal(4, saved.Count);
            Assert.All(saved, attempt => Assert.Equal(sessionId, attempt.SessionId));
            Assert.All(saved, attempt => Assert.InRange(attempt.ResponseTimeMs!.Value, 150, 300));
            Assert.Equal(new[] { 0, 1, 2, 3 }, saved.Select(x => x.SelectionChangeCount).Order().ToArray());
            Assert.Equal(new[] { 0, 2, 4, 6 }, saved.Select(x => x.AnswerRevisionCount).Order().ToArray());
            Assert.Equal(1, saved.Count(x => x.WasSkipped));

            var profile = await new CompetencyProfileService(readback).GetCompetencyProfileAsync(studentId);
            Assert.Equal(1, profile.LowReliabilitySessionCount);
            Assert.Equal(4, profile.TotalEvaluations);
            Assert.Empty(profile.TopWeakConcepts);
        }
    }

    [SqlServerFact]
    public async Task TargetedSessionReassessment_IsPersistedAndIdempotent()
    {
        var anchor = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated migration verification anchor is required.");
        await using var database = await IsolatedIntegrationDatabase.CreateAsync(anchor);
        var options = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlServer(database.ConnectionString).Options;
        var studentId = Guid.NewGuid();
        var sessionId = Guid.NewGuid().ToString("D");
        var now = DateTime.UtcNow;
        await using (var setup = new ApplicationDbContext(options))
        {
            await setup.Database.MigrateAsync();
            setup.Users.Add(new ApplicationUser { Id = studentId, UserName = "qa_snapshot_" + studentId.ToString("N") });
            setup.StudentPracticeAttempts.AddRange(Enumerable.Range(0, 4).Select(i => new StudentPracticeAttempt
            {
                UserId = studentId, ExerciseId = "snapshot-" + i, QuestionId = "snapshot-question-" + i,
                KnowledgePointId = "vocabulary:snapshot-concept", TopicTitle = "Snapshot concept", Category = "vocabulary", HskLevel = 1,
                IsCorrect = i == 3, SessionId = sessionId, ResponseTimeMs = 2500 + i * 100, AttemptedAt = now.AddSeconds(i)
            }));
            await setup.SaveChangesAsync();
        }

        await using var readback = new ApplicationDbContext(options);
        var service = new CompetencyProfileService(readback);
        var first = await service.GetCompetencyProfileAsync(studentId);
        var second = await service.GetCompetencyProfileAsync(studentId);
        var snapshot = Assert.Single(first.RecentSnapshots);
        Assert.Equal(sessionId, snapshot.SessionId);
        Assert.Equal(4, snapshot.TotalAttempts);
        Assert.Equal(3, snapshot.IncorrectAttempts);
        Assert.Single(second.RecentSnapshots);
        Assert.Equal(1, await readback.CompetencySessionSnapshots.CountAsync());
    }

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
