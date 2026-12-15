using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using ZhongWenHub.Business.Admin;
using ZhongWenHub.Business.Admin.DTOs;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class AdminAiProviderV2Tests
{
    [Theory]
    [InlineData("{")]
    [InlineData("{\"provider\":\"Gemini\",\"featureRouting\":{\"AI_TUTOR\":\"missing\"}}")]
    [InlineData("{\"provider\":\"Gemini\",\"featureRouting\":{\"AI_TUTOR\":\"missing\"},\"providers\":[]}")]
    [InlineData("{\"provider\":\"Gemini\",\"featureRouting\":{\"AI_TUTOR\":\"disabled\"},\"providers\":[{\"id\":\"disabled\",\"isEnabled\":false}]}")]
    public async Task InvalidStoredRouting_RejectsBeforeCallingAnyProvider(string config)
    {
        using var db = CreateDb();
        db.SystemSettings.Add(new SystemSetting { Key = ConfigurableAIProvider.AiConfigSettingKey, Value = config });
        await db.SaveChangesAsync();
        var handler = new StubHttpMessageHandler(_ => throw new InvalidOperationException("Unexpected provider call"));
        var options = Options.Create(new GeminiOptions { ApiKey = "test-key", Model = "test-model" });
        var router = new ConfigurableAIProvider(
            new GeminiProvider(new HttpClient(handler), options, NullLogger<GeminiProvider>.Instance),
            new MockAIProvider(), options,
            new OpenAICompatibleProvider(new HttpClient(handler), NullLogger<OpenAICompatibleProvider>.Instance),
            db, new TestHostEnvironment());

        var error = await Assert.ThrowsAsync<AITutorException>(() => router.GenerateContentAsync(
            new AIProviderRequest { Feature = "AI_TUTOR", UserPrompt = "test" }));
        Assert.Equal(502, error.StatusCode);
        Assert.Null(handler.LastRequestUri);
    }

    [Fact]
    public async Task RoutedProfileWithoutKey_DoesNotSendDefaultCredentials()
    {
        using var db = CreateDb();
        db.SystemSettings.Add(new SystemSetting
        {
            Key = ConfigurableAIProvider.AiConfigSettingKey,
            Value = """{"provider":"Gemini","apiKey":"default-test-key","featureRouting":{"AI_TUTOR":"other"},"providers":[{"id":"other","provider":"Gemini","isEnabled":true}]}"""
        });
        await db.SaveChangesAsync();
        var handler = new StubHttpMessageHandler(_ => throw new InvalidOperationException("Unexpected provider call"));
        var options = Options.Create(new GeminiOptions { ApiKey = "app-test-key" });
        var router = new ConfigurableAIProvider(
            new GeminiProvider(new HttpClient(handler), options, NullLogger<GeminiProvider>.Instance),
            new MockAIProvider(), options, dbContext: db, hostEnvironment: new TestHostEnvironment());

        var error = await Assert.ThrowsAsync<AITutorException>(() => router.GenerateContentAsync(
            new AIProviderRequest { Feature = "AI_TUTOR", UserPrompt = "test" }));
        Assert.Equal(503, error.StatusCode);
        Assert.Null(handler.LastRequestUri);
    }

    private sealed class StubHttpMessageHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, HttpResponseMessage> _handler;

        public StubHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> handler)
        {
            _handler = handler;
        }

        public string? LastAuthorizationHeader { get; private set; }
        public string? LastGeminiKeyHeader { get; private set; }
        public Uri? LastRequestUri { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            LastRequestUri = request.RequestUri;
            LastAuthorizationHeader = request.Headers.Authorization?.ToString();
            LastGeminiKeyHeader = request.Headers.TryGetValues("x-goog-api-key", out var vals) ? vals.FirstOrDefault() : null;
            return Task.FromResult(_handler(request));
        }
    }

    private static ApplicationDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"ai-v2-{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDbContext(options);
    }

    private sealed class TestHostEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Testing";
        public string ApplicationName { get; set; } = "ZhongWenHub.UnitTests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private static AdminOperationsService CreateOperationsService(
        ApplicationDbContext db,
        HttpMessageHandler httpHandler,
        IDataProtectionProvider dp)
    {
        return new AdminOperationsService(
            db,
            null!,
            NullLogger<AdminOperationsService>.Instance,
            httpHandler,
            (_, _) => Task.FromResult(new[] { IPAddress.Parse("8.8.8.8") }),
            Options.Create(new GeminiOptions()),
            supportEmailSender: null,
            hostEnvironment: new TestHostEnvironment(),
            dataProtectionProvider: dp);
    }

    [Fact]
    public async Task SaveAndGet_EncryptsApiKeyAtRest_AutoFillsBaseUrl_AndMasksKey()
    {
        using var db = CreateDb();
        var dp = DataProtectionProvider.Create("ZhongWenHub.Tests");
        var handler = new StubHttpMessageHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent("{}", Encoding.UTF8, "application/json")
        });
        var service = CreateOperationsService(db, handler, dp);

        const string rawSecret = "sk-test-secret-key-9876";
        var saved = await service.UpdateAiProviderConfigAsync(new UpdateAdminAiProviderConfigDto
        {
            Provider = "OpenAI",
            BaseUrl = string.Empty, // should auto-fill
            Model = "gpt-4o-mini",
            ApiKey = rawSecret
        });

        Assert.Equal("OpenAI", saved.Provider);
        Assert.Equal("https://api.openai.com/v1", saved.BaseUrl);
        Assert.True(saved.HasApiKey);
        Assert.Equal("****9876", saved.ApiKeyMasked);
        Assert.DoesNotContain(rawSecret, JsonSerializer.Serialize(saved), StringComparison.Ordinal);

        var dbRow = await db.SystemSettings.SingleAsync(s => s.Key == ConfigurableAIProvider.AiConfigSettingKey);
        Assert.Contains(AiApiKeyProtector.EncryptedPrefix, dbRow.Value, StringComparison.Ordinal);
        Assert.DoesNotContain(rawSecret, dbRow.Value, StringComparison.Ordinal);
    }

    [Fact]
    public async Task VerifyAndSave_WhenConnectionFails_PreservesExistingActiveConfig()
    {
        using var db = CreateDb();
        var dp = DataProtectionProvider.Create("ZhongWenHub.Tests");
        var shouldFail = false;

        var handler = new StubHttpMessageHandler(_ =>
        {
            if (shouldFail)
            {
                return new HttpResponseMessage(HttpStatusCode.Unauthorized)
                {
                    Content = new StringContent("{\"error\":{\"message\":\"Invalid API key\"}}", Encoding.UTF8, "application/json")
                };
            }
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"data\":[{\"id\":\"gpt-4o-mini\"}],\"choices\":[{\"message\":{\"content\":\"ok\"}}]}", Encoding.UTF8, "application/json")
            };
        });

        var service = CreateOperationsService(db, handler, dp);

        // Step 1: Verify & save valid OpenAI config
        var first = await service.VerifyAndSaveAiProviderConfigAsync(new UpdateAdminAiProviderConfigDto
        {
            Provider = "OpenAI",
            Model = "gpt-4o-mini",
            ApiKey = "sk-valid-key-1111"
        });
        Assert.True(first.Saved);
        Assert.NotNull(first.Config);
        Assert.Equal("CONNECTED", first.Config!.ConnectionStatus);
        Assert.NotNull(first.Config.LastVerifiedAt);

        // Step 2: Attempt Verify & save with failing Gemini key -> must NOT overwrite OpenAI config
        shouldFail = true;
        var second = await service.VerifyAndSaveAiProviderConfigAsync(new UpdateAdminAiProviderConfigDto
        {
            Provider = "Gemini",
            Model = "gemini-2.5-flash",
            ApiKey = "bad-gemini-key-2222"
        });

        Assert.False(second.Saved);
        Assert.False(second.TestResult.Success);
        Assert.NotNull(second.Config);
        Assert.Equal("OpenAI", second.Config!.Provider);
        Assert.Equal("gpt-4o-mini", second.Config.Model);
        Assert.Equal("****1111", second.Config.ApiKeyMasked);
    }

    [Fact]
    public async Task StudentAiRequest_WithoutFeatureRouting_UsesEncryptedDefaultProvider()
    {
        using var db = CreateDb();
        var dp = DataProtectionProvider.Create("ZhongWenHub.Tests");
        var handler = new StubHttpMessageHandler(req =>
        {
            if (req.RequestUri!.AbsolutePath.EndsWith("/models", StringComparison.OrdinalIgnoreCase))
            {
                return new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("{\"data\":[{\"id\":\"gpt-4o-mini\"}]}", Encoding.UTF8, "application/json")
                };
            }

            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(
                    "{\"choices\":[{\"message\":{\"content\":\"Xin chào! Đây là phản hồi từ AI Tutor.\"}}],\"usage\":{\"prompt_tokens\":10,\"completion_tokens\":12,\"total_tokens\":22}}",
                    Encoding.UTF8,
                    "application/json")
            };
        });

        var ops = CreateOperationsService(db, handler, dp);
        const string openAiKey = "sk-student-route-5555";
        var saveResult = await ops.VerifyAndSaveAiProviderConfigAsync(new UpdateAdminAiProviderConfigDto
        {
            Provider = "OpenAI",
            Model = "gpt-4o-mini",
            ApiKey = openAiKey
        });
        Assert.True(saveResult.Saved);

        // Now invoke ConfigurableAIProvider for Student AI_TUTOR with empty featureRouting
        var openAiProvider = new OpenAICompatibleProvider(
            new HttpClient(handler),
            NullLogger<OpenAICompatibleProvider>.Instance);
        var geminiProvider = new GeminiProvider(
            new HttpClient(handler),
            Options.Create(new GeminiOptions()),
            NullLogger<GeminiProvider>.Instance);
        var router = new ConfigurableAIProvider(
            geminiProvider,
            new MockAIProvider(),
            Options.Create(new GeminiOptions()),
            openAiProvider,
            db,
            new TestHostEnvironment(),
            dp);

        var aiResponse = await router.GenerateContentAsync(new AIProviderRequest
        {
            Feature = "AI_TUTOR",
            UserPrompt = "Giải thích ngữ pháp chữ 把"
        });

        Assert.Contains("AI Tutor", aiResponse.RawText, StringComparison.Ordinal);
        Assert.Equal("OpenAI", aiResponse.Provider);
        Assert.Equal("gpt-4o-mini", aiResponse.Model);
        Assert.Equal($"Bearer {openAiKey}", handler.LastAuthorizationHeader);
    }

    [Fact]
    public async Task ChangingProviderOrBaseUrl_DoesNotReuseOrSendOldApiKey()
    {
        using var db = CreateDb();
        var dp = DataProtectionProvider.Create("ZhongWenHub.Tests");
        var httpCalls = 0;
        var handler = new StubHttpMessageHandler(_ =>
        {
            httpCalls++;
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"ok\"}]}}]}", Encoding.UTF8, "application/json")
            };
        });

        var service = CreateOperationsService(db, handler, dp);
        await service.UpdateAiProviderConfigAsync(new UpdateAdminAiProviderConfigDto
        {
            Provider = "Gemini",
            BaseUrl = "https://generativelanguage.googleapis.com/v1beta",
            Model = "gemini-2.5-flash",
            ApiKey = "gem-secret-key-9999"
        });

        // Switch provider to OpenAI without providing a new key -> must NOT send Gemini key
        var switchProviderTest = await service.TestAiProviderConnectionAsync(new TestAiConnectionRequestDto
        {
            Provider = "OpenAI",
            BaseUrl = "https://api.openai.com/v1",
            Model = "gpt-4o-mini",
            ApiKey = null
        });
        Assert.False(switchProviderTest.Success);
        Assert.Equal("AUTH_ERROR", switchProviderTest.ErrorType);
        Assert.Equal(0, httpCalls);

        // Change BaseUrl on same provider without providing a new key -> must NOT send old key
        var switchUrlTest = await service.TestAiProviderConnectionAsync(new TestAiConnectionRequestDto
        {
            Provider = "Gemini",
            BaseUrl = "https://custom-proxy.example.com/v1beta",
            Model = "gemini-2.5-flash",
            ApiKey = null
        });
        Assert.False(switchUrlTest.Success);
        Assert.Equal("AUTH_ERROR", switchUrlTest.ErrorType);
        Assert.Equal(0, httpCalls);
    }

    [Fact]
    public async Task VerifyAndSave_TestsExactRequestedModel_AndEnforcesAdvancedRoutingAndDailyLimit()
    {
        using var db = CreateDb();
        var dp = DataProtectionProvider.Create("ZhongWenHub.Tests");
        Uri? lastVerifyUri = null;

        var handler = new StubHttpMessageHandler(req =>
        {
            lastVerifyUri = req.RequestUri;
            if (req.RequestUri!.AbsolutePath.EndsWith("/models", StringComparison.OrdinalIgnoreCase))
            {
                return new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("{\"models\":[{\"name\":\"models/gemini-2.5-pro\"}]}", Encoding.UTF8, "application/json")
                };
            }
            if (req.RequestUri.AbsolutePath.Contains("generateContent", StringComparison.OrdinalIgnoreCase))
            {
                return new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Gemini reply\"}]}}]}", Encoding.UTF8, "application/json")
                };
            }
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"choices\":[{\"message\":{\"content\":\"OpenAI routed reply\"}}]}", Encoding.UTF8, "application/json")
            };
        });

        var ops = CreateOperationsService(db, handler, dp);
        var verify = await ops.VerifyAndSaveAiProviderConfigAsync(new UpdateAdminAiProviderConfigDto
        {
            Provider = "Gemini",
            Model = "gemini-2.5-pro",
            ApiKey = "gem-key-pro-1234",
            DailyLimit = 1
        });
        Assert.True(verify.Saved);
        Assert.Contains("gemini-2.5-pro:generateContent", lastVerifyUri!.ToString(), StringComparison.Ordinal);

        // Configure advanced routing: AI_EXERCISE_GEN -> OpenAI profile, AI_TUTOR -> default Gemini
        await ops.UpdateAiProviderConfigAsync(new UpdateAdminAiProviderConfigDto
        {
            Provider = "Gemini",
            BaseUrl = "https://generativelanguage.googleapis.com/v1beta",
            Model = "gemini-2.5-pro",
            Providers = new List<UpdateAdminAiProviderProfileDto>
            {
                new()
                {
                    Id = "default",
                    Name = "Gemini Default",
                    Provider = "Gemini",
                    BaseUrl = "https://generativelanguage.googleapis.com/v1beta",
                    Model = "gemini-2.5-pro",
                    IsEnabled = true,
                    TimeoutSeconds = 30,
                    DailyLimit = 1
                },
                new()
                {
                    Id = "openai-ex",
                    Name = "OpenAI Exercise",
                    Provider = "OpenAI",
                    BaseUrl = "https://api.openai.com/v1",
                    Model = "gpt-4o-mini",
                    ApiKey = "sk-ex-5678",
                    IsEnabled = true,
                    TimeoutSeconds = 30,
                    DailyLimit = 1
                }
            },
            FeatureRouting = new Dictionary<string, string>
            {
                ["AI_EXERCISE_GEN"] = "openai-ex"
            }
        });

        var router = new ConfigurableAIProvider(
            new GeminiProvider(new HttpClient(handler), Options.Create(new GeminiOptions()), NullLogger<GeminiProvider>.Instance),
            new MockAIProvider(),
            Options.Create(new GeminiOptions()),
            new OpenAICompatibleProvider(new HttpClient(handler), NullLogger<OpenAICompatibleProvider>.Instance),
            db,
            new TestHostEnvironment(),
            dp);

        // 1. Default routing for AI_TUTOR -> Gemini
        var tutorRes = await router.GenerateContentAsync(new AIProviderRequest { Feature = "AI_TUTOR", UserPrompt = "Hi" });
        Assert.Equal("Gemini", tutorRes.Provider);
        Assert.Equal("gemini-2.5-pro", tutorRes.Model);

        // 2. Advanced routing for AI_EXERCISE_GEN -> OpenAI
        var exRes = await router.GenerateContentAsync(new AIProviderRequest { Feature = "AI_EXERCISE_GEN", UserPrompt = "Gen" });
        Assert.Equal("OpenAI", exRes.Provider);
        Assert.Equal("gpt-4o-mini", exRes.Model);

        // 3. DailyLimit = 1 enforcement once a successful AiUsageLog exists today
        db.AiUsageLogs.Add(new ZhongWenHub.Data.Entities.AI.AiUsageLog
        {
            UserId = Guid.NewGuid(),
            Feature = "AI_TUTOR",
            Provider = "Gemini",
            Model = "gemini-2.5-pro",
            Success = true,
            CreatedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();

        var limitEx = await Assert.ThrowsAsync<AITutorException>(() =>
            router.GenerateContentAsync(new AIProviderRequest { Feature = "AI_TUTOR", UserPrompt = "Blocked" }));
        Assert.Equal(429, limitEx.StatusCode);
    }
}
