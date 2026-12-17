using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using ZhongWenHub.Business.AILearning;
using ZhongWenHub.Business.AILearning.DTOs;
using ZhongWenHub.Business.AILearning.Services.Competency;
using ZhongWenHub.Business.AILearning.Services.Speech;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.AI;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class AIPhase5SpeakingTests
{
    private static readonly string ConnectionString =
        Environment.GetEnvironmentVariable("TEST_SQLSERVER_CONNECTION_STRING")
        ?? "Server=.\\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;";

    private ApplicationDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer(ConnectionString)
            .Options;
        return new ApplicationDbContext(options);
    }

    private async Task<ApplicationUser> EnsureTestUserAsync(ApplicationDbContext db, string username = "phase5_speaker")
    {
        var email = $"{username}@zhongwenhub.test";
        var user = await db.Users.FirstOrDefaultAsync(u => u.UserName == email);
        if (user == null)
        {
            user = new ApplicationUser
            {
                Id = Guid.NewGuid(),
                UserName = email,
                Email = email,
                DisplayName = username,
                Status = UserStatus.ACTIVE,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            db.Users.Add(user);
            await db.SaveChangesAsync();
        }

        var profile = await db.StudentLearningProfiles.FirstOrDefaultAsync(p => p.UserId == user.Id);
        if (profile == null)
        {
            profile = new StudentLearningProfile
            {
                UserId = user.Id,
                SelectedHskLevel = 1,
                StreakDays = 2,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            db.StudentLearningProfiles.Add(profile);
            await db.SaveChangesAsync();
        }

        // Clean up previous test attempts for isolation
        var oldSpeaking = await db.AiSpeakingAttempts.Where(a => a.UserId == user.Id).ToListAsync();
        if (oldSpeaking.Count > 0)
        {
            db.AiSpeakingAttempts.RemoveRange(oldSpeaking);
        }
        var oldPractice = await db.StudentPracticeAttempts.Where(a => a.UserId == user.Id && a.Category == "speaking").ToListAsync();
        if (oldPractice.Count > 0)
        {
            db.StudentPracticeAttempts.RemoveRange(oldPractice);
        }
        await db.SaveChangesAsync();

        return user;
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task GetPracticeItems_ReturnsItemsForWordSentenceScenario()
    {
        await using var db = CreateContext();
        var syntheticVocabulary = new VocabularyEntity
        {
            HskLevel = 1,
            Hanzi = "测" + Guid.NewGuid().ToString("N")[..8],
            Pinyin = "ce" + Guid.NewGuid().ToString("N")[..8],
            MeaningVi = "Từ vựng tổng hợp cho kiểm thử",
            Status = "PUBLISHED",
            CreatedAt = DateTime.UtcNow
        };
        db.Vocabularies.Add(syntheticVocabulary);
        await db.SaveChangesAsync();
        var stt = new MockSpeechRecognitionService();
        var pron = new AIPronunciationService();
        var service = new AISpeakingService(db, stt, pron, NullLogger<AISpeakingService>.Instance);
        try
        {
            // 1. Vocabulary words
            var words = await service.GetPracticeItemsAsync(1, "WORD");
            Assert.Contains(words, w => w.Id == syntheticVocabulary.Id.ToString());
            Assert.All(words, w => Assert.Equal("WORD", w.PracticeType));

            // 2. Sentences
            var sentences = await service.GetPracticeItemsAsync(2, "SENTENCE");
            Assert.NotEmpty(sentences);
            Assert.All(sentences, s => Assert.Equal("SENTENCE", s.PracticeType));

            // 3. Scenarios
            var scenarios = await service.GetPracticeItemsAsync(1, "SCENARIO");
            Assert.NotEmpty(scenarios);
            Assert.All(scenarios, sc => Assert.Equal("SCENARIO", sc.PracticeType));
        }
        finally
        {
            db.Vocabularies.Remove(syntheticVocabulary);
            await db.SaveChangesAsync();
        }
    }

    [Fact]
    public async Task PronunciationAssessment_AlignsCharacters_AndProvidesMetricDisclaimers()
    {
        var pron = new AIPronunciationService();

        // Target: 你好很高兴认识你
        // Recognized: 你好认识你 (missing 很高兴)
        var result = pron.EvaluatePronunciation(
            targetZh: "你好，很高兴认识你。",
            targetPinyin: "Nǐ hǎo, hěn gāoxìng rènshi nǐ.",
            targetMeaningVi: "Xin chào, rất vui được làm quen với bạn.",
            recognizedZh: "你好认识你",
            hskLevel: 1,
            practiceType: "SENTENCE");

        Assert.Equal("TRANSCRIPT_ALIGNMENT", result.AssessmentMethod);
        Assert.False(result.HasAcousticToneData, "Transcript alignment must NOT pretend acoustic tone evaluation");
        Assert.Contains("Transcript Alignment", result.ToneAssessmentNote);
        Assert.True(result.TranscriptAccuracyPercent > 0 && result.TranscriptAccuracyPercent < 100);

        // Verify word breakdown contains matched and missed with pedagogical honesty
        Assert.Contains(result.WordBreakdown, w => w.Status == "MATCHED" && w.CharacterOrWord == "你" && w.TipVi!.Contains("khớp"));
        Assert.Contains(result.WordBreakdown, w => w.Status == "MISSED" && w.CharacterOrWord == "高");
        Assert.NotEmpty(result.EvaluationFeedbackVi);
        Assert.DoesNotContain("phát âm chuẩn", result.EvaluationFeedbackVi);
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task SubmitPractice_WhenSttUnavailable_ReturnsClearNotice_NeverFakeTranscript()
    {
        await using var db = CreateContext();
        var user = await EnsureTestUserAsync(db, "phase5_stt_unavailable");
        var stt = new MockSpeechRecognitionService
        {
            IsAvailable = false,
            SimulateErrorCode = "STT_UNAVAILABLE"
        };
        var pron = new AIPronunciationService();
        var service = new AISpeakingService(db, stt, pron, NullLogger<AISpeakingService>.Instance);

        using var fakeAudioStream = new MemoryStream(Encoding.UTF8.GetBytes("RIFF1234WAVEfmt "));

        var result = await service.SubmitPracticeAsync(
            user.Id,
            new SubmitSpeakingPracticeDto
            {
                PracticeType = "WORD",
                HskLevel = 1,
                TargetTextZh = "苹果",
                TargetPinyin = "píngguǒ"
            },
            fakeAudioStream,
            "audio/wav");

        Assert.False(result.IsSttAvailable);
        Assert.Empty(result.RecognizedTranscriptZh);
        Assert.Equal(0.0, result.TranscriptAccuracyPercent);
        Assert.Contains("chưa sẵn sàng", result.EvaluationFeedbackVi);
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task SubmitPractice_WithSuccessfulAudio_LogsSpeakingPracticeAttempt_AndUpdatesCompetency()
    {
        await using var db = CreateContext();
        var user = await EnsureTestUserAsync(db, "phase5_successful_practice");
        var stt = new MockSpeechRecognitionService
        {
            IsAvailable = true,
            MockRecognizedText = "苹果"
        };
        var pron = new AIPronunciationService();
        var service = new AISpeakingService(db, stt, pron, NullLogger<AISpeakingService>.Instance);

        using var audioStream = new MemoryStream(Encoding.UTF8.GetBytes("RIFF1234WAVEfmt "));

        var result = await service.SubmitPracticeAsync(
            user.Id,
            new SubmitSpeakingPracticeDto
            {
                PracticeType = "WORD",
                HskLevel = 1,
                TargetTextZh = "苹果",
                TargetPinyin = "píngguǒ",
                TargetMeaningVi = "Quả táo",
                AudioDurationSeconds = 2
            },
            audioStream,
            "audio/wav");

        Assert.True(result.IsSttAvailable);
        Assert.Equal("苹果", result.RecognizedTranscriptZh);
        Assert.Equal(100.0, result.TranscriptAccuracyPercent);
        Assert.NotEqual(Guid.Empty, result.AttemptId);

        // Verify saved AiSpeakingAttempt has discarded audio status
        var dbAttempt = await db.AiSpeakingAttempts.FirstOrDefaultAsync(a => a.Id == result.AttemptId);
        Assert.NotNull(dbAttempt);
        Assert.Equal("PROCESSED_DISCARDED", dbAttempt.AudioStorageStatus);

        // Verify StudentPracticeAttempts has category = 'speaking'
        var practiceAttempt = await db.StudentPracticeAttempts.FirstOrDefaultAsync(a => a.ExerciseId == result.AttemptId.ToString());
        Assert.NotNull(practiceAttempt);
        Assert.Equal("speaking", practiceAttempt.Category);
        Assert.True(practiceAttempt.IsCorrect);

        // Verify Competency Profile recognizes real speaking practice data
        var competencyService = new CompetencyProfileService(db);
        var profile = await competencyService.GetCompetencyProfileAsync(user.Id);

        Assert.True(profile.HasSpeakingAudioData);
        var speakingSkill = profile.MacroSkills.FirstOrDefault(s => s.SkillCategory == "speaking");
        Assert.NotNull(speakingSkill);
        Assert.True(speakingSkill.TotalAttempts >= 1);
        Assert.True(speakingSkill.IsMeasuredRealData);
        Assert.Equal(100.0, speakingSkill.AccuracyPercent);
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task SubmitPractice_RejectsEmptyAudioAndEmptyDirectText()
    {
        await using var db = CreateContext();
        var user = await EnsureTestUserAsync(db, "phase5_empty_sub");
        var stt = new MockSpeechRecognitionService();
        var pron = new AIPronunciationService();
        var service = new AISpeakingService(db, stt, pron, NullLogger<AISpeakingService>.Instance);

        await Assert.ThrowsAsync<AITutorException>(async () =>
        {
            await service.SubmitPracticeAsync(
                user.Id,
                new SubmitSpeakingPracticeDto
                {
                    PracticeType = "WORD",
                    TargetTextZh = "你好",
                    DirectText = null
                },
                null,
                null);
        });
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task ConversationAudio_TranscribesAudioAndProgressesConversation()
    {
        await using var db = CreateContext();
        var user = await EnsureTestUserAsync(db, "phase5_convo_audio");
        var stt = new MockSpeechRecognitionService
        {
            IsAvailable = true,
            MockRecognizedText = "你好我想喝一杯热咖啡"
        };
        var aiProvider = new MockAIProvider(
            "{\"replyZh\":\"好的，请稍等，热咖啡马上来。\",\"replyPinyin\":\"Hǎo de, qǐng shāoděng, rè kāfēi mǎshàng lái.\",\"replyVi\":\"Được ạ, xin đợi một chút, cà phê nóng có ngay.\",\"hasError\":false,\"suggestedUserReplies\":[\"谢谢你\",\"多少钱\"]}");
        var convoService = new AIConversationService(db, aiProvider, new NoOpUsageLogger(), stt, NullLogger<AIConversationService>.Instance);

        // 1. Start conversation
        var session = await convoService.StartSessionAsync(user.Id, new StartConversationRequestDto
        {
            ScenarioCode = "cafe-order",
            HskLevel = 1
        });
        Assert.NotNull(session);
        Assert.Equal("ACTIVE", session.Status);

        // 2. Send audio message
        using var audioStream = new MemoryStream(Encoding.UTF8.GetBytes("fake audio bytes"));
        var updatedSession = await convoService.SendAudioMessageAsync(user.Id, session.Id, audioStream, "audio/webm", requestVietnamese: true);

        Assert.Equal(3, updatedSession.Messages.Count); // initial ai + user + ai reply
        Assert.Equal("你好我想喝一杯热咖啡", updatedSession.Messages[1].ContentZh);
        Assert.Equal("user", updatedSession.Messages[1].Role);
        Assert.Equal("assistant", updatedSession.Messages[2].Role);

        // 3. End session and verify speaking practice attempt logged
        var ended = await convoService.EndSessionAsync(user.Id, session.Id);
        Assert.Equal("COMPLETED", ended.Status);
        Assert.NotNull(ended.SummaryVi);

        var practiceAttempt = await db.StudentPracticeAttempts.FirstOrDefaultAsync(a => a.ExerciseId == session.Id.ToString());
        Assert.NotNull(practiceAttempt);
        Assert.Equal("speaking", practiceAttempt.Category);
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task ConversationAudio_AttachesBackendTtsWithoutLosingPersistedMessages()
    {
        await using var db = CreateContext();
        var user = await EnsureTestUserAsync(db, "phase5_convo_tts");
        var stt = new MockSpeechRecognitionService { MockRecognizedText = "你好" };
        var aiProvider = new MockAIProvider(
            "{\"replyZh\":\"你好！\",\"replyPinyin\":\"Nǐ hǎo!\",\"replyVi\":\"Xin chào!\",\"hasError\":false,\"suggestedUserReplies\":[]}");
        var tts = new MockTextToSpeechService();
        var service = new AIConversationService(db, aiProvider, new NoOpUsageLogger(), stt, NullLogger<AIConversationService>.Instance, tts);
        var session = await service.StartSessionAsync(user.Id, new StartConversationRequestDto { ScenarioCode = "daily-greeting", HskLevel = 1 });

        using var audioStream = new MemoryStream(Encoding.UTF8.GetBytes("test audio"));
        var result = await service.SendAudioMessageAsync(user.Id, session.Id, audioStream, "audio/webm", requestVietnamese: true);

        Assert.Equal(3, result.Messages.Count);
        Assert.Equal("你好！", result.Messages[^1].ContentZh);
        Assert.StartsWith("data:audio/wav;base64,", result.ResponseAudioDataUrl);
        Assert.Equal(2, await db.AiMessages.CountAsync(m => m.SessionId == session.Id && m.Role == "assistant"));
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task SpeakingStats_SummarizesCompletedAttemptsAccurately()
    {
        await using var db = CreateContext();
        var user = await EnsureTestUserAsync(db, "phase5_stats_user");
        var stt = new MockSpeechRecognitionService
        {
            IsAvailable = true,
            MockRecognizedText = "老师"
        };
        var pron = new AIPronunciationService();
        var service = new AISpeakingService(db, stt, pron, NullLogger<AISpeakingService>.Instance);

        // Empty stats first
        var emptyStats = await service.GetStatsAsync(user.Id);
        Assert.Equal(0, emptyStats.TotalSpeakingAttempts);
        Assert.False(emptyStats.HasAudioAssessedData);

        // Submit one DirectText attempt (must NOT be counted in audio stats)
        await service.SubmitPracticeAsync(user.Id, new SubmitSpeakingPracticeDto
        {
            PracticeType = "WORD",
            HskLevel = 1,
            TargetTextZh = "老师",
            DirectText = "老师"
        }, null, null);

        var statsAfterDirectText = await service.GetStatsAsync(user.Id);
        Assert.Equal(0, statsAfterDirectText.TotalSpeakingAttempts);
        Assert.False(statsAfterDirectText.HasAudioAssessedData);

        // Submit one authentic AUDIO attempt
        using var audioStream = new MemoryStream(Encoding.UTF8.GetBytes("fake audio bytes"));
        await service.SubmitPracticeAsync(user.Id, new SubmitSpeakingPracticeDto
        {
            PracticeType = "WORD",
            HskLevel = 1,
            TargetTextZh = "老师",
            AudioDurationSeconds = 2
        }, audioStream, "audio/wav");

        var populatedStats = await service.GetStatsAsync(user.Id);
        Assert.Equal(1, populatedStats.TotalSpeakingAttempts);
        Assert.Equal(1, populatedStats.CompletedWords);
        Assert.True(populatedStats.HasAudioAssessedData);
    }

    [Fact]
    [Trait("Category", "Integration")]
    public async Task DirectText_DoesNotCreateSpeakingPracticeAttempt_AndDoesNotIncreaseCompetency()
    {
        await using var db = CreateContext();
        var user = await EnsureTestUserAsync(db, "phase5_direct_text_isolation");
        var stt = new MockSpeechRecognitionService();
        var pron = new AIPronunciationService();
        var service = new AISpeakingService(db, stt, pron, NullLogger<AISpeakingService>.Instance);

        // 1. Submit 100% matched DirectText practice
        var result = await service.SubmitPracticeAsync(user.Id, new SubmitSpeakingPracticeDto
        {
            PracticeType = "WORD",
            HskLevel = 1,
            TargetTextZh = "苹果",
            TargetPinyin = "píngguǒ",
            DirectText = "苹果"
        }, null, null);

        Assert.True(result.IsDirectTextInput);
        Assert.Equal(100.0, result.TranscriptAccuracyPercent);
        Assert.Contains("DirectText", result.EvaluationFeedbackVi);

        // 2. Verify AiSpeakingAttempt was marked with DIRECT_TEXT
        var speakingAttempt = await db.AiSpeakingAttempts.FirstOrDefaultAsync(a => a.Id == result.AttemptId);
        Assert.NotNull(speakingAttempt);
        Assert.Equal("DIRECT_TEXT", speakingAttempt.AudioStorageStatus);
        Assert.Equal(0, speakingAttempt.DurationSeconds);

        // 3. Verify NO StudentPracticeAttempt was created with category 'speaking'
        var practiceAttempt = await db.StudentPracticeAttempts.FirstOrDefaultAsync(a => a.ExerciseId == result.AttemptId.ToString());
        Assert.Null(practiceAttempt);

        // 4. Verify Competency Profile keeps Speaking as NOT_ASSESSED
        var competencyService = new CompetencyProfileService(db);
        var profile = await competencyService.GetCompetencyProfileAsync(user.Id);

        Assert.False(profile.HasSpeakingAudioData, "DirectText must NOT activate HasSpeakingAudioData");
        Assert.Contains("Chưa có dữ liệu âm thanh hợp lệ", profile.SpeakingAudioNote);
        var speakingSkill = profile.MacroSkills.FirstOrDefault(s => s.SkillCategory == "speaking");
        Assert.NotNull(speakingSkill);
        Assert.Equal(0, speakingSkill.TotalAttempts);
        Assert.Equal(0.0, speakingSkill.MasteryScore);
        Assert.Equal("NOT_ASSESSED", speakingSkill.MasteryTier);
    }

    [Fact]
    public async Task LcsAlignment_DuplicateCharacters_DoesNotOvercount()
    {
        var pron = new AIPronunciationService();

        // Target: 妈妈 (2 chars), Recognized: 妈 (1 char)
        // With true LCS alignment, only 1 妈 matches. The 2nd 妈 is MISSED.
        // Old string.Contains() mistakenly matched both (100%). True LCS must be 50%.
        var result = pron.EvaluatePronunciation(
            targetZh: "妈妈",
            targetPinyin: "māma",
            targetMeaningVi: "Mẹ",
            recognizedZh: "妈",
            hskLevel: 1,
            practiceType: "WORD");

        Assert.Equal(50.0, result.TranscriptAccuracyPercent);
        Assert.Equal(2, result.WordBreakdown.Count);
        Assert.Equal("MATCHED", result.WordBreakdown[0].Status);
        Assert.Equal("MISSED", result.WordBreakdown[1].Status);
    }

    [Fact]
    public async Task LcsAlignment_InvertedCharacters_DoesNotCountAsFullMatch()
    {
        var pron = new AIPronunciationService();

        // Target: 苹果 (apple), Recognized: 果苹 (inverted order)
        // Relative order is violated! LCS length is 1 (either 苹 or 果).
        // Old string.Contains() gave 100%. True LCS must be 50%.
        var result = pron.EvaluatePronunciation(
            targetZh: "苹果",
            targetPinyin: "píngguǒ",
            targetMeaningVi: "Quả táo",
            recognizedZh: "果苹",
            hskLevel: 1,
            practiceType: "WORD");

        Assert.Equal(50.0, result.TranscriptAccuracyPercent);
        Assert.Contains(result.WordBreakdown, w => w.Status == "MATCHED");
        Assert.Contains(result.WordBreakdown, w => w.Status == "MISSED");
        Assert.Contains(result.WordBreakdown, w => w.Status == "EXTRA");
    }

    [Fact]
    public async Task LcsAlignment_ExtraCharacters_PenalizesAccuracy_AndPreservesOrder()
    {
        var pron = new AIPronunciationService();

        // Target: 你好 (2 chars), Recognized: 你好啊 (3 chars with extra 啊)
        // Matched: 2, Extra: 1. Max length: 3. Accuracy: 2 / 3 = 66.7%
        var result = pron.EvaluatePronunciation(
            targetZh: "你好",
            targetPinyin: "nǐ hǎo",
            targetMeaningVi: "Xin chào",
            recognizedZh: "你好啊",
            hskLevel: 1,
            practiceType: "WORD");

        Assert.Equal(66.7, result.TranscriptAccuracyPercent);
        Assert.Equal("MATCHED", result.WordBreakdown[0].Status);
        Assert.Equal("MATCHED", result.WordBreakdown[1].Status);
        Assert.Contains(result.WordBreakdown, w => w.Status == "EXTRA" && w.CharacterOrWord == "啊");
    }

    [Fact]
    public async Task SpeechRecognition_Gemini_ConfidenceIsNull_NeverFaked()
    {
        var pron = new AIPronunciationService();

        // Gemini STT result returns Confidence = null and ConfidenceStatus = "UNAVAILABLE"
        var result = pron.EvaluatePronunciation(
            targetZh: "你好",
            targetPinyin: "nǐ hǎo",
            targetMeaningVi: "Xin chào",
            recognizedZh: "你好",
            hskLevel: 1,
            practiceType: "WORD",
            sttProvider: "GeminiMultimodalAudioSTT",
            isSttAvailable: true,
            sttConfidence: null,
            sttConfidenceStatus: "UNAVAILABLE");

        Assert.Null(result.SttConfidence);
        Assert.Equal("UNAVAILABLE", result.SttConfidenceStatus);
    }

    private sealed class MockSpeechRecognitionService : ISpeechRecognitionService
    {
        public bool IsAvailable { get; set; } = true;
        public string ProviderName => "MockAudioSTT";
        public string MockRecognizedText { get; set; } = "你好";
        public string? SimulateErrorCode { get; set; }

        public Task<SpeechRecognitionResult> RecognizeSpeechAsync(
            Stream audioStream,
            string contentType,
            string targetLanguage = "zh-CN",
            CancellationToken cancellationToken = default)
        {
            if (!IsAvailable || !string.IsNullOrWhiteSpace(SimulateErrorCode))
            {
                return Task.FromResult(new SpeechRecognitionResult
                {
                    IsSuccess = false,
                    ErrorCode = SimulateErrorCode ?? "STT_UNAVAILABLE",
                    ErrorMessage = "Dịch vụ nhận diện giọng nói (STT Provider) chưa sẵn sàng.",
                    Provider = ProviderName
                });
            }

            return Task.FromResult(new SpeechRecognitionResult
            {
                IsSuccess = true,
                RecognizedText = MockRecognizedText,
                Confidence = null, // No fake 0.95 confidence
                ConfidenceStatus = "UNAVAILABLE",
                Provider = ProviderName
            });
        }
    }

    private sealed class MockAIProvider : IAIProvider
    {
        private readonly string _responseJson;

        public MockAIProvider(string responseJson)
        {
            _responseJson = responseJson;
        }

        public Task<AIProviderResponse> GenerateContentAsync(AIProviderRequest request, CancellationToken cancellationToken = default)
        {
            return Task.FromResult(new AIProviderResponse
            {
                RawText = _responseJson,
                Model = "mock-model",
                Provider = "Mock",
                IsMock = true
            });
        }
    }

    private sealed class NoOpUsageLogger : IAIUsageLogger
    {
        public Task LogAsync(Guid userId, string feature, AIProviderResponse? response, bool isSuccess, string? errorCode, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task EnsureWithinDailyBudgetAsync(Guid userId, CancellationToken cancellationToken = default) => Task.CompletedTask;
    }

    private sealed class MockTextToSpeechService : ITextToSpeechService
    {
        public Task<SpeechSynthesisResult> SynthesizeChineseAsync(string text, CancellationToken ct = default) =>
            Task.FromResult(new SpeechSynthesisResult(true, new byte[64], "Gemini", "gemini-test-tts"));
    }
}
