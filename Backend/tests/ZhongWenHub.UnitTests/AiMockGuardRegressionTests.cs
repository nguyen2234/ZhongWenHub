using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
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
using Xunit;

namespace ZhongWenHub.UnitTests;

public class AiMockGuardRegressionTests
{
    private sealed class TestHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "ZhongWenHub.Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class StubHttpMessageHandler(HttpStatusCode statusCode, string body) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => Task.FromResult(new HttpResponseMessage(statusCode)
            {
                Content = new StringContent(body, Encoding.UTF8, "application/json")
            });
    }

    private static ApplicationDbContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"AiMockGuard_{Guid.NewGuid():N}")
            .Options;
        return new ApplicationDbContext(options);
    }

    private static ConfigurableAIProvider CreateRuntimeProvider(
        string environmentName,
        string configuredProvider,
        ApplicationDbContext? db = null,
        HttpMessageHandler? handler = null)
    {
        var options = Options.Create(new GeminiOptions
        {
            Provider = configuredProvider,
            Model = "gemini-2.5-flash",
            BaseUrl = "https://generativelanguage.googleapis.com",
            ApiKey = "test-key"
        });

        var effectiveHandler = handler ?? new StubHttpMessageHandler(HttpStatusCode.ServiceUnavailable, "{\"error\":\"unavailable\"}");
        var gemini = new GeminiProvider(new HttpClient(effectiveHandler), options, NullLogger<GeminiProvider>.Instance);
        var openAi = new OpenAICompatibleProvider(new HttpClient(effectiveHandler), NullLogger<OpenAICompatibleProvider>.Instance);
        var mock = new MockAIProvider();

        return new ConfigurableAIProvider(
            gemini,
            mock,
            options,
            openAi,
            db,
            new TestHostEnvironment(environmentName));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    public async Task Runtime_AllowedEnvironments_AllowMockProvider(string envName)
    {
        var provider = CreateRuntimeProvider(envName, "Mock");
        var res = await provider.GenerateContentAsync(new AIProviderRequest());
        Assert.NotNull(res);
    }

    [Theory]
    [InlineData("Production")]
    [InlineData("Staging")]
    public async Task Runtime_DisallowedEnvironments_RejectMockProvider(string envName)
    {
        var provider = CreateRuntimeProvider(envName, "Mock");
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            provider.GenerateContentAsync(new AIProviderRequest()));
    }

    [Fact]
    public async Task Runtime_ProductionWithPersistedMockInDb_RejectsMockProvider()
    {
        await using var db = CreateInMemoryDb();
        db.SystemSettings.Add(new SystemSetting
        {
            Key = ConfigurableAIProvider.AiConfigSettingKey,
            Value = JsonSerializer.Serialize(new { provider = "Mock", model = "mock-1" })
        });
        await db.SaveChangesAsync();

        var provider = CreateRuntimeProvider("Production", "Gemini", db);
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            provider.GenerateContentAsync(new AIProviderRequest()));
    }

    [Fact]
    public async Task Runtime_RealProviderUnavailable_DoesNotFallbackToMock()
    {
        var provider = CreateRuntimeProvider("Development", "Gemini");
        await Assert.ThrowsAsync<AITutorException>(() =>
            provider.GenerateContentAsync(new AIProviderRequest()));
    }

    [Fact]
    public async Task AdminApi_CreateMockInProduction_IsRejected_AndDoesNotPersist()
    {
        await using var db = CreateInMemoryDb();
        var svc = new AdminOperationsService(
            db,
            null!,
            NullLogger<AdminOperationsService>.Instance,
            hostEnvironment: new TestHostEnvironment("Production"));

        await Assert.ThrowsAsync<ArgumentException>(() =>
            svc.UpdateAiProviderConfigAsync(new UpdateAdminAiProviderConfigDto
            {
                Provider = "Mock",
                Model = "mock-1",
                BaseUrl = "https://example.com"
            }));

        Assert.Null(await db.SystemSettings.FirstOrDefaultAsync(s => s.Key == ConfigurableAIProvider.AiConfigSettingKey));
    }

    [Fact]
    public async Task AdminApi_UpdateToMockInStaging_IsRejected_AndPreservesExistingConfig()
    {
        await using var db = CreateInMemoryDb();
        db.SystemSettings.Add(new SystemSetting
        {
            Key = ConfigurableAIProvider.AiConfigSettingKey,
            Value = JsonSerializer.Serialize(new { provider = "Gemini", model = "gemini-2.5-flash" })
        });
        await db.SaveChangesAsync();

        var svc = new AdminOperationsService(
            db,
            null!,
            NullLogger<AdminOperationsService>.Instance,
            hostEnvironment: new TestHostEnvironment("Staging"));

        await Assert.ThrowsAsync<ArgumentException>(() =>
            svc.UpdateAiProviderConfigAsync(new UpdateAdminAiProviderConfigDto
            {
                Provider = "Mock",
                Model = "mock-1",
                BaseUrl = "https://example.com"
            }));

        var persisted = await db.SystemSettings.AsNoTracking()
            .FirstAsync(s => s.Key == ConfigurableAIProvider.AiConfigSettingKey);
        Assert.Contains("Gemini", persisted.Value);
        Assert.DoesNotContain("Mock", persisted.Value);
    }

    [Fact]
    public async Task AdminApi_TestingEnvironment_AllowsMockByPolicy()
    {
        await using var db = CreateInMemoryDb();
        var svc = new AdminOperationsService(
            db,
            null!,
            NullLogger<AdminOperationsService>.Instance,
            hostEnvironment: new TestHostEnvironment("Testing"));

        var result = await svc.UpdateAiProviderConfigAsync(new UpdateAdminAiProviderConfigDto
        {
            Provider = "Mock",
            Model = "mock-1",
            BaseUrl = "https://example.com"
        });

        Assert.Equal("Mock", result.Provider);
    }
}
