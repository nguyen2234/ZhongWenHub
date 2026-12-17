using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Business.AILearning.DTOs;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.AILearning.Services.Competency;

public sealed class CompetencyProfileService : ICompetencyProfileService
{
    private const int MaxAttemptsWindow = 200;
    private const int MinimumWeakConceptAttempts = 4;
    private const int MinimumWeakConceptIncorrectAttempts = 2;

    private static readonly (string Key, string Label)[] MacroSkills =
    {
        ("vocabulary", "Từ vựng (Vocabulary)"),
        ("grammar", "Ngữ pháp (Grammar)"),
        ("reading", "Đọc hiểu (Reading)"),
        ("listening", "Nghe hiểu (Listening)"),
        ("hanzi", "Nhận diện & Viết chữ Hán"),
        ("pinyin", "Phiên âm & Thanh điệu (Pinyin)"),
        ("speaking", "Phát âm & Nói (Speaking)")
    };

    private readonly ApplicationDbContext _dbContext;

    public CompetencyProfileService(ApplicationDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<CompetencyProfileDto> GetCompetencyProfileAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var profile = await _dbContext.StudentLearningProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

        var selectedHsk = profile?.SelectedHskLevel is >= 1 and <= 6 ? profile.SelectedHskLevel : 1;

        // Fetch recent practice attempts with window cap to prevent unbounded query load
        // Exclude legacy or direct-text speaking attempts from StudentPracticeAttempts; speaking is strictly loaded from valid audio speaking attempts
        var practiceAttempts = await _dbContext.StudentPracticeAttempts
            .AsNoTracking()
            .Where(a => a.UserId == userId && !a.ExerciseId.StartsWith("ai_") &&
                !a.ExerciseId.StartsWith(PracticeAttemptSource.LegacyPrefix) && a.Category != "speaking")
            .OrderByDescending(a => a.AttemptedAt)
            .Take(MaxAttemptsWindow)
            .Select(a => new AttemptRecord(
                NormalizeSkill(a.Category),
                string.IsNullOrWhiteSpace(a.TopicTitle) ? (a.KnowledgePointId ?? "Kiến thức tổng hợp") : a.TopicTitle,
                NormalizeConceptKey(a.KnowledgePointId, NormalizeSkill(a.Category)),
                a.HskLevel,
                a.IsCorrect,
                a.AttemptedAt,
                !string.IsNullOrWhiteSpace(a.QuestionId) ? $"question:{a.QuestionId}" : !string.IsNullOrWhiteSpace(a.ExerciseId) ? $"exercise:{a.ExerciseId}" : $"practice-attempt:{a.Id:N}",
                a.SessionId,
                a.ResponseTimeMs,
                a.WasSkipped))
            .ToListAsync(cancellationToken);

        // Fetch recent AI-generated exercise attempts with window cap
        var aiAttemptEntities = await _dbContext.AiExerciseAttempts
            .AsNoTracking()
            .Include(a => a.AiExercise)
            .Where(a => a.UserId == userId)
            .OrderByDescending(a => a.AttemptedAt)
            .Take(MaxAttemptsWindow)
            .ToListAsync(cancellationToken);
        var aiAttempts = aiAttemptEntities.Select(a =>
        {
            var metadata = TryReadConceptMetadata(a.AiExercise?.MetadataJson);
            return new AttemptRecord(
                NormalizeSkill(a.SkillCategory),
                metadata.Title ?? (a.AiExercise != null ? $"{a.AiExercise.SourceType} HSK {a.AiExercise.HskLevel}" : "Bài tập AI"),
                metadata.KnowledgePointId ?? $"ai:{a.AiExerciseId:N}",
                a.AiExercise != null ? a.AiExercise.HskLevel : selectedHsk,
                a.IsCorrect,
                a.AttemptedAt,
                !string.IsNullOrWhiteSpace(a.AiExercise?.PromptZh)
                    ? $"ai-prompt:{NormalizeEvidencePrompt(a.AiExercise.PromptZh)}"
                    : $"ai-exercise:{a.AiExerciseId:N}",
                a.SessionId,
                a.ResponseTimeMs,
                a.WasSkipped);
        }).ToList();

        // Fetch valid authentic audio speaking attempts (exclude DirectText input)
        var validAudioSpeakingAttempts = await _dbContext.AiSpeakingAttempts
            .AsNoTracking()
            .Where(a => a.UserId == userId &&
                        a.AudioStorageStatus != "DIRECT_TEXT" &&
                        a.AudioStorageStatus != "DIRECT_TEXT_NO_AUDIO" &&
                        a.DurationSeconds > 0)
            .OrderByDescending(a => a.AttemptedAt)
            .Take(MaxAttemptsWindow)
            .ToListAsync(cancellationToken);

        var audioSpeakingRecords = validAudioSpeakingAttempts
            .Select(a => new AttemptRecord(
                "speaking",
                $"Luyện nói {a.PracticeType} HSK {a.HskLevel}",
                $"speaking:{a.PracticeType}:hsk{a.HskLevel}",
                a.HskLevel,
                a.TranscriptAccuracyPercent >= 70.0,
                a.AttemptedAt,
                $"speaking-attempt:{a.Id:N}",
                null,
                null,
                false))
            .ToList();

        // Fetch Vocabulary SRS summary with SQL Server aggregation (no entity materialization)
        var vocabStats = await _dbContext.StudentVocabularyProgresses
            .AsNoTracking()
            .Where(v => v.UserId == userId)
            .GroupBy(v => v.UserId)
            .Select(g => new
            {
                Total = g.Count(),
                Mastered = g.Count(x => x.Status == "mastered"),
                Learning = g.Count(x => x.Status == "learning")
            })
            .FirstOrDefaultAsync(cancellationToken);

        // Reverse to ascending chronological order for BKT sequence processing
        var allAttempts = practiceAttempts
            .Concat(aiAttempts)
            .Concat(audioSpeakingRecords)
            .OrderBy(a => a.AttemptedAt)
            .ToList();

        // Keep one observation per item in each session for quality analysis. Repeating
        // an item does not create a new item, while earlier sessions remain a baseline.
        var sessionEvidence = allAttempts
            .Where(a => !string.IsNullOrWhiteSpace(a.SessionId) && !a.WasSkipped)
            .GroupBy(a => SessionItemKey(a), StringComparer.OrdinalIgnoreCase)
            .Select(g => g.OrderByDescending(a => a.AttemptedAt).First())
            .ToList();

        // Signal A: an entire session contains repeated ultra-fast answers.
        var fastSessionIds = sessionEvidence
            .Where(a => a.ResponseTimeMs.HasValue)
            .GroupBy(a => a.SessionId!, StringComparer.Ordinal)
            .Where(g => g.Count() >= 4 && g.Count(a => a.ResponseTimeMs <= 250) / (double)g.Count() >= 0.8)
            .Select(g => g.Key)
            .ToHashSet(StringComparer.Ordinal);

        // Signal B: a concept's session result differs sharply from an earlier personal
        // baseline with enough items. This flags a review opportunity; it cannot explain why.
        var accuracyShiftKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var accuracyShiftSessionIds = new HashSet<string>(StringComparer.Ordinal);
        foreach (var currentSessionConcept in sessionEvidence.GroupBy(a => $"{a.SessionId}|{a.ConceptKey}", StringComparer.OrdinalIgnoreCase))
        {
            var current = currentSessionConcept.ToList();
            if (current.Count < 4) continue;
            var sessionId = current[0].SessionId!;
            var conceptKey = current[0].ConceptKey;
            var startedAt = current.Min(a => a.AttemptedAt);
            var baseline = sessionEvidence
                .Where(a => a.ConceptKey == conceptKey && a.SessionId != sessionId && a.AttemptedAt < startedAt)
                .GroupBy(a => a.EvidenceId, StringComparer.OrdinalIgnoreCase)
                .Select(g => g.OrderByDescending(a => a.AttemptedAt).First())
                .ToList();
            var baselineSessionCount = baseline.Select(a => a.SessionId).Where(id => id is not null).Distinct(StringComparer.Ordinal).Count();
            if (baseline.Count < 8 || baselineSessionCount < 2) continue;

            var baselineAccuracy = baseline.Count(a => a.IsCorrect) / (double)baseline.Count;
            var sessionAccuracy = current.Count(a => a.IsCorrect) / (double)current.Count;
            var isLargeDrop = baselineAccuracy - sessionAccuracy >= 0.50 && sessionAccuracy <= 0.25;
            var isLargeJump = sessionAccuracy - baselineAccuracy >= 0.50 && sessionAccuracy >= 0.85;
            if (!isLargeDrop && !isLargeJump) continue;
            accuracyShiftKeys.Add($"{sessionId}|{conceptKey}");
            accuracyShiftSessionIds.Add(sessionId);
        }

        var lowReliabilitySessionIds = fastSessionIds
            .Concat(accuracyShiftSessionIds)
            .ToHashSet(StringComparer.Ordinal);

        // Exclude flagged session/concept evidence before deduping across sessions, so
        // an earlier reliable answer remains available if a later session is unusual.
        var reliableAttempts = allAttempts
            .Where(a => !a.WasSkipped)
            .Where(a => string.IsNullOrWhiteSpace(a.SessionId) ||
                (!fastSessionIds.Contains(a.SessionId) && !accuracyShiftKeys.Contains($"{a.SessionId}|{a.ConceptKey}")))
            .GroupBy(a => $"{a.SkillCategory}|{a.ConceptKey}|{a.EvidenceId}", StringComparer.OrdinalIgnoreCase)
            .Select(g => g.OrderByDescending(a => a.AttemptedAt).First())
            .OrderBy(a => a.AttemptedAt)
            .ToList();

        var totalEvals = allAttempts.Count;
        var reliableEvalCount = reliableAttempts.Count;
        var unclassifiedCount = reliableAttempts.Count(a => a.SkillCategory.StartsWith("unclassified", StringComparison.OrdinalIgnoreCase));

        // Process Macro Skills
        var skillDtos = new List<SkillCompetencyDto>();
        var measuredMasteries = new List<double>();
        var measuredConfidences = new List<double>();

        foreach (var (key, label) in MacroSkills)
        {
            var attemptsForSkill = reliableAttempts.Where(a => a.SkillCategory == key).ToList();
            var count = attemptsForSkill.Count;

            // Transparent handling of speaking/pronunciation
            if (key == "speaking")
            {
                var correctCount = attemptsForSkill.Count(a => a.IsCorrect);
                var acc = count > 0 ? Math.Round(correctCount * 100.0 / count, 1) : 0.0;
                var hasRealData = count > 0;

                skillDtos.Add(new SkillCompetencyDto
                {
                    SkillCategory = key,
                    LabelVi = label,
                    TotalAttempts = count,
                    CorrectAttempts = correctCount,
                    AccuracyPercent = acc,
                    MasteryScore = hasRealData ? Math.Clamp(acc / 100.0, 0.0, 1.0) : 0.0,
                    MasteryPercent = acc,
                    ConfidenceScore = hasRealData ? Math.Min(1.0, count / 10.0) : 0.0,
                    MasteryTier = hasRealData
                        ? (acc >= 85 ? "MASTERED" : acc >= 70 ? "PROFICIENT" : acc >= 50 ? "DEVELOPING" : "BEGINNER")
                        : "NOT_ASSESSED",
                    IsMeasuredRealData = hasRealData,
                    WeakTopics = new List<string>()
                });
                continue;
            }

            if (count == 0)
            {
                // Special boost for vocabulary if SRS reviews exist without explicit practice attempts
                if (key == "vocabulary" && vocabStats != null && vocabStats.Total > 0)
                {
                    var totalVocab = vocabStats.Total;
                    var masteredCount = vocabStats.Mastered;
                    var learningCount = vocabStats.Learning;
                    var srsMastery = Math.Clamp(((masteredCount * 1.0) + (learningCount * 0.5)) / Math.Max(10, totalVocab), 0.1, 0.95);
                    var srsConf = BktAlgorithm.ComputeConfidence(totalVocab);
                    var srsTier = BktAlgorithm.ResolveMasteryTier(srsMastery, totalVocab, srsConf);

                    skillDtos.Add(new SkillCompetencyDto
                    {
                        SkillCategory = key,
                        LabelVi = label,
                        TotalAttempts = totalVocab,
                        CorrectAttempts = masteredCount,
                        AccuracyPercent = Math.Round(srsMastery * 100.0, 1),
                        MasteryScore = Math.Round(srsMastery, 3),
                        MasteryPercent = Math.Round(srsMastery * 100.0, 1),
                        ConfidenceScore = srsConf,
                        MasteryTier = srsTier,
                        IsMeasuredRealData = true,
                        WeakTopics = new List<string>()
                    });

                    measuredMasteries.Add(srsMastery);
                    measuredConfidences.Add(srsConf);
                    continue;
                }

                skillDtos.Add(new SkillCompetencyDto
                {
                    SkillCategory = key,
                    LabelVi = label,
                    TotalAttempts = 0,
                    CorrectAttempts = 0,
                    AccuracyPercent = 0.0,
                    MasteryScore = 0.0,
                    MasteryPercent = 0.0,
                    ConfidenceScore = 0.0,
                    MasteryTier = "NOT_ASSESSED",
                    IsMeasuredRealData = true,
                    WeakTopics = new List<string>()
                });
                continue;
            }

            var correct = attemptsForSkill.Count(a => a.IsCorrect);
            var accuracy = Math.Round(correct * 100.0 / count, 1);
            var observations = attemptsForSkill.Select(a => a.IsCorrect);
            var pL = BktAlgorithm.ComputeSequence(observations);
            var conf = BktAlgorithm.ComputeConfidence(count);
            var tier = BktAlgorithm.ResolveMasteryTier(pL, count, conf);

            var weakTopics = attemptsForSkill
                .Where(a => !a.IsCorrect && !string.IsNullOrWhiteSpace(a.TopicTitle))
                .GroupBy(a => a.TopicTitle)
                .OrderByDescending(g => g.Count())
                .Take(3)
                .Select(g => g.Key)
                .ToList();

            skillDtos.Add(new SkillCompetencyDto
            {
                SkillCategory = key,
                LabelVi = label,
                TotalAttempts = count,
                CorrectAttempts = correct,
                AccuracyPercent = accuracy,
                MasteryScore = Math.Round(pL, 3),
                MasteryPercent = Math.Round(pL * 100.0, 1),
                ConfidenceScore = conf,
                MasteryTier = tier,
                IsMeasuredRealData = true,
                WeakTopics = weakTopics
            });

            measuredMasteries.Add(pL);
            measuredConfidences.Add(conf);
        }

        // Aggregate Overall Stats
        var overallMastery = measuredMasteries.Count > 0
            ? Math.Round(measuredMasteries.Average() * 100.0, 1)
            : 0.0;

        var overallConfidence = measuredConfidences.Count > 0
            ? Math.Round(measuredConfidences.Average(), 3)
            : 0.0;

        var assessmentStatus = "NOT_ASSESSED";
        if (reliableEvalCount >= 15 && overallConfidence >= 0.70)
        {
            assessmentStatus = "CALIBRATED";
        }
        else if (reliableEvalCount >= 5)
        {
            assessmentStatus = "ASSESSED";
        }
        else if (reliableEvalCount > 0 || totalEvals > 0)
        {
            assessmentStatus = "IN_PROGRESS";
        }

        // Extract Top Weak Concepts with unique and stable ConceptCode
        var weakConcepts = reliableAttempts
            .Where(a => !string.IsNullOrWhiteSpace(a.TopicTitle) && !a.SkillCategory.StartsWith("unclassified"))
            .GroupBy(a => new { a.ConceptKey, a.TopicTitle, a.SkillCategory, a.HskLevel })
            .Select(g =>
            {
                var total = g.Count();
                var incorrect = g.Count(x => !x.IsCorrect);
                var observations = g.OrderBy(x => x.AttemptedAt).Select(x => x.IsCorrect);
                var bkt = BktAlgorithm.ComputeSequence(observations);
                var conf = BktAlgorithm.ComputeConfidence(total);
                var tier = BktAlgorithm.ResolveMasteryTier(bkt, total, conf);
                return new
                {
                    g.Key.TopicTitle,
                    g.Key.ConceptKey,
                    g.Key.SkillCategory,
                    g.Key.HskLevel,
                    Total = total,
                    Incorrect = incorrect,
                    MasteryScore = bkt,
                    ConfidenceScore = conf,
                    DistinctSessionCount = g.Where(a => !string.IsNullOrWhiteSpace(a.SessionId))
                        .Select(a => a.SessionId).Distinct(StringComparer.Ordinal).Count(),
                    Tier = tier
                };
            })
            // A single mistake is not enough to label a learner weak in a concept.
            .Where(x => x.Total >= MinimumWeakConceptAttempts
                && x.Incorrect >= MinimumWeakConceptIncorrectAttempts
                && x.Incorrect * 1.0 / x.Total >= 0.40)
            .OrderByDescending(x => x.Incorrect)
            .ThenBy(x => x.MasteryScore)
            .Take(5)
            .Select(x => new WeakConceptDto
            {
                KnowledgePointId = x.ConceptKey,
                ConceptCode = x.ConceptKey.StartsWith("grammar:", StringComparison.Ordinal) || x.ConceptKey.StartsWith("vocabulary:", StringComparison.Ordinal)
                    ? $"CP-{x.HskLevel}-{x.SkillCategory.ToUpperInvariant()}-{x.ConceptKey[(x.ConceptKey.IndexOf(':') + 1)..]}"
                    : GenerateConceptCode(x.HskLevel, x.SkillCategory, x.TopicTitle),
                TitleVi = x.TopicTitle,
                SkillCategory = x.SkillCategory,
                HskLevel = x.HskLevel,
                MasteryScore = Math.Round(x.MasteryScore, 3),
                MasteryTier = x.Tier,
                TotalAttempts = x.Total,
                IncorrectAttempts = x.Incorrect,
                ConfidenceScore = Math.Round(x.ConfidenceScore, 3),
                EvidenceStatus = x.Total >= 8 && x.ConfidenceScore >= 0.5 && x.DistinctSessionCount >= 2 ? "CONFIRMED" : "TENTATIVE",
                EvidenceVi = $"Sai {x.Incorrect}/{x.Total} lần làm bài; độ tin cậy {Math.Round(x.ConfidenceScore * 100, 0)}% (độ thành thạo ước tính: {Math.Round(x.MasteryScore * 100, 1)}%).",
                RecommendedActionRoute = x.SkillCategory is "grammar" or "vocabulary"
                    ? $"/ai-exercises?hsk={x.HskLevel}&source=WEAKNESS&concept={Uri.EscapeDataString(x.ConceptKey)}"
                    : string.Empty
            })
            .ToList();

        // Extract Top Strengths
        var topStrengths = skillDtos
            .Where(s => s.IsMeasuredRealData && s.MasteryPercent >= 80.0 && s.TotalAttempts >= 3)
            .Select(s => s.LabelVi)
            .ToList();

        // Estimated HSK Level:
        // Do NOT automatically increment or decrement purely by average score and attempt count.
        // If unassessed or evidence across levels is insufficient, keep EstimatedHskLevel as null.
        int? estimatedHsk = null;
        if (assessmentStatus is "ASSESSED" or "CALIBRATED")
        {
            // Verify if student has evaluated attempts for their selected HSK level
            var attemptsAtSelectedHsk = reliableAttempts.Where(a => a.HskLevel == selectedHsk).ToList();
            if (attemptsAtSelectedHsk.Count >= 10)
            {
                var accuracyAtLevel = attemptsAtSelectedHsk.Count(a => a.IsCorrect) * 1.0 / attemptsAtSelectedHsk.Count;
                if (accuracyAtLevel >= 0.70 && overallConfidence >= 0.60)
                {
                    estimatedHsk = selectedHsk;
                }
            }
        }

        var result = new CompetencyProfileDto
        {
            UserId = userId,
            AssessmentStatus = assessmentStatus,
            SelectedHskLevel = selectedHsk,
            EstimatedHskLevel = estimatedHsk,
            ConfidenceScore = overallConfidence,
            OverallMasteryPercent = overallMastery,
            TotalEvaluations = totalEvals,
            UnclassifiedEvaluationsCount = unclassifiedCount,
            LowReliabilitySessionCount = lowReliabilitySessionIds.Count,
            SessionQualityNoteVi = lowReliabilitySessionIds.Count > 0
                ? $"Có {lowReliabilitySessionIds.Count} phiên có thời gian trả lời bất thường nhanh. Kết quả vẫn được lưu nhưng tạm không dùng để kết luận năng lực; tốc độ không được coi là bằng chứng học sinh đoán bài."
                : string.Empty,
            HasSpeakingAudioData = validAudioSpeakingAttempts.Count > 0,
            SpeakingAudioNote = validAudioSpeakingAttempts.Count > 0
                ? "Dữ liệu kỹ năng nói được tổng hợp từ các lượt phát âm âm thanh thực tế (Transcript Alignment). Lưu ý: Điểm số phản ánh độ khớp nội dung nhận diện từ giọng nói, không suy đoán âm học thanh điệu."
                : "Chưa có dữ liệu âm thanh hợp lệ được ghi nhận; hệ thống không suy đoán điểm nói từ văn bản nhập trực tiếp.",
            MacroSkills = skillDtos,
            TopWeakConcepts = weakConcepts,
            TopStrengths = topStrengths,
            LastAssessedAt = DateTime.UtcNow
        };

        var targetedSessionIds = allAttempts
            .Where(a => !string.IsNullOrWhiteSpace(a.SessionId))
            .GroupBy(a => a.SessionId!, StringComparer.Ordinal)
            .Where(g => g.Select(a => a.ConceptKey).Distinct(StringComparer.OrdinalIgnoreCase).Count() == 1
                && g.Count() >= 3)
            .Select(g => g.Key)
            .ToHashSet(StringComparer.Ordinal);

        var snapshots = new List<CompetencySessionSnapshot>();
        foreach (var attempt in allAttempts.Where(a => a.SessionId is not null && targetedSessionIds.Contains(a.SessionId)))
        {
            var matching = reliableAttempts
                .Where(a => a.ConceptKey.Equals(attempt.ConceptKey, StringComparison.OrdinalIgnoreCase)
                    && a.AttemptedAt <= attempt.AttemptedAt)
                .GroupBy(a => a.EvidenceId, StringComparer.OrdinalIgnoreCase)
                .Select(g => g.OrderByDescending(a => a.AttemptedAt).First())
                .ToList();
            if (matching.Count < 3) continue;
            var incorrect = matching.Count(a => !a.IsCorrect);
            snapshots.Add(new CompetencySessionSnapshot
            {
                UserId = userId,
                SessionId = attempt.SessionId!,
                KnowledgePointId = attempt.ConceptKey,
                TitleVi = attempt.TopicTitle,
                SkillCategory = attempt.SkillCategory,
                TotalAttempts = matching.Count,
                IncorrectAttempts = incorrect,
                MasteryScore = BktAlgorithm.ComputeSequence(matching.OrderBy(a => a.AttemptedAt).Select(a => a.IsCorrect)),
                ConfidenceScore = BktAlgorithm.ComputeConfidence(matching.Count),
                EvidenceStatus = matching.Count >= 8 && matching.Select(a => a.SessionId).Where(x => x is not null).Distinct(StringComparer.Ordinal).Count() >= 2 ? "CONFIRMED" : "TENTATIVE",
                AssessedAt = attempt.AttemptedAt
            });
        }

        if (snapshots.Count > 0)
        {
            var sessionIds = snapshots.Select(x => x.SessionId).Distinct().ToArray();
            var concepts = snapshots.Select(x => x.KnowledgePointId).Distinct().ToArray();
            var existingSnapshots = await _dbContext.CompetencySessionSnapshots
                .Where(x => x.UserId == userId && sessionIds.Contains(x.SessionId) && concepts.Contains(x.KnowledgePointId))
                .ToListAsync(cancellationToken);
            var existingByKey = existingSnapshots.ToDictionary(x => $"{x.SessionId}|{x.KnowledgePointId}", StringComparer.OrdinalIgnoreCase);
            var latestSnapshots = snapshots
                .GroupBy(x => $"{x.SessionId}|{x.KnowledgePointId}", StringComparer.OrdinalIgnoreCase)
                .Select(g => g.OrderByDescending(x => x.AssessedAt).First())
                .ToList();
            var newSnapshots = new List<CompetencySessionSnapshot>();
            var updatedSnapshots = false;
            foreach (var snapshot in latestSnapshots)
            {
                if (!existingByKey.TryGetValue($"{snapshot.SessionId}|{snapshot.KnowledgePointId}", out var existing))
                {
                    newSnapshots.Add(snapshot);
                    continue;
                }
                if (snapshot.AssessedAt <= existing.AssessedAt) continue;
                existing.TitleVi = snapshot.TitleVi;
                existing.SkillCategory = snapshot.SkillCategory;
                existing.TotalAttempts = snapshot.TotalAttempts;
                existing.IncorrectAttempts = snapshot.IncorrectAttempts;
                existing.MasteryScore = snapshot.MasteryScore;
                existing.ConfidenceScore = snapshot.ConfidenceScore;
                existing.EvidenceStatus = snapshot.EvidenceStatus;
                existing.AssessedAt = snapshot.AssessedAt;
                updatedSnapshots = true;
            }
            if (newSnapshots.Count > 0)
            {
                _dbContext.CompetencySessionSnapshots.AddRange(newSnapshots);
            }
            if (newSnapshots.Count > 0 || updatedSnapshots)
            {
                await _dbContext.SaveChangesAsync(cancellationToken);
            }
        }

        result.RecentSnapshots = await _dbContext.CompetencySessionSnapshots.AsNoTracking()
            .Where(x => x.UserId == userId)
            .OrderByDescending(x => x.AssessedAt)
            .Take(30)
            .Select(x => new CompetencySnapshotDto
            {
                SessionId = x.SessionId,
                KnowledgePointId = x.KnowledgePointId,
                TitleVi = x.TitleVi,
                SkillCategory = x.SkillCategory,
                TotalAttempts = x.TotalAttempts,
                IncorrectAttempts = x.IncorrectAttempts,
                MasteryScore = x.MasteryScore,
                ConfidenceScore = x.ConfidenceScore,
                EvidenceStatus = x.EvidenceStatus,
                AssessedAt = x.AssessedAt
            }).ToListAsync(cancellationToken);
        result.SessionQualityNoteVi = lowReliabilitySessionIds.Count > 0
            ? $"Có {fastSessionIds.Count} phiên có câu trả lời rất nhanh lặp lại và {accuracyShiftSessionIds.Count} phiên có kết quả lệch mạnh so với lịch sử đủ bằng chứng. Kết quả gốc vẫn được lưu nhưng tạm không dùng để kết luận năng lực. Tốc độ không được coi là bằng chứng học sinh đoán bài; các tín hiệu này cũng không cho biết nguyên nhân cá nhân."
            : string.Empty;
        return result;
    }

