using System.Text;
using System.Text.Json;
using System.Net;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.AILearning.Services.Speech;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.AI;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public sealed class VideoSubtitleGenerationTests
{
    private static byte[] Envelope(string segments, string status = "completed") => Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new
    {
        status,
        steps = new[] { new { type = "model_output", content = new[] { new { type = "text", text = "{\"segments\":" + segments + "}" } } } }
    }));

    [Fact]
    public void ParsesTimedChineseWithPinyinAndVietnamese()
    {
        var bytes = Envelope("""[{"startMs":0,"endMs":1500,"chineseText":"你好","pinyin":"Nǐ hǎo","vietnameseText":"Xin chào"},{"startMs":1500,"endMs":2500,"chineseText":"谢谢","pinyin":"Xièxie","vietnameseText":"Cảm ơn"}]""");
        var result = GeminiVideoSubtitleGenerationService.ParseResponse(bytes, 3);
        Assert.Equal(2, result.Count);
        Assert.Equal("你好", result[0].ChineseText);
        Assert.Equal(1, result[1].Order);
    }

    [Theory]
    [InlineData("[]")]
    [InlineData("""[{"startMs":0,"endMs":4000,"chineseText":"你","pinyin":"nǐ","vietnameseText":"bạn"}]""")]
    [InlineData("""[{"startMs":100,"endMs":500,"chineseText":"你","pinyin":"nǐ","vietnameseText":"bạn"},{"startMs":400,"endMs":900,"chineseText":"好","pinyin":"hǎo","vietnameseText":"tốt"}]""")]
    [InlineData("""[{"startMs":0,"endMs":1000,"chineseText":"你","pinyin":"","vietnameseText":"bạn"}]""")]
    public void RejectsInvalidOrIncompleteDrafts(string segments)
    {
        var error = Assert.Throws<SubtitleGenerationException>(() => GeminiVideoSubtitleGenerationService.ParseResponse(Envelope(segments), 3));
        Assert.Equal(502, error.StatusCode);
    }

    [Fact]
    public void RejectsUnfinishedAndMalformedResponses()
    {
        Assert.Throws<SubtitleGenerationException>(() => GeminiVideoSubtitleGenerationService.ParseResponse(Envelope("[]", "in_progress"), 3));
        Assert.Throws<SubtitleGenerationException>(() => GeminiVideoSubtitleGenerationService.ParseResponse(Encoding.UTF8.GetBytes("bad json"), 3));
    }

    [Fact]
    public void PayloadUsesCanonicalPublicVideoAndStructuredOutput()
    {
        var payload = JsonSerializer.SerializeToElement(GeminiVideoSubtitleGenerationService.CreatePayload("gemini-test", "kKmkCTy-x2w", 180));
        Assert.False(payload.GetProperty("store").GetBoolean());
        Assert.Equal("https://www.youtube.com/watch?v=kKmkCTy-x2w", payload.GetProperty("input")[1].GetProperty("uri").GetString());
        Assert.Equal("application/json", payload.GetProperty("response_format").GetProperty("mime_type").GetString());
        Assert.Throws<ArgumentException>(() => GeminiVideoSubtitleGenerationService.CreatePayload("gemini-test", "https://evil.example", 180));
    }

    [Fact]
    public void ReadsProviderTokenUsageForBudgetAccounting()
    {
        var bytes = Encoding.UTF8.GetBytes("""{"usage":{"total_input_tokens":123,"total_output_tokens":45,"total_tokens":178}}""");
        var usage = GeminiVideoSubtitleGenerationService.ParseUsage(bytes, "gemini-test", 42);
        Assert.Equal(123, usage.PromptTokens);
        Assert.Equal(45, usage.CompletionTokens);
        Assert.Equal(178, usage.TotalTokens);
        Assert.Equal(42, usage.LatencyMs);
    }

    private sealed class StubHandler(Func<HttpRequestMessage, HttpResponseMessage> reply) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) => Task.FromResult(reply(request));
    }

    private static async Task<ApplicationDbContext> CreateDbAsync(IDataProtectionProvider protection, int dailyLimit = 0)
    {
        var db = new ApplicationDbContext(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"subtitle-test-{Guid.NewGuid():N}").Options);
        db.SystemSettings.Add(new SystemSetting
        {
            Key = ConfigurableAIProvider.AiConfigSettingKey,
            Value = JsonSerializer.Serialize(new
            {
                featureRouting = new { AI_CONVERSATION = "" },
                providers = new[] { new { id = "default", isEnabled = true, provider = "Gemini", model = "gemini-test", apiKey = AiApiKeyProtector.Protect("synthetic-test-key", protection), dailyLimit } }
            })
        });
        await db.SaveChangesAsync();
        return db;
    }

    [Fact]
    public async Task GeneratesDraftWithFakeHttpAndDoesNotSaveSubtitles()
    {
        var protection = new EphemeralDataProtectionProvider();
        await using var db = await CreateDbAsync(protection);
        var calls = 0;
        var reply = Envelope("""[{"startMs":0,"endMs":1200,"chineseText":"你好","pinyin":"Nǐ hǎo","vietnameseText":"Xin chào"}]""");
        using var client = new HttpClient(new StubHandler(request =>
        {
            calls++;
            Assert.Equal("https://generativelanguage.googleapis.com/v1beta/interactions", request.RequestUri!.ToString());
            Assert.True(request.Headers.Contains("x-goog-api-key"));
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(reply) };
        }));
        var service = new GeminiVideoSubtitleGenerationService(client, new SpeechProviderProfileResolver(db, protection), db);
        var result = await service.GenerateAsync("kKmkCTy-x2w", 3, default);
        Assert.Equal(1, calls);
        Assert.Single(result.Segments);
        Assert.Equal("Gemini", result.Usage.Provider);
        Assert.Empty(db.VideoSubtitleSegments);
    }

    [Fact]
    public async Task EnforcesConfiguredDailyLimitBeforeHttp()
    {
        var protection = new EphemeralDataProtectionProvider();
        await using var db = await CreateDbAsync(protection, dailyLimit: 1);
        db.AiUsageLogs.Add(new AiUsageLog { UserId = Guid.NewGuid(), Success = true, CreatedAt = DateTime.UtcNow });
        await db.SaveChangesAsync();
        using var client = new HttpClient(new StubHandler(_ => throw new InvalidOperationException("HTTP must not run")));
        var service = new GeminiVideoSubtitleGenerationService(client, new SpeechProviderProfileResolver(db, protection), db);
        var error = await Assert.ThrowsAsync<SubtitleGenerationException>(() => service.GenerateAsync("kKmkCTy-x2w", 3, default));
        Assert.Equal(429, error.StatusCode);
    }

    [Theory]
    [InlineData(HttpStatusCode.Forbidden, 502, "quyền truy cập")]
    [InlineData(HttpStatusCode.NotFound, 502, "không tìm thấy")]
    [InlineData(HttpStatusCode.BadRequest, 502, "không nhận yêu cầu")]
    [InlineData(HttpStatusCode.TooManyRequests, 429, "giới hạn")]
    public async Task ReturnsActionableErrorsWithoutProviderResponseBody(HttpStatusCode status, int expectedStatus, string message)
    {
        var protection = new EphemeralDataProtectionProvider();
        await using var db = await CreateDbAsync(protection);
        using var client = new HttpClient(new StubHandler(_ => new HttpResponseMessage(status)
        {
            Content = new StringContent("sensitive provider response")
        }));
        var service = new GeminiVideoSubtitleGenerationService(client, new SpeechProviderProfileResolver(db, protection), db);
        var error = await Assert.ThrowsAsync<SubtitleGenerationException>(() => service.GenerateAsync("kKmkCTy-x2w", 3, default));
        Assert.Equal(expectedStatus, error.StatusCode);
        Assert.Contains(message, error.Message);
        Assert.DoesNotContain("sensitive provider response", error.Message);
    }
}
