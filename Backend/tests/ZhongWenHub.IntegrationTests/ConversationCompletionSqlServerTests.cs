using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using ZhongWenHub.Business.AILearning;
using ZhongWenHub.Business.AILearning.Services.Speech;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.AI;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class ConversationCompletionSqlServerTests
{
    [SqlServerFact]
    public async Task ConcurrentCompletion_RecordsOneSpeakingAttempt()
    {
        var anchor = new SqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated SQL Server test connection is required."));
        if (!DatabaseSafetyGuard.IsMigrationVerificationDatabase(anchor.InitialCatalog))
            throw new InvalidOperationException("An isolated migration verification database is required.");
        var name = $"ZhongWenHub_MigrationVerify_{Guid.NewGuid():N}";
        var master = new SqlConnectionStringBuilder(anchor.ConnectionString) { InitialCatalog = "master" };
        var isolated = new SqlConnectionStringBuilder(anchor.ConnectionString) { InitialCatalog = name };
        DatabaseSafetyGuard.ValidateRuntimeConnection(isolated.ConnectionString, "Testing");
        DatabaseSafetyGuard.AssertSafeToDropTestDatabase(isolated.ConnectionString);
        var created = false;
        try
        {
            await using (var connection = new SqlConnection(master.ConnectionString))
            {
                await connection.OpenAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = "SELECT DB_ID(@name)";
                command.Parameters.AddWithValue("@name", name);
                var existing = await command.ExecuteScalarAsync();
                if (existing is not null && existing != DBNull.Value)
                    throw new InvalidOperationException("Refusing to use an existing database.");
                command.Parameters.Clear();
                command.CommandText = $"CREATE DATABASE [{name}]";
                await command.ExecuteNonQueryAsync();
                created = true;
            }
            var options = new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseSqlServer(isolated.ConnectionString, sql => sql.EnableRetryOnFailure()).Options;
            var userId = Guid.NewGuid();
            var sessionId = Guid.NewGuid();
            await using (var db = new ApplicationDbContext(options))
            {
                await db.Database.MigrateAsync();
                db.Users.Add(new ApplicationUser { Id = userId, UserName = "conversation-test", Email = "conversation@example.test" });
                db.AiConversationSessions.Add(new AiConversationSession { Id = sessionId, UserId = userId });
                db.AiMessages.Add(new AiMessage { SessionId = sessionId, UserId = userId, Role = "user", ContentZh = "你好" });
                await db.SaveChangesAsync();
            }
            async Task<string> Complete()
            {
                await using var db = new ApplicationDbContext(options);
                var service = new AIConversationService(db, new MockAIProvider(), new NoOpUsageLogger(),
                    new RejectSpeechService(), NullLogger<AIConversationService>.Instance);
                return (await service.EndSessionAsync(userId, sessionId)).Status;
            }
            var results = await Task.WhenAll(Complete(), Complete());
            Assert.All(results, status => Assert.Equal("COMPLETED", status));
            await using var verify = new ApplicationDbContext(options);
            var session = await verify.AiConversationSessions.AsNoTracking().SingleAsync(s => s.Id == sessionId);
            Assert.NotNull(session.EndedAt);
            Assert.Equal("COMPLETED", session.Status);
            Assert.Equal(1, await verify.StudentPracticeAttempts.CountAsync(a => a.UserId == userId && a.ExerciseId == sessionId.ToString()));
        }
        finally
        {
            if (created)
            {
                DatabaseSafetyGuard.AssertSafeToDropTestDatabase(isolated.ConnectionString);
                SqlConnection.ClearAllPools();
                await using var connection = new SqlConnection(master.ConnectionString);
                await connection.OpenAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = $"ALTER DATABASE [{name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{name}];";
                await command.ExecuteNonQueryAsync();
            }
        }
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
            throw new InvalidOperationException("No speech provider should be called.");
    }
}