    /// <summary>
    /// Normalizes raw skill category strings without conflating distinct skills or coercing unknowns.
    /// Pinyin and tone are preserved as "pinyin" (distinct from "hanzi").
    /// Unknown values remain traceable as "unclassified:{category}".
    /// </summary>
    public static string NormalizeSkill(string? category)
    {
        if (string.IsNullOrWhiteSpace(category)) return "unclassified";
        var c = category.Trim().ToLowerInvariant();
        return c switch
        {
            "vocabulary" or "vocab" => "vocabulary",
            "grammar" or "sentence" => "grammar",
            "reading" => "reading",
            "listening" => "listening",
            "hanzi" or "character" or "writing" => "hanzi",
            "pinyin" or "tone" or "phonetics" => "pinyin",
            "speaking" => "speaking",
            _ => $"unclassified:{c}"
        };
    }

    /// <summary>
    /// Generates a unique, stable, deterministic ConceptCode per knowledge point.
    /// Prevents collisions among different topics sharing the same skill and HSK level.
    /// Format: CP-{hsk}-{SKILL}-{SLUG}-{SHORTHASH}
    /// </summary>
    public static string GenerateConceptCode(int hskLevel, string skillCategory, string topicTitle)
    {
        var rawTitle = (topicTitle ?? "general").Trim();
        var normalizedTitle = rawTitle.ToLowerInvariant();

        // 8-character deterministic SHA256 hex
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(normalizedTitle));
        var shortHash = Convert.ToHexString(hashBytes)[..8];

