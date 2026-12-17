using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Xunit;
using ZhongWenHub.Business.AILearning.Services.Competency;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.AI;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests.AILearning;

public class CompetencyProfileServiceTests
{
    private static ApplicationDbContext CreateContext(string? dbName = null)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName ?? Guid.NewGuid().ToString())
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_StoresOneReassessmentSnapshotPerTargetSessionAndConcept()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        var sessionId = Guid.NewGuid().ToString("D");
        var now = DateTime.UtcNow;
        context.StudentPracticeAttempts.AddRange(Enumerable.Range(0, 4).Select(i => new StudentPracticeAttempt
        {
            UserId = userId, ExerciseId = $"target-{i}", QuestionId = $"question-{i}",
            KnowledgePointId = "vocabulary:concept-1", TopicTitle = "Target concept", Category = "vocabulary", HskLevel = 1,
            IsCorrect = i == 3, SessionId = sessionId, AttemptedAt = now.AddSeconds(i)
        }));
        await context.SaveChangesAsync();

        var service = new CompetencyProfileService(context);
        var first = await service.GetCompetencyProfileAsync(userId);
        var second = await service.GetCompetencyProfileAsync(userId);

        var snapshot = Assert.Single(first.RecentSnapshots);
        Assert.Equal(sessionId, snapshot.SessionId);
        Assert.Equal("vocabulary:concept-1", snapshot.KnowledgePointId);
        Assert.Equal(4, snapshot.TotalAttempts);
        Assert.Equal(3, snapshot.IncorrectAttempts);
        Assert.Single(second.RecentSnapshots);
        Assert.Single(context.CompetencySessionSnapshots);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_RefreshesExistingSnapshotWhenNewAttemptsArrive()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        var sessionId = Guid.NewGuid().ToString("D");
        var now = DateTime.UtcNow;
        context.StudentPracticeAttempts.AddRange(Enumerable.Range(0, 2).Select(i => new StudentPracticeAttempt
        {
            UserId = userId, ExerciseId = $"first-{i}", QuestionId = $"first-question-{i}",
            KnowledgePointId = "vocabulary:refresh", TopicTitle = "Refresh snapshot", Category = "vocabulary", HskLevel = 1,
            IsCorrect = false, SessionId = sessionId, AttemptedAt = now.AddSeconds(i)
        }));
        await context.SaveChangesAsync();
        var service = new CompetencyProfileService(context);
        await service.GetCompetencyProfileAsync(userId);

        context.StudentPracticeAttempts.Add(new StudentPracticeAttempt
        {
            UserId = userId, ExerciseId = "second", QuestionId = "second-question",
            KnowledgePointId = "vocabulary:refresh", TopicTitle = "Refresh snapshot", Category = "vocabulary", HskLevel = 1,
            IsCorrect = true, SessionId = sessionId, AttemptedAt = now.AddMinutes(1)
        });
        await context.SaveChangesAsync();

        var refreshed = await service.GetCompetencyProfileAsync(userId);

        var snapshot = Assert.Single(refreshed.RecentSnapshots);
        Assert.Equal(3, snapshot.TotalAttempts);
        Assert.Equal(2, snapshot.IncorrectAttempts);
        Assert.Equal(now.AddMinutes(1), snapshot.AssessedAt);
        Assert.Single(context.CompetencySessionSnapshots);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_SkippedQuestionsRemainRawButDoNotCountAsEvidence()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        var now = DateTime.UtcNow;
        context.StudentPracticeAttempts.AddRange(Enumerable.Range(0, 4).Select(i => new StudentPracticeAttempt
        {
            UserId = userId, ExerciseId = $"skip-{i}", QuestionId = $"skip-question-{i}",
            KnowledgePointId = "vocabulary:concept-skip", TopicTitle = "Skipped concept", Category = "vocabulary", HskLevel = 1,
            IsCorrect = false, WasSkipped = i == 3, SessionId = "skip-session", AttemptedAt = now.AddSeconds(i)
        }));
        await context.SaveChangesAsync();

        var profile = await new CompetencyProfileService(context).GetCompetencyProfileAsync(userId);

        Assert.Equal(4, profile.TotalEvaluations);
        Assert.Empty(profile.TopWeakConcepts);
        Assert.Equal(3, Assert.Single(profile.MacroSkills.Where(x => x.SkillCategory == "vocabulary")).TotalAttempts);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_SkippedQuestionsDoNotTriggerSessionAccuracyShift()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        var now = DateTime.UtcNow;
        context.StudentPracticeAttempts.AddRange(
            Enumerable.Range(0, 8).Select(i => new StudentPracticeAttempt
            {
                UserId = userId, ExerciseId = $"baseline-{i}", QuestionId = $"baseline-q-{i}",
                KnowledgePointId = "vocabulary:skip-shift-concept", TopicTitle = "Skip shift concept", Category = "vocabulary", HskLevel = 1,
                IsCorrect = i < 6, SessionId = i < 4 ? "baseline-session-1" : "baseline-session-2", AttemptedAt = now.AddMinutes(-20 + i)
            })
            .Concat(Enumerable.Range(0, 4).Select(i => new StudentPracticeAttempt
            {
                UserId = userId, ExerciseId = $"current-{i}", QuestionId = $"current-q-{i}",
                KnowledgePointId = "vocabulary:skip-shift-concept", TopicTitle = "Skip shift concept", Category = "vocabulary", HskLevel = 1,
                IsCorrect = false, WasSkipped = i > 0, SessionId = "current-session", AttemptedAt = now.AddMinutes(i)
            })));
        await context.SaveChangesAsync();

        var profile = await new CompetencyProfileService(context).GetCompetencyProfileAsync(userId);

        Assert.Equal(12, profile.TotalEvaluations);
        Assert.Equal(0, profile.LowReliabilitySessionCount);
        Assert.Equal(9, Assert.Single(profile.MacroSkills, x => x.SkillCategory == "vocabulary").TotalAttempts);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_NewUser_ReturnsNotAssessedStatusAndNullEstimatedHsk()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();

        var service = new CompetencyProfileService(context);
        var profile = await service.GetCompetencyProfileAsync(userId);

        Assert.NotNull(profile);
        Assert.Equal(userId, profile.UserId);
        Assert.Equal("NOT_ASSESSED", profile.AssessmentStatus);
        Assert.Equal(1, profile.SelectedHskLevel);
        Assert.Null(profile.EstimatedHskLevel); // Insufficient evidence must remain null
        Assert.Equal(0, profile.TotalEvaluations);
        Assert.Equal(0.0, profile.ConfidenceScore);
        Assert.False(profile.HasSpeakingAudioData);

        var speaking = profile.MacroSkills.FirstOrDefault(s => s.SkillCategory == "speaking");
        Assert.NotNull(speaking);
        Assert.False(speaking.IsMeasuredRealData);
        Assert.Equal("NOT_ASSESSED", speaking.MasteryTier);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_WithPracticeAttempts_ComputesBktAndAccuracy()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();

        // Seed 5 grammar practice attempts
        context.StudentPracticeAttempts.AddRange(
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 是", IsCorrect = true, AttemptedAt = DateTime.UtcNow.AddMinutes(-50) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 是", IsCorrect = true, AttemptedAt = DateTime.UtcNow.AddMinutes(-40) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 是", IsCorrect = true, AttemptedAt = DateTime.UtcNow.AddMinutes(-30) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 是", IsCorrect = false, AttemptedAt = DateTime.UtcNow.AddMinutes(-20) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 是", IsCorrect = true, AttemptedAt = DateTime.UtcNow.AddMinutes(-10) }
        );
        await context.SaveChangesAsync();

        var service = new CompetencyProfileService(context);
        var profile = await service.GetCompetencyProfileAsync(userId);

        Assert.Equal(5, profile.TotalEvaluations);
        Assert.Equal("ASSESSED", profile.AssessmentStatus);

        var grammar = profile.MacroSkills.First(s => s.SkillCategory == "grammar");
        Assert.Equal(5, grammar.TotalAttempts);
        Assert.Equal(4, grammar.CorrectAttempts);
        Assert.Equal(80.0, grammar.AccuracyPercent);
        Assert.True(grammar.MasteryScore >= 0.60, $"Expected mastery >= 0.60, got {grammar.MasteryScore}");
        Assert.True(grammar.ConfidenceScore > 0.40);
        Assert.Contains(grammar.MasteryTier, new[] { "COMPETENT", "EMERGING", "MASTERED" });
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_WithFrequentErrors_IdentifiesWeakConceptsWithUniqueStableCode()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();

        // Repeated errors on two concepts at HSK 2 Grammar with enough attempts to avoid single-session overclaiming.
        context.StudentPracticeAttempts.AddRange(
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 把", HskLevel = 2, IsCorrect = false, AttemptedAt = DateTime.UtcNow.AddMinutes(-20) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 把", HskLevel = 2, IsCorrect = false, AttemptedAt = DateTime.UtcNow.AddMinutes(-15) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 把", HskLevel = 2, IsCorrect = false, AttemptedAt = DateTime.UtcNow.AddMinutes(-10) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 把", HskLevel = 2, IsCorrect = true, AttemptedAt = DateTime.UtcNow.AddMinutes(-9) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Trợ từ 的", HskLevel = 2, IsCorrect = false, AttemptedAt = DateTime.UtcNow.AddMinutes(-8) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Trợ từ 的", HskLevel = 2, IsCorrect = false, AttemptedAt = DateTime.UtcNow.AddMinutes(-7) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Trợ từ 的", HskLevel = 2, IsCorrect = true, AttemptedAt = DateTime.UtcNow.AddMinutes(-6) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Trợ từ 的", HskLevel = 2, IsCorrect = true, AttemptedAt = DateTime.UtcNow.AddMinutes(-5) }
        );
        await context.SaveChangesAsync();

        var service = new CompetencyProfileService(context);
        var profile = await service.GetCompetencyProfileAsync(userId);

        Assert.Equal(2, profile.TopWeakConcepts.Count);

        var baTopic = profile.TopWeakConcepts.First(w => w.TitleVi == "Câu chữ 把");
        var deTopic = profile.TopWeakConcepts.First(w => w.TitleVi == "Trợ từ 的");

        // Verify ConceptCode is unique per knowledge point even with same skill & HSK level
        Assert.NotEqual(baTopic.ConceptCode, deTopic.ConceptCode);
        Assert.StartsWith("CP-2-GRAMMAR", baTopic.ConceptCode);
        Assert.StartsWith("CP-2-GRAMMAR", deTopic.ConceptCode);
        Assert.Equal("TENTATIVE", baTopic.EvidenceStatus);
        Assert.Equal(4, baTopic.TotalAttempts);
        Assert.Contains("3/4", baTopic.EvidenceVi);

        // Verify ConceptCode is deterministic and stable
        var expectedCode = CompetencyProfileService.GenerateConceptCode(2, "grammar", "Câu chữ 把");
        Assert.Equal(expectedCode, baTopic.ConceptCode);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_SingleMistake_DoesNotLabelConceptAsWeak()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        context.StudentPracticeAttempts.Add(new StudentPracticeAttempt
        {
            UserId = userId,
            Category = "grammar",
            TopicTitle = "Câu chữ 把",
            HskLevel = 2,
            IsCorrect = false,
            AttemptedAt = DateTime.UtcNow
        });
        await context.SaveChangesAsync();

        var profile = await new CompetencyProfileService(context).GetCompetencyProfileAsync(userId);

        Assert.Empty(profile.TopWeakConcepts);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_RepeatedErrors_ExposesEvidenceAndConfidence()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        var now = DateTime.UtcNow;
        context.StudentPracticeAttempts.AddRange(
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 把", HskLevel = 2, IsCorrect = false, AttemptedAt = now.AddMinutes(-4) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 把", HskLevel = 2, IsCorrect = true, AttemptedAt = now.AddMinutes(-3) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 把", HskLevel = 2, IsCorrect = false, AttemptedAt = now.AddMinutes(-2) },
            new StudentPracticeAttempt { UserId = userId, Category = "grammar", TopicTitle = "Câu chữ 把", HskLevel = 2, IsCorrect = false, AttemptedAt = now.AddMinutes(-1) });
        await context.SaveChangesAsync();

        var profile = await new CompetencyProfileService(context).GetCompetencyProfileAsync(userId);

        var weak = Assert.Single(profile.TopWeakConcepts);
        Assert.Equal(4, weak.TotalAttempts);
        Assert.Equal(3, weak.IncorrectAttempts);
        Assert.Equal("TENTATIVE", weak.EvidenceStatus);
        Assert.InRange(weak.ConfidenceScore, 0.0, 1.0);
        Assert.Contains("3/4", weak.EvidenceVi);
        Assert.Contains("độ tin cậy", weak.EvidenceVi);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_RepeatedUltraFastSession_IsExcludedFromMasteryEvidenceButPreserved()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        var now = DateTime.UtcNow;
        context.StudentPracticeAttempts.AddRange(Enumerable.Range(0, 5).Select(i => new StudentPracticeAttempt
        {
            UserId = userId,
            ExerciseId = "practice-fast-session",
            QuestionId = $"q{i}",
            KnowledgePointId = "grammar:ba",
            TopicTitle = "Câu chữ 把",
            Category = "grammar",
            HskLevel = 2,
            IsCorrect = i < 2,
            SessionId = "session-fast",
            ResponseTimeMs = 120 + i * 20,
            AttemptedAt = now.AddSeconds(i)
        }));
        await context.SaveChangesAsync();

        var profile = await new CompetencyProfileService(context).GetCompetencyProfileAsync(userId);

        Assert.Equal(5, profile.TotalEvaluations); // Raw history remains visible.
        Assert.Equal(1, profile.LowReliabilitySessionCount);
        Assert.Equal("IN_PROGRESS", profile.AssessmentStatus);
        Assert.Contains("không dùng để kết luận năng lực", profile.SessionQualityNoteVi);
        Assert.Empty(profile.TopWeakConcepts);
        Assert.Equal(0, profile.MacroSkills.Single(s => s.SkillCategory == "grammar").TotalAttempts);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_ConfirmedConceptRequiresRepeatedEvidenceAcrossSessions()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        var now = DateTime.UtcNow;
        var attempts = Enumerable.Range(0, 8).Select(i => new StudentPracticeAttempt
        {
            UserId = userId,
            ExerciseId = $"practice-{i}",
            QuestionId = $"q{i}",
            KnowledgePointId = "grammar:ba",
            TopicTitle = "Câu chữ 把",
            Category = "grammar",
            HskLevel = 2,
            IsCorrect = i % 4 == 3,
            SessionId = i < 4 ? "session-1" : "session-2",
            ResponseTimeMs = 3000 + i * 200,
            AttemptedAt = now.AddMinutes(i)
        });
        context.StudentPracticeAttempts.AddRange(attempts);
        await context.SaveChangesAsync();

        var profile = await new CompetencyProfileService(context).GetCompetencyProfileAsync(userId);

        var concept = Assert.Single(profile.TopWeakConcepts);
        Assert.Equal("CONFIRMED", concept.EvidenceStatus);
        Assert.Equal(8, concept.TotalAttempts);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_RepeatedQuestionAcrossSessionsCountsAsOneEvidenceUnit()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        var now = DateTime.UtcNow;
        var answers = new[] { false, false, false, true };
        context.StudentPracticeAttempts.AddRange(Enumerable.Range(0, 8).Select(i =>
        {
            var question = i % 4;
            return new StudentPracticeAttempt
            {
                UserId = userId,
                ExerciseId = $"attempt-{i}",
                QuestionId = $"stable-question-{question}",
                KnowledgePointId = "grammar:ba",
                TopicTitle = "CÃ¢u chá»¯ æŠŠ",
                Category = "grammar",
                HskLevel = 2,
                IsCorrect = answers[question],
                SessionId = i < 4 ? "session-1" : "session-2",
                ResponseTimeMs = 3000,
                AttemptedAt = now.AddMinutes(i)
            };
        }));
        await context.SaveChangesAsync();

        var profile = await new CompetencyProfileService(context).GetCompetencyProfileAsync(userId);

        Assert.Equal(8, profile.TotalEvaluations); // Raw retakes stay in history.
        var concept = Assert.Single(profile.TopWeakConcepts);
        Assert.Equal(4, concept.TotalAttempts); // The four repeated questions are one unit each.
        Assert.Equal(3, concept.IncorrectAttempts);
        Assert.Equal("TENTATIVE", concept.EvidenceStatus); // Retaking the same four items is not independent evidence across sessions.
        Assert.Equal(4, profile.MacroSkills.Single(s => s.SkillCategory == "grammar").TotalAttempts);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_LargeSessionAccuracyDropIsFlaggedButEarlierEvidenceRemains()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        var now = DateTime.UtcNow;
        var attempts = Enumerable.Range(0, 12).Select(i =>
        {
            var baselineQuestion = i < 8;
            var question = i;
            var sessionId = i < 4 ? "baseline-session-1" : i < 8 ? "baseline-session-2" : "unusual-session";
            return new StudentPracticeAttempt
            {
                UserId = userId,
                ExerciseId = $"exercise-{i}",
                QuestionId = $"accuracy-question-{question}",
                KnowledgePointId = "grammar:ba",
                TopicTitle = "CÃ¢u chá»¯ æŠŠ",
                Category = "grammar",
                HskLevel = 2,
                IsCorrect = baselineQuestion ? i != 3 : false,
                SessionId = sessionId,
                ResponseTimeMs = 3000 + i * 100,
                AttemptedAt = now.AddMinutes(i)
            };
        });
        context.StudentPracticeAttempts.AddRange(attempts);
        await context.SaveChangesAsync();

        var profile = await new CompetencyProfileService(context).GetCompetencyProfileAsync(userId);

        Assert.Equal(12, profile.TotalEvaluations);
        Assert.Equal(1, profile.LowReliabilitySessionCount);
        Assert.Equal(8, profile.MacroSkills.Single(s => s.SkillCategory == "grammar").TotalAttempts);
        Assert.Contains("1 phiên có kết quả lệch mạnh", profile.SessionQualityNoteVi);
        Assert.Contains("không cho biết nguyên nhân cá nhân", profile.SessionQualityNoteVi);
        Assert.Empty(profile.TopWeakConcepts); // One later unusual result does not relabel the prior profile as weak.
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_GroupsAiAttemptsByStableKnowledgePointInsteadOfPrompt()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();
        var grammarId = Guid.NewGuid();
        var metadata = System.Text.Json.JsonSerializer.Serialize(new
        {
            knowledgePointId = $"grammar:{grammarId:N}",
            title = "Câu chữ 把",
            skill = "grammar",
            sourceId = grammarId.ToString("D")
        });
        var exerciseA = new AiGeneratedExercise { UserId = userId, HskLevel = 3, SourceType = "GRAMMAR", PromptZh = "Câu A", MetadataJson = metadata };
        var exerciseB = new AiGeneratedExercise { UserId = userId, HskLevel = 3, SourceType = "GRAMMAR", PromptZh = "Câu B", MetadataJson = metadata };
        context.AiGeneratedExercises.AddRange(exerciseA, exerciseB);
        var exerciseC = new AiGeneratedExercise { UserId = userId, HskLevel = 3, SourceType = "GRAMMAR", PromptZh = "Câu C", MetadataJson = metadata };
        var exerciseD = new AiGeneratedExercise { UserId = userId, HskLevel = 3, SourceType = "GRAMMAR", PromptZh = "Câu D", MetadataJson = metadata };
        context.AiGeneratedExercises.AddRange(exerciseC, exerciseD);
        context.AiExerciseAttempts.AddRange(
            new AiExerciseAttempt { UserId = userId, AiExercise = exerciseC, IsCorrect = false, SkillCategory = "grammar", AttemptedAt = DateTime.UtcNow.AddSeconds(-20) },
            new AiExerciseAttempt { UserId = userId, AiExercise = exerciseD, IsCorrect = false, SkillCategory = "grammar", AttemptedAt = DateTime.UtcNow.AddSeconds(-10) });
        context.AiExerciseAttempts.AddRange(
            new AiExerciseAttempt { UserId = userId, AiExercise = exerciseA, IsCorrect = false, SkillCategory = "grammar", AttemptedAt = DateTime.UtcNow.AddMinutes(-2) },
            new AiExerciseAttempt { UserId = userId, AiExercise = exerciseB, IsCorrect = false, SkillCategory = "grammar", AttemptedAt = DateTime.UtcNow.AddMinutes(-1) },
            new AiExerciseAttempt { UserId = userId, AiExercise = exerciseA, IsCorrect = false, SkillCategory = "grammar", AttemptedAt = DateTime.UtcNow.AddSeconds(-45) },
            new AiExerciseAttempt { UserId = userId, AiExercise = exerciseB, IsCorrect = true, SkillCategory = "grammar", AttemptedAt = DateTime.UtcNow.AddSeconds(-30) });
        await context.SaveChangesAsync();

        var profile = await new CompetencyProfileService(context).GetCompetencyProfileAsync(userId);

        var weakPoint = Assert.Single(profile.TopWeakConcepts);
        Assert.Equal("Câu chữ 把", weakPoint.TitleVi);
        Assert.Equal(4, weakPoint.TotalAttempts);
        Assert.Equal(3, weakPoint.IncorrectAttempts);
        Assert.Equal(6, profile.TotalEvaluations); // Raw retakes remain in history.
        Assert.StartsWith($"CP-3-GRAMMAR-{grammarId:N}", weakPoint.ConceptCode);
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_WithSkewedSingleSkillData_DoesNotAssumeOverallHsk()
    {
        using var context = CreateContext();
        var userId = Guid.NewGuid();

        // 15 vocabulary attempts (100% correct) but 0 in grammar, reading, listening
        for (var i = 0; i < 15; i++)
        {
            context.StudentPracticeAttempts.Add(new StudentPracticeAttempt
            {
                UserId = userId,
                Category = "vocabulary",
                TopicTitle = $"Từ vựng bài {i + 1}",
                HskLevel = 1,
                IsCorrect = true,
                AttemptedAt = DateTime.UtcNow.AddMinutes(-100 + (i * 5))
            });
        }
        await context.SaveChangesAsync();

        var service = new CompetencyProfileService(context);
        var profile = await service.GetCompetencyProfileAsync(userId);

        var vocab = profile.MacroSkills.First(s => s.SkillCategory == "vocabulary");
        var reading = profile.MacroSkills.First(s => s.SkillCategory == "reading");

        Assert.Equal("MASTERED", vocab.MasteryTier);
        Assert.Equal("NOT_ASSESSED", reading.MasteryTier);

        // Even though vocabulary has high accuracy, estimated HSK level should not be automatically bumped
        Assert.True(profile.SelectedHskLevel == 1);
    }

    [Fact]
    public void NormalizeSkill_PreservesPinyinDistinctFromHanziAndTracksUnknowns()
    {
        Assert.Equal("pinyin", CompetencyProfileService.NormalizeSkill("pinyin"));
        Assert.Equal("pinyin", CompetencyProfileService.NormalizeSkill("tone"));
        Assert.Equal("pinyin", CompetencyProfileService.NormalizeSkill("phonetics"));

        Assert.Equal("hanzi", CompetencyProfileService.NormalizeSkill("hanzi"));
        Assert.Equal("hanzi", CompetencyProfileService.NormalizeSkill("writing"));

        Assert.Equal("grammar", CompetencyProfileService.NormalizeSkill("grammar"));
        Assert.Equal("vocabulary", CompetencyProfileService.NormalizeSkill("vocab"));

        // Unknowns must NOT be coerced into grammar or hanzi
        Assert.Equal("unclassified:culture_history", CompetencyProfileService.NormalizeSkill("culture_history"));
        Assert.Equal("unclassified", CompetencyProfileService.NormalizeSkill(null));
    }

    [Fact]
    public async Task GetCompetencyProfileAsync_ConcurrentAccess_UsesDedicatedDbContextInstances()
    {
        var sharedDbName = Guid.NewGuid().ToString();
        var userId = Guid.NewGuid();

        // Seed with initial context
        using (var seedContext = CreateContext(sharedDbName))
        {
            seedContext.StudentPracticeAttempts.Add(new StudentPracticeAttempt
            {
                UserId = userId,
                Category = "reading",
                TopicTitle = "Đoạn văn ngắn HSK 1",
                IsCorrect = true,
                AttemptedAt = DateTime.UtcNow
            });
            await seedContext.SaveChangesAsync();
        }

        // Concurrency test: each parallel operation uses its own scoped DbContext instance,
        // mirroring real-world ASP.NET Core scoped dependency injection.
        var tasks = Enumerable.Range(0, 10).Select(async _ =>
        {
            using var taskContext = CreateContext(sharedDbName);
            var service = new CompetencyProfileService(taskContext);
            return await service.GetCompetencyProfileAsync(userId);
        });

        var results = await Task.WhenAll(tasks);

        Assert.Equal(10, results.Length);
        foreach (var r in results)
        {
            Assert.Equal(1, r.TotalEvaluations);
            Assert.Equal(userId, r.UserId);
        }
    }
}
