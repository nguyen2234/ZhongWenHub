using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ZhongWenHub.Business.Authentication.DTOs;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.QuestionBank.DTOs;
using ZhongWenHub.Data.Persistence;
using Xunit;

namespace ZhongWenHub.IntegrationTests;

public class QuestionBankBulkApprovalIsolationTests
{
    private readonly JsonSerializerOptions _jsonOptions = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    [Fact]
    public async Task BulkAdministrativeApproval_PreservesDraftAndHumanReviewState_AndBlocksPublishAndStudentAccess()
    {
        var anchor = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? Environment.GetEnvironmentVariable("TEST_SQLSERVER_CONNECTION_STRING")
            ?? throw new InvalidOperationException("An isolated migration verification anchor is required.");
        await using var isolated = await IsolatedIntegrationDatabase.CreateAsync(anchor);
        await using var factory = new CustomWebApplicationFactory(isolated.ConnectionString);
        await factory.InitializeAsync();
        using var client = factory.CreateClient();
        async Task<string> LoginAsync(string email, string password)
        {
            using var response = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequestDto
            {
                UsernameOrEmail = email, Password = password
            });
            response.EnsureSuccessStatusCode();
            return (await response.Content.ReadFromJsonAsync<LoginResponseDto>(_jsonOptions))!.AccessToken;
        }
        Task<string> GetStudentTokenAsync() => LoginAsync("student@zhongwenhub.edu.vn", "StudentPassword123!");
        Task<string> GetContentManagerTokenAsync() => LoginAsync("contentmanager@zhongwenhub.edu.vn", "ContentManager123!");
        Guid? tempQuestionId = null;
        try
        {
            var studentToken = await GetStudentTokenAsync();
            var staffToken = await GetContentManagerTokenAsync();

            // 1. RBAC: student cannot trigger bulk administrative approval
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
            var studentForbidden = await client.PostAsJsonAsync(
                "/api/v1/question-bank/administrative-approval/bulk",
                new BulkAdministrativeApprovalRequestDto { DryRun = true });
            Assert.Equal(HttpStatusCode.Forbidden, studentForbidden.StatusCode);

            // Snapshot this test's isolated database without assuming fixed counts.
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", staffToken);
            var stats = await client.GetFromJsonAsync<QuestionBankStatsDto>("/api/v1/question-bank/stats", _jsonOptions);
            Assert.NotNull(stats);
            // Existing approval counts belong to the shared restored fixture. The test
            // verifies its own draft below and must also work against an empty fixture.
            var initialPublishedCount = stats.Published;

            // Verify the filtered query reflects the current isolated fixture.
            var adminDraftPage = await client.GetFromJsonAsync<PagedResponse<QuestionBankItemDto>>(
                "/api/v1/question-bank?administrativeApprovalStatus=APPROVED&status=DRAFT&page=1&pageSize=10",
                _jsonOptions);
            Assert.NotNull(adminDraftPage);
            Assert.Equal(stats.AdminApprovedDraftCount, adminDraftPage!.TotalItems);
            Assert.All(adminDraftPage.Items, item =>
            {
                Assert.Equal("DRAFT", item.Status);
                Assert.Equal("APPROVED", item.AdministrativeApprovalStatus);
                Assert.Equal("PENDING_HUMAN_REVIEW", item.HumanAcademicReviewStatus);
                Assert.NotEqual("APPROVED", item.ReviewStatus);
            });

            // 4. Create a temporary HSK 1 DRAFT question to exercise dry-run and apply via API
            var createRes = await client.PostAsJsonAsync("/api/v1/question-bank", new CreateQuestionBankItemDto
            {
                Type = "multiple-choice",
                Skill = "vocabulary",
                HskLevel = 1,
                Difficulty = "EASY",
                Title = "AdminApprovalTemp Question",
                Instruction = "Chọn đáp án đúng.",
                PromptHanzi = "测试行政审批",
                PromptPinyin = "cèshì xíngzhèng shěnpī",
                Options = ["Kiểm thử hành chính", "Bàn học", "Quyển vở", "Ngôi nhà"],
                CorrectOptionIndex = 0,
                CorrectAnswer = "Kiểm thử hành chính",
                Explanation = "Cụm từ '测试行政审批' dùng để kiểm thử luồng phê duyệt quản trị mà không tự xuất bản.",
                Status = "DRAFT",
                SourceId = "admin-approval-integration-test",
                SourceLicense = "INTERNAL_AUTHORED"
            });
            Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);
            var created = (await createRes.Content.ReadFromJsonAsync<QuestionBankItemDto>(_jsonOptions))!;
            tempQuestionId = created.Id;
            Assert.Equal("NONE", created.AdministrativeApprovalStatus);
            Assert.Equal("NOT_REVIEWED", created.HumanAcademicReviewStatus);

