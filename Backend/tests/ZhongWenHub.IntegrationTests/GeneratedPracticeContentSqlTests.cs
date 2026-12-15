using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using ZhongWenHub.Business.Authentication.DTOs;
using ZhongWenHub.Business.QuestionBank.DTOs;
using ZhongWenHub.Business.QuestionBank.Helpers;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public sealed class GeneratedPracticeContentSqlTests
{
    private sealed class Factory(string connectionString) : CustomWebApplicationFactory(connectionString)
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureServices(services =>
            {
                foreach (var worker in services.Where(d => d.ServiceType == typeof(IHostedService)
                    && d.ImplementationType?.Name is "SePayPollingWorker" or "VideoStorageCleanupWorker").ToArray())
                    services.Remove(worker);
            });
        }
    }

    private static string FindImportFile()
    {
        foreach (var start in new[] { Directory.GetCurrentDirectory(), AppContext.BaseDirectory })
        {
            for (var dir = new DirectoryInfo(start); dir != null; dir = dir.Parent)
            {
                var path = Path.Combine(dir.FullName, "data", "practice-generated", "v1", "import.json");
                if (File.Exists(path)) return path;
            }
        }
        throw new FileNotFoundException("Generated practice import was not found in the repository.");
    }

    private static List<string> OrderTokens(List<string> tokens, string answer)
    {
        var target = QuestionValidationHelper.NormalizeAnswerText(answer);
        var result = new List<string>();
        bool Search(List<string> remaining, string prefix)
        {
            if (remaining.Count == 0) return prefix == target;
            for (var i = 0; i < remaining.Count; i++)
            {
                var next = prefix + QuestionValidationHelper.NormalizeAnswerText(remaining[i]);
                if (!target.StartsWith(next, StringComparison.Ordinal)) continue;
                var rest = remaining.ToList();
                var token = rest[i];
                rest.RemoveAt(i);
                result.Add(token);
                if (Search(rest, next)) return true;
                result.RemoveAt(result.Count - 1);
            }
            return false;
        }
        Assert.True(Search(tokens.ToList(), string.Empty), "Tokens must form the stored answer.");
        return result;
    }

    private static void AssertNoAnswerKeys(JsonElement element)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            foreach (var property in element.EnumerateObject())
            {
                Assert.DoesNotContain(property.Name.ToLowerInvariant(), new[]
                {
                    "answer", "correctanswer", "correctoptionindex", "explanation"
                });
                AssertNoAnswerKeys(property.Value);
            }
        }
        else if (element.ValueKind == JsonValueKind.Array)
            foreach (var item in element.EnumerateArray()) AssertNoAnswerKeys(item);
    }

    [SqlServerFact]
    public async Task ImportGeneratedContent_ReviewPublishAndGradeFourFormats()
    {
        var anchor = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated migration verification anchor is required.");
        await using var database = await IsolatedIntegrationDatabase.CreateAsync(anchor);
        await using var factory = new Factory(database.ConnectionString);
        await factory.InitializeAsync();
        using var client = factory.CreateClient();

        async Task<string> Login(string email, string password)
        {
            using var response = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequestDto
            {
                UsernameOrEmail = email, Password = password
            });
            response.EnsureSuccessStatusCode();
            return (await response.Content.ReadFromJsonAsync<LoginResponseDto>())!.AccessToken;
        }

        async Task<HttpResponseMessage> Post(string token, string path, object body)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = JsonContent.Create(body) };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return await client.SendAsync(request);
        }

        async Task<HttpResponseMessage> Get(string token, string path)
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, path);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return await client.SendAsync(request);
        }

        var staff = await Login("contentmanager@zhongwenhub.edu.vn", "ContentManager123!");
        var student = await Login("student@zhongwenhub.edu.vn", "StudentPassword123!");
        using (var forbiddenBundle = await Get(student, "/api/v1/question-bank/bundled-practice-content"))
            Assert.Equal(HttpStatusCode.Forbidden, forbiddenBundle.StatusCode);
        using var bundle = await Get(staff, "/api/v1/question-bank/bundled-practice-content");
        bundle.EnsureSuccessStatusCode();
        var bundledBytes = await bundle.Content.ReadAsByteArrayAsync();
        Assert.Equal(await File.ReadAllBytesAsync(FindImportFile()), bundledBytes);
        var payload = JsonSerializer.Deserialize<ImportQuestionsRequestDto>(
            bundledBytes, new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
        Assert.Equal(80, payload.Items.Count);
        using (var forbidden = await Post(student, "/api/v1/question-bank/import", payload))
            Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);

        async Task<ImportQuestionsResultDto> Import(bool dryRun)
        {
            payload.DryRun = dryRun;
            using var response = await Post(staff, "/api/v1/question-bank/import", payload);
            response.EnsureSuccessStatusCode();
            return (await response.Content.ReadFromJsonAsync<ImportQuestionsResultDto>())!;
        }

        async Task<int> CountImported()
        {
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            return await db.Exercises.CountAsync(e => e.SourceId != null && e.SourceId.StartsWith("practice-v1:"));
        }

        var preview = await Import(true);
        Assert.True(preview.DryRun);
        Assert.True(preview.RejectedCount == 0, string.Join(" | ", preview.Rejections.Select(r => r.Reason)));
        Assert.Equal(80, preview.ImportedCount);
        Assert.Equal(0, await CountImported());

        var imported = await Import(false);
        Assert.Equal(80, imported.ImportedCount);
        Assert.Equal(80, await CountImported());
        var duplicate = await Import(false);
        Assert.Equal(0, duplicate.ImportedCount);
        Assert.Equal(80, duplicate.DuplicateSkippedCount);
        Assert.Equal(80, await CountImported());

        foreach (var type in new[] { "matching", "listen-fill-blank", "listen-order", "reading-cloze" })
        {
            var index = payload.Items.FindIndex(i => i.Type == type);
            Assert.True(index >= 0, $"Missing {type}.");
            var item = payload.Items[index];
            var id = imported.ImportedIds[index];
            using (var review = await Post(staff, $"/api/v1/question-bank/{id}/review",
                new ReviewQuestionRequestDto { Decision = "APPROVED", ReviewNotes = "Isolated test review" }))
                review.EnsureSuccessStatusCode();
            using (var publish = await Post(staff, $"/api/v1/question-bank/{id}/publish", new { }))
                publish.EnsureSuccessStatusCode();

            using (var recommendations = await Get(student, "/api/v1/question-bank/recommendations"))
            {
                recommendations.EnsureSuccessStatusCode();
                var counts = (await recommendations.Content.ReadFromJsonAsync<AdaptiveRecommendationsResponseDto>())!;
                using var countScope = factory.Services.CreateScope();
                var countDb = countScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                var expected = await countDb.Exercises.CountAsync(e => e.Status == "PUBLISHED" && e.Type == type && e.HskLevel == item.HskLevel);
                Assert.True(expected > 0);
                Assert.Equal(expected, counts.PublishedByTypeAndHsk[type][item.HskLevel]);
            }

            using var create = await Post(student, "/api/v1/question-bank/practice-sessions",
                new CreatePracticeSessionRequestDto { Type = type, HskLevel = item.HskLevel, QuestionCount = 1 });
            Assert.Equal(HttpStatusCode.Created, create.StatusCode);
            var json = await create.Content.ReadAsStringAsync();
            using (var doc = JsonDocument.Parse(json)) AssertNoAnswerKeys(doc.RootElement);
            var session = JsonSerializer.Deserialize<PracticeSessionDto>(json, new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
            var question = Assert.Single(session.Questions);
            Assert.Equal(id, question.Id);
            var answer = new SubmitPracticeAnswerDto { QuestionId = id };
            if (type == "matching")
            {
                Assert.Empty(question.MatchingPairs);
                answer.MatchingSelections = item.MatchingPairs!.Select(pair => new MatchingSelectionDto
                {
                    LeftId = question.MatchingLeftItems.Single(p => p.Hanzi == pair.Hanzi).Id,
                    RightId = question.MatchingRightItems.Single(p => p.Meaning == pair.Meaning).Id
                }).ToList();
            }
            else if (type == "listen-order")
                answer.OrderedTokens = OrderTokens(item.SentenceTokens!, item.CorrectAnswer!);
            else
                answer.ClozeAnswers = item.ClozeBlanks!.Select(b => b.Answer).ToList();

            using var submit = await Post(student, $"/api/v1/question-bank/practice-sessions/{session.SessionId}/submit",
                new SubmitPracticeSessionRequestDto { Answers = [answer] });
            submit.EnsureSuccessStatusCode();
            var result = (await submit.Content.ReadFromJsonAsync<SubmitPracticeSessionResultDto>())!;
            Assert.Equal(1, result.CorrectCount);
            Assert.True(Assert.Single(result.QuestionResults).IsCorrect);

            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var saved = await db.QuestionBankPracticeSessions.AsNoTracking().SingleAsync(s => s.Id == session.SessionId);
            Assert.Equal("COMPLETED", saved.Status);
            Assert.Equal(1, saved.CorrectCount);
            Assert.True(await db.StudentPracticeAttempts.AsNoTracking().AnyAsync(a =>
                a.UserId == saved.UserId && a.ExerciseId == id.ToString() && a.IsCorrect));
            Assert.Equal("PUBLISHED", (await db.Exercises.AsNoTracking().SingleAsync(e => e.Id == id)).Status);
        }
    }
}
