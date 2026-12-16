using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using ZhongWenHub.Business.Authentication.DTOs;
using ZhongWenHub.Business.Learning.DTOs;
using ZhongWenHub.Data.Persistence;
using Xunit;

namespace ZhongWenHub.IntegrationTests;

public sealed class SrsSessionIsolationTests
{
    private sealed class SrsTestFactory(string connectionString) : CustomWebApplicationFactory(connectionString)
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.ConfigureServices(services =>
            {
                var workers = services.Where(d => d.ServiceType == typeof(IHostedService)
                    && d.ImplementationType?.Name is "SePayPollingWorker" or "VideoStorageCleanupWorker").ToArray();
                foreach (var worker in workers) services.Remove(worker);
            });
        }
    }

    [SqlServerFact]
    public async Task RepeatedCompletion_UsesSessionId_AndKeepsStudentsSeparate()
    {
        var anchor = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated migration verification anchor is required.");
        await using var database = await IsolatedIntegrationDatabase.CreateAsync(anchor);
        await using var factory = new SrsTestFactory(database.ConnectionString);
        await factory.InitializeAsync();
        using var client = factory.CreateClient();

        async Task<LoginResponseDto> Login(string email, string password)
        {
            using var response = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequestDto
            {
                UsernameOrEmail = email, Password = password
            });
            response.EnsureSuccessStatusCode();
            return (await response.Content.ReadFromJsonAsync<LoginResponseDto>())!;
        }

        async Task<HttpResponseMessage> Post(string token, string path, object body)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = JsonContent.Create(body) };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return await client.SendAsync(request);
        }

        var first = await Login("student@zhongwenhub.edu.vn", "StudentPassword123!");
        var email = $"srs-qa-{Guid.NewGuid():N}@example.test";
        const string password = "SyntheticPass123!";
        using var registration = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequestDto
        {
            FullName = "Synthetic SRS QA", Email = email, Username = $"qa_{Guid.NewGuid():N}"[..18],
            Password = password, ConfirmPassword = password
        });
        Assert.Equal(HttpStatusCode.Created, registration.StatusCode);
        var second = await Login(email, password);
        var word = $"qa-{Guid.NewGuid():N}";
        using var invalidReview = await Post(first.AccessToken, "/api/v1/learning/me/vocabulary/reviews", new { vocabularyId = word, rating = "unknown" });
        Assert.Equal(HttpStatusCode.BadRequest, invalidReview.StatusCode);
        using var review = await Post(first.AccessToken, "/api/v1/learning/me/vocabulary/reviews", new { vocabularyId = word, rating = "good" });
        Assert.Equal(HttpStatusCode.OK, review.StatusCode);
        using var otherReview = await Post(second.AccessToken, "/api/v1/learning/me/vocabulary/reviews", new { vocabularyId = word, rating = "again" });
        Assert.Equal(HttpStatusCode.OK, otherReview.StatusCode);

        var session = Guid.NewGuid().ToString("N");
        const string complete = "/api/v1/learning/me/vocabulary/session-complete";
        var payload = new { sessionId = session, wordsReviewedCount = 10 };
        using var missingId = await Post(first.AccessToken, complete, new { wordsReviewedCount = 10 });
        Assert.Equal(HttpStatusCode.BadRequest, missingId.StatusCode);
        using var invalidCount = await Post(first.AccessToken, complete, new { sessionId = session, wordsReviewedCount = -1 });
        Assert.Equal(HttpStatusCode.BadRequest, invalidCount.StatusCode);
        using var initial = await Post(first.AccessToken, complete, payload);
        Assert.Equal(HttpStatusCode.OK, initial.StatusCode);
        var initialState = (await initial.Content.ReadFromJsonAsync<StudentLearningStateDto>())!;
        using var repeat = await Post(first.AccessToken, complete, payload);
        Assert.Equal(HttpStatusCode.OK, repeat.StatusCode);
        var repeatState = (await repeat.Content.ReadFromJsonAsync<StudentLearningStateDto>())!;
        Assert.Equal(initialState.XpTotal, repeatState.XpTotal);
        Assert.Equal(initialState.DailyActivityHistory.OrderBy(x => x.Key).Select(x => (x.Key, x.Value.Minutes, x.Value.XpEarned, x.Value.ReviewsCompleted)),
            repeatState.DailyActivityHistory.OrderBy(x => x.Key).Select(x => (x.Key, x.Value.Minutes, x.Value.XpEarned, x.Value.ReviewsCompleted)));
        using var next = await Post(first.AccessToken, complete, new { sessionId = Guid.NewGuid().ToString("N"), wordsReviewedCount = 10 });
        Assert.Equal(HttpStatusCode.OK, next.StatusCode);
        var nextState = (await next.Content.ReadFromJsonAsync<StudentLearningStateDto>())!;
        Assert.Equal(initialState.XpTotal + 30, nextState.XpTotal);
        var concurrentPayload = new { sessionId = Guid.NewGuid().ToString("N"), wordsReviewedCount = 10 };
        var concurrent = await Task.WhenAll(Enumerable.Range(0, 6)
            .Select(_ => Post(first.AccessToken, complete, concurrentPayload)));
        foreach (var response in concurrent)
        {
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            response.Dispose();
        }
        using var read = new HttpRequestMessage(HttpMethod.Get, "/api/v1/learning/me");
        read.Headers.Authorization = new AuthenticationHeaderValue("Bearer", first.AccessToken);
        using var final = await client.SendAsync(read);
        Assert.Equal(HttpStatusCode.OK, final.StatusCode);
        var finalState = (await final.Content.ReadFromJsonAsync<StudentLearningStateDto>())!;
        Assert.Equal(nextState.XpTotal + 30, finalState.XpTotal);
        var nextDaily = nextState.DailyActivityHistory.Values.Single();
        var finalDaily = finalState.DailyActivityHistory.Values.Single();
        Assert.Equal(nextDaily.ReviewsCompleted + 10, finalDaily.ReviewsCompleted);
        Assert.Equal(nextDaily.Minutes + 5, finalDaily.Minutes);
        using var other = await Post(second.AccessToken, complete, payload);
        Assert.Equal(HttpStatusCode.OK, other.StatusCode);
        var otherState = (await other.Content.ReadFromJsonAsync<StudentLearningStateDto>())!;
        Assert.Equal(30, otherState.XpTotal);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var reviews = await db.StudentVocabularyProgresses.AsNoTracking().Where(x => x.VocabularyId == word).ToListAsync();
        Assert.Equal(2, reviews.Count);
        Assert.Equal(2, reviews.Select(x => x.UserId).Distinct().Count());
        Assert.Contains(reviews, x => x.ReviewCount == 1 && x.CorrectCount == 1);
        Assert.Contains(reviews, x => x.ReviewCount == 1 && x.CorrectCount == 0);
        var firstId = Guid.Parse(initialState.StudentId);
        var events = await db.StudentXpTransactions.AsNoTracking().Where(x => x.Source == "SRS_SESSION" && x.UserId == firstId).ToListAsync();
        Assert.Equal(3, events.Count);
        Assert.All(events, x => Assert.Equal(30, x.Amount));
    }
}