            // Dry run previews 1 newly eligible draft without persisting
            var dryRunRes = await client.PostAsJsonAsync(
                "/api/v1/question-bank/administrative-approval/bulk",
                new BulkAdministrativeApprovalRequestDto { DryRun = true });
            Assert.Equal(HttpStatusCode.OK, dryRunRes.StatusCode);
            var dryRun = (await dryRunRes.Content.ReadFromJsonAsync<BulkAdministrativeApprovalResultDto>(_jsonOptions))!;
            Assert.True(dryRun.DryRun);
            Assert.True(dryRun.NewlyAdminApprovedDraftCount >= 1);
            Assert.Equal(0, dryRun.NewHumanAcademicSignOffCount);

            // Live apply approves administratively without auto-publishing or forging human academic review
            var applyRes = await client.PostAsJsonAsync(
                "/api/v1/question-bank/administrative-approval/bulk",
                new BulkAdministrativeApprovalRequestDto { DryRun = false });
            Assert.Equal(HttpStatusCode.OK, applyRes.StatusCode);
            var apply = (await applyRes.Content.ReadFromJsonAsync<BulkAdministrativeApprovalResultDto>(_jsonOptions))!;
            Assert.False(apply.DryRun);
            Assert.Equal(dryRun.NewlyAdminApprovedDraftCount, apply.NewlyAdminApprovedDraftCount);
            Assert.Equal(0, apply.NewHumanAcademicSignOffCount);
            Assert.Equal(initialPublishedCount, apply.PublishedCount);

            var fetchedAfter = await client.GetFromJsonAsync<QuestionBankItemDto>(
                $"/api/v1/question-bank/{tempQuestionId}",
                _jsonOptions);
            Assert.NotNull(fetchedAfter);
            Assert.Equal("DRAFT", fetchedAfter!.Status);
            Assert.Equal(created.ReviewStatus, fetchedAfter.ReviewStatus);
            Assert.Equal("DRAFT", fetchedAfter.ReviewStatus);
            Assert.Equal("APPROVED", fetchedAfter.AdministrativeApprovalStatus);
            Assert.Equal("PENDING_HUMAN_REVIEW", fetchedAfter.HumanAcademicReviewStatus);

            // 5. Publish gate MUST still block publishing even though AdministrativeApprovalStatus == APPROVED
            var publishBlocked = await client.PostAsync($"/api/v1/question-bank/{tempQuestionId}/publish", null);
            Assert.Equal(HttpStatusCode.BadRequest, publishBlocked.StatusCode);

            // Student recommendations include only PUBLISHED questions.
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
            var recs = await client.GetFromJsonAsync<AdaptiveRecommendationsResponseDto>(
                "/api/v1/question-bank/recommendations",
                _jsonOptions);
            Assert.NotNull(recs);
            Assert.Equal(initialPublishedCount, recs!.TotalPublishedQuestions);
        }
        finally
        {
            client.DefaultRequestHeaders.Authorization = null;
            if (tempQuestionId.HasValue)
            {
                using var scope = factory.Services.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                await db.Exercises
                    .Where(e => e.Id == tempQuestionId.Value)
                    .ExecuteDeleteAsync();
            }
        }
    }
}
