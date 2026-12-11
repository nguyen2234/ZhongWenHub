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
}
