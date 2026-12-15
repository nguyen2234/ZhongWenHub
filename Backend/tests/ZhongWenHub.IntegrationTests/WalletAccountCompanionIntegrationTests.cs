using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;
using ZhongWenHub.Business.AILearning.Services.Companion;
using ZhongWenHub.Business.Authentication.DTOs;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Wallet;

namespace ZhongWenHub.IntegrationTests;

public class WalletAccountCompanionIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly HttpClient _client;
    private readonly JsonSerializerOptions _json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    public WalletAccountCompanionIntegrationTests(CustomWebApplicationFactory factory)
    {
        _client = factory.CreateClient();
    }

    private async Task<string> LoginAsync(string email, string password)
    {
        var res = await _client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequestDto
        {
            UsernameOrEmail = email,
            Password = password
        });
        res.EnsureSuccessStatusCode();
        var dto = await res.Content.ReadFromJsonAsync<LoginResponseDto>(_json);
        return dto!.AccessToken;
    }

    [Fact]
    public async Task Companion_RequiresStudentAccess()
    {
        using var unauthenticated = await _client.GetAsync("/api/v1/ai-companion/recommendations");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthenticated.StatusCode);
        var teacherToken = await LoginAsync("teacher@zhongwenhub.edu.vn", "TeacherPassword123!");
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/ai-companion/recommendations");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", teacherToken);
        using var response = await _client.SendAsync(request);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task WalletAndAdminEndpoints_EnforceAuthAndRbac_AndDepositAndWebhookFailClosed()
    {
        var unauth = await _client.GetAsync("/api/v1/wallet/me");
        Assert.Equal(HttpStatusCode.Unauthorized, unauth.StatusCode);

        var studentToken = await LoginAsync("student@zhongwenhub.edu.vn", "StudentPassword123!");
        using var adminReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/admin/wallet/reconciliation");
        adminReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var adminRes = await _client.SendAsync(adminReq);
        Assert.Equal(HttpStatusCode.Forbidden, adminRes.StatusCode);

        // Deposit fails closed with 503 when no provider adapter is configured
        using var depReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/wallet/me/deposits")
        {
            Content = JsonContent.Create(new CreateDepositRequestDto(100_000m, $"idem-{Guid.NewGuid():N}"))
        };
        depReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var depRes = await _client.SendAsync(depReq);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, depRes.StatusCode);

        var webhookRes = await _client.PostAsJsonAsync("/api/v1/wallet/payments/webhook",
            new PaymentWebhookConfirmationDto("ZWH-DEP-TEST", "TX-1", 50_000m, "Test", "COMPLETED"));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, webhookRes.StatusCode);
    }

    [Fact]
    public async Task AdminWallet_AuditLogsAndReconciliation_WorkEndToEnd()
    {
        var adminToken = await LoginAsync("admin@gmail.com", "admin");

        using var reconReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/admin/wallet/reconciliation");
        reconReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var reconRes = await _client.SendAsync(reconReq);
        Assert.Equal(HttpStatusCode.OK, reconRes.StatusCode);
        var recon = await reconRes.Content.ReadFromJsonAsync<WalletReconciliationReportDto>(_json);
        Assert.NotNull(recon);
        Assert.Equal(0, recon!.MismatchedCount);

        using var auditReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/admin/wallet/audit-logs?page=1&pageSize=10");
        auditReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        var auditRes = await _client.SendAsync(auditReq);
        Assert.Equal(HttpStatusCode.OK, auditRes.StatusCode);
        var audits = await auditRes.Content.ReadFromJsonAsync<PagedResponse<AdminWalletAuditLogDto>>(_json);
        Assert.NotNull(audits);
    }

    [Fact]
    public async Task AvatarUpload_ValidatesMagicBytes_AndCompanionReturnsRecommendations()
    {
        var studentToken = await LoginAsync("student@zhongwenhub.edu.vn", "StudentPassword123!");

        // 1. Spoofed .png with invalid magic bytes -> 400
        using var badForm = new MultipartFormDataContent();
        var badBytes = new ByteArrayContent(System.Text.Encoding.UTF8.GetBytes("not-a-png"));
        badBytes.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        badForm.Add(badBytes, "file", "fake.png");
        using var badReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/me/avatar") { Content = badForm };
        badReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var badRes = await _client.SendAsync(badReq);
        Assert.Equal(HttpStatusCode.BadRequest, badRes.StatusCode);

        // 2. Header-only 12-byte PNG -> 400 (FR-04: real image decode required)
        using var headerOnlyForm = new MultipartFormDataContent();
        var pngHeader = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D };
        var headerOnlyBytes = new ByteArrayContent(pngHeader);
        headerOnlyBytes.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        headerOnlyForm.Add(headerOnlyBytes, "file", "header-only.png");
        using var headerOnlyReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/me/avatar") { Content = headerOnlyForm };
        headerOnlyReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var headerOnlyRes = await _client.SendAsync(headerOnlyReq);
        Assert.Equal(HttpStatusCode.BadRequest, headerOnlyRes.StatusCode);

        // 3. Valid 1x1 PNG -> 200
        using var goodForm = new MultipartFormDataContent();
        var validPng = Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=");
        var goodBytes = new ByteArrayContent(validPng);
        goodBytes.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        goodForm.Add(goodBytes, "file", "avatar.png");
        using var goodReq = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/me/avatar") { Content = goodForm };
        goodReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var goodRes = await _client.SendAsync(goodReq);
        Assert.Equal(HttpStatusCode.OK, goodRes.StatusCode);

        // 3. AI Learning Companion -> 200 with <= 3 recommendations
        using var compReq = new HttpRequestMessage(HttpMethod.Get, "/api/v1/ai-companion/recommendations");
        compReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var compRes = await _client.SendAsync(compReq);
        Assert.Equal(HttpStatusCode.OK, compRes.StatusCode);
        var comp = await compRes.Content.ReadFromJsonAsync<LearningCompanionResponseDto>(_json);
        Assert.NotNull(comp);
        Assert.InRange(comp!.Recommendations.Count, 1, 3);
    }
}
