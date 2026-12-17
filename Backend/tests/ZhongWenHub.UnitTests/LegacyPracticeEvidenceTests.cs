using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using ZhongWenHub.Business.AILearning.Services.Competency;
using ZhongWenHub.Business.Learning;
using ZhongWenHub.Business.Learning.DTOs;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class LegacyPracticeEvidenceTests
{
    [Fact]
    public async Task SelfReportedAttemptRemainsInHistoryButDoesNotCountAsAssessment()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        await using var db = new ApplicationDbContext(options);
        var userId = Guid.NewGuid();
        var exerciseId = Guid.NewGuid().ToString();
        var learning = new LearningService(db);
        var state = await learning.RecordPracticeAttemptAsync(userId, new RecordPracticeAttemptDto
        {
            ExerciseId = exerciseId, KnowledgePointId = "grammar:1", TopicTitle = "Synthetic grammar",
            Category = "grammar", HskLevel = 1, IsCorrect = true,
            SessionId = "session-abc", ResponseTimeMs = 1420,
        });
        Assert.Equal(exerciseId, Assert.Single(state.ExerciseAttempts).ExerciseId);
        Assert.Equal(PracticeAttemptSource.LegacyPrefix + exerciseId,
            (await db.StudentPracticeAttempts.SingleAsync()).ExerciseId);
        var savedAttempt = await db.StudentPracticeAttempts.SingleAsync();
        Assert.Equal("session-abc", savedAttempt.SessionId);
        Assert.Equal(1420, savedAttempt.ResponseTimeMs);
        var competency = new CompetencyProfileService(db);
        Assert.Equal(0, (await competency.GetCompetencyProfileAsync(userId)).TotalEvaluations);

        db.StudentPracticeAttempts.Add(new StudentPracticeAttempt
        {
            UserId = userId, ExerciseId = "lesson:verified", Category = "grammar",
            KnowledgePointId = "grammar:1", TopicTitle = "Synthetic grammar", HskLevel = 1, IsCorrect = false,
        });
        await db.SaveChangesAsync();
        var profile = await competency.GetCompetencyProfileAsync(userId);
        Assert.Equal(1, profile.TotalEvaluations);
        Assert.Equal(0, Assert.Single(profile.MacroSkills, s => s.SkillCategory == "grammar").CorrectAttempts);
    }

    [Fact]
    public void RecordPracticeAttemptDto_RejectsOutOfRangeBehaviorTelemetry()
    {
        var dto = new RecordPracticeAttemptDto
        {
            ExerciseId = "exercise-1",
            KnowledgePointId = "grammar:1",
            TopicTitle = "Synthetic grammar",
            SessionId = new string('s', 81),
            ResponseTimeMs = 3_600_001
        };
        var results = new List<ValidationResult>();

        var isValid = Validator.TryValidateObject(dto, new ValidationContext(dto), results, validateAllProperties: true);

        Assert.False(isValid);
        Assert.Contains(results, result => result.MemberNames.Contains(nameof(dto.SessionId)));
        Assert.Contains(results, result => result.MemberNames.Contains(nameof(dto.ResponseTimeMs)));
    }

    [Fact]
    public void LegacyPrefixFitsColumnAndRejectsOversizedIds()
    {
        var id = new string('a', PracticeAttemptSource.MaxLegacyExerciseIdLength);
        Assert.Equal(PracticeAttemptSource.MaxExerciseIdLength, PracticeAttemptSource.MarkLegacy(id).Length);
        Assert.Equal(id, PracticeAttemptSource.RestoreLegacy(PracticeAttemptSource.MarkLegacy(id)));
        Assert.Throws<ArgumentException>(() => PracticeAttemptSource.MarkLegacy(id + "a"));
    }
}
