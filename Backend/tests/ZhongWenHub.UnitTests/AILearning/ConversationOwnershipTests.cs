using System;
using System.IO;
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
using ZhongWenHub.Data.Entities.AI;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests.AILearning;

public class ConversationOwnershipTests
{
    [Fact]
    public async Task Conversation_IsPrivateAndCompletingTwiceRecordsOnePracticeAttempt()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"Conversation_{Guid.NewGuid():N}").Options;
        await using var db = new ApplicationDbContext(options);
        var service = new AIConversationService(db, new MockAIProvider(), new NoOpUsageLogger(),
            new RejectSpeechService(), NullLogger<AIConversationService>.Instance);
        var owner = Guid.NewGuid();
        var other = Guid.NewGuid();
        var session = await service.StartSessionAsync(owner, new StartConversationRequestDto { ScenarioCode = "daily-greeting", HskLevel = 1 });
        await service.SendMessageAsync(owner, session.Id, new SendConversationMessageRequestDto { Message = "你好" });

        Assert.Empty(await service.ListSessionsAsync(other));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => service.GetSessionDetailAsync(other, session.Id));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => service.SendMessageAsync(other, session.Id, new SendConversationMessageRequestDto { Message = "你好" }));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => service.SendAudioMessageAsync(other, session.Id, new MemoryStream(new byte[] { 1 }), "audio/webm"));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => service.EndSessionAsync(other, session.Id));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => service.UpdatePreferencesAsync(other, session.Id, new UpdateConversationPreferencesDto()));

        var tutor = new AiConversationSession { UserId = owner, SessionType = "TUTOR" };
        db.AiConversationSessions.Add(tutor);
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<KeyNotFoundException>(() => service.GetSessionDetailAsync(owner, tutor.Id));
        await Assert.ThrowsAsync<KeyNotFoundException>(() => service.EndSessionAsync(owner, tutor.Id));

        var first = await service.EndSessionAsync(owner, session.Id);
        var retry = await service.EndSessionAsync(owner, session.Id);
        Assert.Equal("COMPLETED", first.Status);
        Assert.Equal(first.SummaryVi, retry.SummaryVi);
        Assert.Equal(3, (await service.GetSessionDetailAsync(owner, session.Id)).Messages.Count);
        Assert.Equal(1, await db.StudentPracticeAttempts.CountAsync(a => a.UserId == owner && a.ExerciseId == session.Id.ToString()));
        var profile = await new CompetencyProfileService(db).GetCompetencyProfileAsync(owner);
        Assert.False(profile.HasSpeakingAudioData);
        var speaking = Assert.Single(profile.MacroSkills, s => s.SkillCategory == "speaking");
        Assert.Equal(0, speaking.TotalAttempts);
        Assert.Equal("NOT_ASSESSED", speaking.MasteryTier);
    }

    private sealed class NoOpUsageLogger : IAIUsageLogger
    {
        public Task EnsureWithinDailyBudgetAsync(Guid userId, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task LogAsync(Guid userId, string feature, AIProviderResponse? response, bool success, string? errorCode = null, CancellationToken cancellationToken = default) => Task.CompletedTask;
    }

    private sealed class RejectSpeechService : ISpeechRecognitionService
    {
        public bool IsAvailable => false;
        public string ProviderName => "Unavailable";
        public Task<SpeechRecognitionResult> RecognizeSpeechAsync(Stream audioStream, string contentType, string targetLanguage = "zh-CN", CancellationToken cancellationToken = default) =>
            throw new InvalidOperationException("Speech must not be called for another user's session.");
    }
}
