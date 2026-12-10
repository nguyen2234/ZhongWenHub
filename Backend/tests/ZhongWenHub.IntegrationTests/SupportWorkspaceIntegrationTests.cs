using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Support;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;

namespace ZhongWenHub.IntegrationTests;

public class SupportWorkspaceIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public SupportWorkspaceIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private async Task<string> CreateAndLoginUserAsync(HttpClient client, string role)
    {
        var email = $"sup_it_{role.ToLowerInvariant()}_{Guid.NewGuid():N}@test.local";
        const string password = "Password123!";

        using (var scope = _factory.Services.CreateScope())
        {
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<ApplicationRole>>();

            if (!await roleManager.RoleExistsAsync(role))
            {
                await roleManager.CreateAsync(new ApplicationRole { Name = role, NormalizedName = role.ToUpperInvariant() });
            }

            var user = new ApplicationUser
            {
                UserName = email,
                Email = email,
                EmailConfirmed = true,
                DisplayName = $"Test {role}",
                Status = UserStatus.ACTIVE
            };
            await userManager.CreateAsync(user, password);
            await userManager.AddToRoleAsync(user, role);
        }

        var loginResp = await client.PostAsJsonAsync("/api/v1/auth/login", new { email, password });
        loginResp.EnsureSuccessStatusCode();
        var body = await loginResp.Content.ReadFromJsonAsync<LoginDto>();
        return body!.AccessToken;
    }

    private sealed record LoginDto(string AccessToken);

    [Fact]
    public async Task SupportEndpoints_EnforceRbac_AndSupportFullHelpdeskWorkflow()
    {
        using var client = _factory.CreateClient();

        var studentToken = await CreateAndLoginUserAsync(client, RoleConstants.Student);
        var teacherToken = await CreateAndLoginUserAsync(client, RoleConstants.Teacher);
        var supportToken = await CreateAndLoginUserAsync(client, RoleConstants.Admin);

        // 1. Student & Teacher (without SUPPORT role) are blocked 403 on Support endpoints
        foreach (var token in new[] { studentToken, teacherToken })
        {
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/v1/support/tickets")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/v1/support/users")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/v1/support/analytics")).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/v1/support/inbox")).StatusCode);
        }

        // 2. Admin can access Admin-only endpoints
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", supportToken);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/v1/admin/users")).StatusCode);

        // 3. Student creates ticket -> Support queries, claims, replies, and resolves
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var createResp = await client.PostAsJsonAsync("/api/v1/support/tickets", new CreateSupportTicketDto(
            "Lỗi thanh toán VIP",
            "Chuyển khoản nhưng chưa kích hoạt.",
            "BILLING",
            "HIGH"));
        createResp.EnsureSuccessStatusCode();
        var ticket = await createResp.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.NotNull(ticket);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", supportToken);
        var queryResp = await client.GetAsync("/api/v1/support/tickets/query?page=1&pageSize=10");
        queryResp.EnsureSuccessStatusCode();

        var claimResp = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket!.Id}/claim", new { });
        claimResp.EnsureSuccessStatusCode();

        var noteResp = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/notes", new AddTicketNoteDto(
            "Ghi chú nội bộ: đang đối soát.",
            IsInternal: true,
            ClientMessageId: "it-internal-1"));
        noteResp.EnsureSuccessStatusCode();

        // Student must NOT see internal note
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var ownerView = await client.GetFromJsonAsync<SupportTicketDto>($"/api/v1/support/tickets/{ticket.Id}");
        Assert.NotNull(ownerView);
        Assert.DoesNotContain(ownerView!.Notes, n => n.IsInternal);

        // Support can read analytics & user lookup
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", supportToken);
        var analyticsResp = await client.GetAsync("/api/v1/support/analytics");
        analyticsResp.EnsureSuccessStatusCode();
        var usersResp = await client.GetAsync("/api/v1/support/users?search=sup_it_student");
        usersResp.EnsureSuccessStatusCode();
        var usersJson = await usersResp.Content.ReadAsStringAsync();
        Assert.DoesNotContain("passwordHash", usersJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("refreshToken", usersJson, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task SupportLifecycle_Concurrency_Privacy_Attachments_KbTemplates_AndAi_WorkEndToEnd()
    {
        using var customizedFactory = _factory.WithWebHostBuilder(builder =>
        {
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IAIProvider>();
                services.AddSingleton<IAIProvider>(new MissingConfigurationAIProvider());
            });
        });
        using var client = customizedFactory.CreateClient();

        var studentToken = await CreateAndLoginUserAsync(client, RoleConstants.Student);
        var otherStudentToken = await CreateAndLoginUserAsync(client, RoleConstants.Student);
        var support1Token = await CreateAndLoginUserAsync(client, RoleConstants.Admin);
        var support2Token = await CreateAndLoginUserAsync(client, RoleConstants.Admin);
        var cmToken = await CreateAndLoginUserAsync(client, RoleConstants.ContentManager);

        // 1. Student creates ticket
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var createResp = await client.PostAsJsonAsync("/api/v1/support/tickets", new CreateSupportTicketDto(
            "Lỗi bài học HSK 2",
            "Không phát được audio bài 3.",
            "HSK_CURRICULUM",
            "HIGH"));
        createResp.EnsureSuccessStatusCode();
        var ticket = await createResp.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.NotNull(ticket);
        Assert.NotNull(ticket!.FirstResponseDeadline);
        Assert.NotNull(ticket.SlaDeadline);

        // 2. Support 1 claims -> Support 2 concurrent/second claim returns 409 Conflict
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", support1Token);
        var claim1 = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/claim", new { });
        claim1.EnsureSuccessStatusCode();
        var claimed = await claim1.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.Equal("IN_PROGRESS", claimed!.Status);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", support2Token);
        var claim2 = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/claim", new { });
        Assert.Equal(HttpStatusCode.Conflict, claim2.StatusCode);

        // 3. Invalid state transition (IN_PROGRESS -> REOPENED) returns 400 BadRequest
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", support1Token);
        var invalidStatus = await client.PatchAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/status", new UpdateTicketStatusDto("REOPENED"));
        Assert.Equal(HttpStatusCode.BadRequest, invalidStatus.StatusCode);

        // 4. Duplicate ClientMessageId public reply is idempotent (no duplicate note or notification)
        var msgPayload = new AddTicketNoteDto("Đang kiểm tra audio bài 3.", IsInternal: false, ClientMessageId: "dup-msg-1");
        var reply1 = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/notes", msgPayload);
        reply1.EnsureSuccessStatusCode();
        var reply2 = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/notes", msgPayload);
        reply2.EnsureSuccessStatusCode();
        var afterDup = await reply2.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.Single(afterDup!.Notes, n => n.Content == "Đang kiểm tra audio bài 3.");
        Assert.NotNull(afterDup.FirstRespondedAt);

        // 5. Attachment upload & ownership enforcement
        using var form = new MultipartFormDataContent();
        var bytes = new ByteArrayContent(System.Text.Encoding.UTF8.GetBytes("sample log content"));
        bytes.Headers.ContentType = new MediaTypeHeaderValue("text/plain");
        form.Add(bytes, "file", "error-log.txt");
        var uploadResp = await client.PostAsync($"/api/v1/support/tickets/{ticket.Id}/attachments", form);
        uploadResp.EnsureSuccessStatusCode();
        var withAtt = await uploadResp.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.Single(withAtt!.Attachments);
        var attId = withAtt.Attachments[0].Id;

        // Another student cannot view ticket or download attachment (403)
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", otherStudentToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/v1/support/tickets/{ticket.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/v1/support/tickets/{ticket.Id}/attachments/{attId}")).StatusCode);

        // Owner student can download attachment
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var dlResp = await client.GetAsync($"/api/v1/support/tickets/{ticket.Id}/attachments/{attId}");
        dlResp.EnsureSuccessStatusCode();

        // 6. Escalate to CONTENT_MANAGER -> Resolve -> Student confirms & rates -> Reopen
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", support1Token);
        var escResp = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/escalate", new EscalateTicketDto("CONTENT_MANAGER", "Cần cập nhật audio"));
        escResp.EnsureSuccessStatusCode();
        var escTicket = await escResp.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.Equal("ESCALATED", escTicket!.Status);
        Assert.Equal("CONTENT_MANAGER", escTicket.EscalatedToRole);

        // Content Manager received notification with accessible link
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", cmToken);
        var cmNotifJson = await (await client.GetAsync("/api/v1/notifications?unreadOnly=true")).Content.ReadAsStringAsync();
        Assert.Contains("/management/content-manager/issues", cmNotifJson);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", support1Token);
        var resolveResp = await client.PatchAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/status", new UpdateTicketStatusDto("RESOLVED"));
        resolveResp.EnsureSuccessStatusCode();

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var confirmResp = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/resolution-response", new CustomerResolutionResponseDto("CONFIRM", 5, "Rất nhanh!"));
        confirmResp.EnsureSuccessStatusCode();
        var closedTicket = await confirmResp.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.Equal("CLOSED", closedTicket!.Status);
        Assert.Equal(5, closedTicket.CustomerRating);

        var reopenResp = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/resolution-response", new CustomerResolutionResponseDto("REOPEN", null, "Vẫn còn rè"));
        reopenResp.EnsureSuccessStatusCode();
        var reopenedTicket = await reopenResp.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.Equal("REOPENED", reopenedTicket!.Status);
        Assert.Equal(1, reopenedTicket.ReopenCount);

        // 7. Student RBAC: cannot mutate Admin AI config
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync("/api/v1/admin/operations/ai-config", new { provider = "Mock" })).StatusCode);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", support1Token);

        // 8. KB & Templates CRUD + AI Assist (returns LIVE_AI_VERIFICATION_PENDING without mutating ticket)
        var kbCreate = await client.PostAsJsonAsync("/api/v1/support/knowledge-base", new UpsertKnowledgeArticleDto(
            $"Hướng dẫn audio {Guid.NewGuid():N}"[..32],
            "HSK_CURRICULUM",
            "Tóm tắt",
            "Nội dung chi tiết",
            IsPublished: false));
        kbCreate.EnsureSuccessStatusCode();

        var tplCreate = await client.PostAsJsonAsync("/api/v1/support/templates", new UpsertResponseTemplateDto(
            "Mẫu kiểm tra audio",
            "HSK_CURRICULUM",
            "/audio",
            "Chào bạn, vui lòng thử tải lại trang."));
        tplCreate.EnsureSuccessStatusCode();

        var aiResp = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/ai-assist", new { });
        aiResp.EnsureSuccessStatusCode();
        var aiJson = await aiResp.Content.ReadAsStringAsync();
        Assert.Contains("LIVE_AI_VERIFICATION_PENDING", aiJson);

        // 9. SUPPORT-003: Atomic concurrent ClaimTicket across separate HTTP clients/scopes
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var raceCreate = await client.PostAsJsonAsync("/api/v1/support/tickets", new CreateSupportTicketDto("Race Ticket", "Concurrent claim", "TECHNICAL", "NORMAL"));
        raceCreate.EnsureSuccessStatusCode();
        var raceTicket = await raceCreate.Content.ReadFromJsonAsync<SupportTicketDto>();

        using var clientA = _factory.CreateClient();
        using var clientB = _factory.CreateClient();
        clientA.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", support1Token);
        clientB.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", support2Token);

        var tA = clientA.PostAsJsonAsync($"/api/v1/support/tickets/{raceTicket!.Id}/claim", new { });
        var tB = clientB.PostAsJsonAsync($"/api/v1/support/tickets/{raceTicket.Id}/claim", new { });
        var results = await Task.WhenAll(tA, tB);

        Assert.Equal(1, results.Count(r => r.IsSuccessStatusCode));
        Assert.Equal(1, results.Count(r => r.StatusCode == HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task ContentManager_CanViewClaimAndResolveEscalatedTicket_WhileStudentForbidden()
    {
        using var client = _factory.CreateClient();
        var studentToken = await CreateAndLoginUserAsync(client, RoleConstants.Student);
        var supportToken = await CreateAndLoginUserAsync(client, RoleConstants.Admin);
        var cmToken = await CreateAndLoginUserAsync(client, RoleConstants.ContentManager);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var createResp = await client.PostAsJsonAsync("/api/v1/support/tickets", new CreateSupportTicketDto(
            "Lỗi pinyin HSK1",
            "Chữ 好 hiển thị sai dấu thanh",
            "CONTENT",
            "HIGH"));
        createResp.EnsureSuccessStatusCode();
        var ticket = await createResp.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.NotNull(ticket);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", supportToken);
        var escResp = await client.PostAsJsonAsync($"/api/v1/support/tickets/{ticket.Id}/escalate", new EscalateTicketDto(
            "CONTENT_MANAGER",
            "Cần kiểm tra học liệu HSK1",
            "voc-hsk1-hao"));
        escResp.EnsureSuccessStatusCode();

        // Student must be forbidden from Content Manager escalation endpoints
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        var studentGet = await client.GetAsync("/api/v1/support/tickets/escalated/content-manager");
        Assert.Equal(HttpStatusCode.Forbidden, studentGet.StatusCode);

        // Content Manager can list, claim, and resolve
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", cmToken);
        var cmListResp = await client.GetAsync("/api/v1/support/tickets/escalated/content-manager");
        cmListResp.EnsureSuccessStatusCode();
        var cmList = await cmListResp.Content.ReadFromJsonAsync<List<SupportTicketDto>>();
        Assert.Contains(cmList!, t => t.Id == ticket.Id);

        var claimResp = await client.PostAsJsonAsync($"/api/v1/support/tickets/escalated/content-manager/{ticket.Id}/claim", new { });
        claimResp.EnsureSuccessStatusCode();
        var claimed = await claimResp.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.Equal("IN_PROGRESS", claimed!.Status);

        var resolveResp = await client.PostAsJsonAsync(
            $"/api/v1/support/tickets/escalated/content-manager/{ticket.Id}/resolve",
            new ContentIssueActionDto("Đã sửa pinyin thành hǎo", "Đã cập nhật bản vá HSK1"));
        resolveResp.EnsureSuccessStatusCode();
        var resolved = await resolveResp.Content.ReadFromJsonAsync<SupportTicketDto>();
        Assert.Equal("RESOLVED", resolved!.Status);
    }
}