        var slug = Slugify(normalizedTitle);
        if (slug.Length > 20) slug = slug[..20];

        var skill = string.IsNullOrWhiteSpace(skillCategory) ? "GEN" : skillCategory.ToUpperInvariant();

        return string.IsNullOrWhiteSpace(slug)
            ? $"CP-{hskLevel}-{skill}-{shortHash}"
            : $"CP-{hskLevel}-{skill}-{slug.ToUpperInvariant()}-{shortHash}";
    }

    private static string Slugify(string text)
    {
        var clean = Regex.Replace(text, @"[^\w\s-]", "");
        clean = Regex.Replace(clean, @"\s+", "-").Trim('-');
        return clean;
    }

    private static (string? KnowledgePointId, string? Title) TryReadConceptMetadata(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return (null, null);
        try
        {
            using var doc = System.Text.Json.JsonDocument.Parse(json);
            var root = doc.RootElement;
            var id = root.TryGetProperty("knowledgePointId", out var idValue) && idValue.ValueKind == System.Text.Json.JsonValueKind.String ? idValue.GetString() : null;
            var title = root.TryGetProperty("title", out var titleValue) && titleValue.ValueKind == System.Text.Json.JsonValueKind.String ? titleValue.GetString() : null;
            return (id, title);
        }
        catch (System.Text.Json.JsonException) { return (null, null); }
    }

    private static string NormalizeConceptKey(string? knowledgePointId, string skillCategory)
    {
        if (string.IsNullOrWhiteSpace(knowledgePointId)) return string.Empty;
        if (Guid.TryParse(knowledgePointId, out var id) && skillCategory is "grammar" or "vocabulary")
        {
            return $"{skillCategory}:{id:N}";
        }
        return knowledgePointId.Trim();
    }

    private static string SessionItemKey(AttemptRecord attempt) => $"{attempt.SessionId}|{attempt.SkillCategory}|{attempt.ConceptKey}|{attempt.EvidenceId}";

    private static string NormalizeEvidencePrompt(string value) => Regex.Replace(value.Trim().ToLowerInvariant(), @"\s+", " ");

    private sealed record AttemptRecord(string SkillCategory, string TopicTitle, string ConceptKey, int HskLevel, bool IsCorrect, DateTime AttemptedAt, string EvidenceId, string? SessionId, int? ResponseTimeMs, bool WasSkipped);
}
