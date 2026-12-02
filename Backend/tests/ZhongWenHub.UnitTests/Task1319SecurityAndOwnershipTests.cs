using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using ZhongWenHub.Business.Admin;
using ZhongWenHub.Business.Admin.DTOs;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class Task1319SecurityAndOwnershipTests
{
    private static ApplicationDbContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"Task1319_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    private sealed class StubCurrentUserService(Guid userId, params string[] roles) : ICurrentUserService
    {
        public Guid? UserId => userId;
        public string? Username => $"{userId}";
        public string? Email => $"{userId}@test.local";
        public IReadOnlyList<string> Roles => roles;
        public bool IsAuthenticated => true;
    }

    private sealed class TrackingHttpMessageHandler : HttpMessageHandler
    {
        public int CallCount { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            CallCount++;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK));
        }
    }

    [Theory]
    [InlineData("http://[::ffff:169.254.169.254]/latest/meta-data")]
    [InlineData("http://[fc00::1]/v1")]
    [InlineData("http://[fe80::1]/v1")]
    [InlineData("https://internal-ai.example.com/v1")]
    public async Task TestAiProviderConnectionAsync_BlocksSsrfTargets_BeforeMakingHttpRequests(string baseUrl)
    {
        await using var db = CreateInMemoryDb();
        var handler = new TrackingHttpMessageHandler();
        using var store = new Microsoft.AspNetCore.Identity.EntityFrameworkCore.UserStore<ApplicationUser, IdentityRole<Guid>, ApplicationDbContext, Guid>(db);
        using var userManager = new UserManager<ApplicationUser>(
            store, null!, new PasswordHasher<ApplicationUser>(), null!, null!, null!, null!, null!, NullLogger<UserManager<ApplicationUser>>.Instance);

        var service = new AdminOperationsService(
            db,
            userManager,
            NullLogger<AdminOperationsService>.Instance,
            httpMessageHandler: handler,
            dnsResolver: (_, _) => Task.FromResult(new[] { IPAddress.Parse("10.0.0.5") }));

        var result = await service.TestAiProviderConnectionAsync(new TestAiConnectionRequestDto
        {
            Provider = "OpenAI",
            BaseUrl = baseUrl,
            ApiKey = "sk-test-key"
        });

        Assert.False(result.Success);
        Assert.Equal("INVALID_URL", result.ErrorType);
        Assert.Equal(0, handler.CallCount);
    }

    [Fact]
    public async Task TestAiProviderConnectionAsync_BlocksDnsRebinding_AndNeverLeaksGeminiApiKey()
    {
        await using var db = CreateInMemoryDb();
        using var store = new Microsoft.AspNetCore.Identity.EntityFrameworkCore.UserStore<ApplicationUser, IdentityRole<Guid>, ApplicationDbContext, Guid>(db);
        using var userManager = new UserManager<ApplicationUser>(
            store, null!, new PasswordHasher<ApplicationUser>(), null!, null!, null!, null!, null!, NullLogger<UserManager<ApplicationUser>>.Instance);

        var lookupCount = 0;
        var secretKey = "AIzaTestSecretKeyShouldNeverLeak123";
        var service = new AdminOperationsService(
            db,
            userManager,
            NullLogger<AdminOperationsService>.Instance,
            httpMessageHandler: null,
            dnsResolver: (_, _) =>
            {
                lookupCount++;
                // 1st lookup (preflight) returns public IP; 2nd lookup (ConnectCallback) rebinds to 127.0.0.1
                return Task.FromResult(new[]
                {
                    lookupCount == 1 ? IPAddress.Parse("93.184.216.34") : IPAddress.Loopback
                });
            });

        var result = await service.TestAiProviderConnectionAsync(new TestAiConnectionRequestDto
        {
            Provider = "Gemini",
            BaseUrl = "https://rebinding.example.com/v1beta",
            ApiKey = secretKey,
            TimeoutSeconds = 5
        });

        Assert.False(result.Success);
        Assert.Equal("NETWORK_ERROR", result.ErrorType);
        Assert.DoesNotContain(secretKey, result.Message, StringComparison.Ordinal);
        Assert.True(lookupCount >= 2);
    }

    [Fact]
    public async Task TeacherAssignmentService_RejectsForeignLessonPlan_OnCreateUpdateAndPublish()
    {
        await using var db = CreateInMemoryDb();
        var teacherA = Guid.NewGuid();
        var teacherB = Guid.NewGuid();

        var planB = new TeacherLessonPlan
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherB,
            Title = "Teacher B Private Plan",
            HskLevelId = "level-hsk-1",
            Topic = "Greetings",
            SectionsJson = "[]",
            CurrentVersion = 1,
            IsDeleted = false
        };
        var planA = new TeacherLessonPlan
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherA,
            Title = "Teacher A Own Plan",
            HskLevelId = "level-hsk-1",
            Topic = "Numbers",
            SectionsJson = "[]",
            CurrentVersion = 1,
            IsDeleted = false
        };
        db.TeacherLessonPlans.AddRange(planA, planB);

        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherA,
            Name = "Class A",
            Code = "CLSA",
            Status = "ACTIVE",
            Capacity = 20
        };
        db.TeachingClasses.Add(cls);

        var foreignDraftAssignment = new TeachingAssignment
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherA,
            Title = "Sneaky Publish",
            HskLevelId = "level-hsk-1",
            TeacherLessonPlanId = planB.Id,
            Status = "DRAFT"
        };
        foreignDraftAssignment.Targets.Add(new AssignmentTarget
        {
            Id = Guid.NewGuid(),
            AssignmentId = foreignDraftAssignment.Id,
            ClassId = cls.Id
        });
        foreignDraftAssignment.Questions.Add(new AssignmentQuestion
        {
            Id = Guid.NewGuid(),
            AssignmentId = foreignDraftAssignment.Id,
            Prompt = "Q1",
            QuestionType = "SINGLE_CHOICE",
            CorrectAnswer = "A",
            OrderIndex = 1,
            Points = 10
        });
        db.TeachingAssignments.Add(foreignDraftAssignment);
        await db.SaveChangesAsync();

        var serviceA = new TeacherAssignmentService(
            db,
            new StubCurrentUserService(teacherA, RoleConstants.Teacher),
            NullLogger<TeacherAssignmentService>.Instance);

        // Create with foreign TeacherLessonPlanId must throw
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            serviceA.CreateAssignmentAsync(new CreateAssignmentDto
            {
                Title = "Attempt Create",
                HskLevelId = "level-hsk-1",
                TeacherLessonPlanId = planB.Id
            }));

        // Create with own TeacherLessonPlanId must succeed, and Update to foreign plan must throw
        var ownCreated = await serviceA.CreateAssignmentAsync(new CreateAssignmentDto
        {
            Title = "Own Plan Assignment",
            HskLevelId = "level-hsk-1",
            TeacherLessonPlanId = planA.Id
        });

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            serviceA.UpdateAssignmentAsync(ownCreated.Id, new UpdateAssignmentDto
            {
                Title = "Attempt Update",
                HskLevelId = "level-hsk-1",
                TeacherLessonPlanId = planB.Id
            }));

        // Publish with foreign TeacherLessonPlanId must throw and not create snapshot
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            serviceA.PublishAssignmentAsync(foreignDraftAssignment.Id));
        Assert.Empty(await db.TeacherLessonSnapshots.ToListAsync());
    }

    private sealed class DelegateHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> responder) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => Task.FromResult(responder(request));
    }

    [Fact]
    public async Task OpenAICompatibleProvider_BlocksSsrfTargets_BeforeMakingHttpRequests()
    {
        var hitCount = 0;
        var handler = new DelegateHttpMessageHandler(_ =>
        {
            hitCount++;
            return new HttpResponseMessage(HttpStatusCode.OK);
        });
        var provider = new OpenAICompatibleProvider(new HttpClient(handler), NullLogger<OpenAICompatibleProvider>.Instance);
        var req = new AIProviderRequest { UserPrompt = "hello" };

        await Assert.ThrowsAsync<AITutorException>(() =>
            provider.GenerateContentAsync(req, "http://127.0.0.1:11434/v1", "gpt-4o-mini", "sk-test"));
        await Assert.ThrowsAsync<AITutorException>(() =>
            provider.GenerateContentAsync(req, "http://localhost:8080/v1", "gpt-4o-mini", "sk-test"));
        Assert.Equal(0, hitCount);
    }

    [Fact]
    public async Task ConfigurableAIProvider_AppliesDynamicGeminiSettings_FromSystemSettings()
    {
        await using var db = CreateInMemoryDb();
        db.SystemSettings.Add(new SystemSetting
        {
            Key = ConfigurableAIProvider.AiConfigSettingKey,
            Value = System.Text.Json.JsonSerializer.Serialize(new
            {
                provider = "Gemini",
                baseUrl = "https://generativelanguage.googleapis.com/v1beta",
                model = "gemini-2.5-pro",
                apiKey = "dynamic-gemini-key"
            }),
            UpdatedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();

        string? capturedUri = null;
        string? capturedKey = null;
        var handler = new DelegateHttpMessageHandler(req =>
        {
            capturedUri = req.RequestUri?.ToString();
            capturedKey = req.Headers.TryGetValues("x-goog-api-key", out var vals) ? System.Linq.Enumerable.FirstOrDefault(vals) : null;
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"ok\"}]}}]}", System.Text.Encoding.UTF8, "application/json")
            };
        });

        var gemini = new GeminiProvider(
            new HttpClient(handler),
            Microsoft.Extensions.Options.Options.Create(new GeminiOptions { Provider = "Gemini", Model = "fallback-model", ApiKey = "fallback-key" }),
            NullLogger<GeminiProvider>.Instance);
        var router = new ConfigurableAIProvider(
            gemini,
            new MockAIProvider(),
            Microsoft.Extensions.Options.Options.Create(new GeminiOptions { Provider = "Gemini", Model = "fallback-model", ApiKey = "fallback-key" }),
            dbContext: db);

        var resp = await router.GenerateContentAsync(new AIProviderRequest { UserPrompt = "test" });
        Assert.Equal("ok", resp.RawText);
        Assert.Equal("gemini-2.5-pro", resp.Model);
        Assert.Contains("gemini-2.5-pro", capturedUri);
        Assert.Equal("dynamic-gemini-key", capturedKey);
    }

    [Fact]
    public async Task ConfigurableAIProvider_RoutesFeatureIdentifiers_CaseInsensitivelyAndViaAliases()
    {
        await using var db = CreateInMemoryDb();
        db.SystemSettings.Add(new SystemSetting
        {
            Key = ConfigurableAIProvider.AiConfigSettingKey,
            Value = System.Text.Json.JsonSerializer.Serialize(new
            {
                provider = "Mock",
                featureRouting = new Dictionary<string, string>
                {
                    ["teacher_grading_assist"] = "secondary-gemini",
                    ["AI_LEARNING_EXPLAIN"] = "secondary-gemini"
                },
                providers = new[]
                {
                    new
                    {
                        id = "secondary-gemini",
                        provider = "Gemini",
                        baseUrl = "https://generativelanguage.googleapis.com/v1beta",
                        model = "gemini-2.5-flash",
                        apiKey = "routed-key",
                        isEnabled = true
                    }
                }
            }),
            UpdatedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();

        var capturedModels = new List<string?>();
        var handler = new DelegateHttpMessageHandler(req =>
        {
            capturedModels.Add(req.RequestUri?.ToString());
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"routed\"}]}}]}", System.Text.Encoding.UTF8, "application/json")
            };
        });

        var gemini = new GeminiProvider(
            new HttpClient(handler),
            Microsoft.Extensions.Options.Options.Create(new GeminiOptions()),
            NullLogger<GeminiProvider>.Instance);
        var router = new ConfigurableAIProvider(
            gemini,
            new MockAIProvider(),
            Microsoft.Extensions.Options.Options.Create(new GeminiOptions()),
            dbContext: db);

        var r1 = await router.GenerateContentAsync(new AIProviderRequest { Feature = "TEACHER_GRADING_ASSIST", UserPrompt = "grade" });
        var r2 = await router.GenerateContentAsync(new AIProviderRequest { Feature = "support_assistant", UserPrompt = "assist" });
        Assert.Equal("routed", r1.RawText);
        Assert.Equal("routed", r2.RawText);
        Assert.Equal(2, capturedModels.Count);
        Assert.All(capturedModels, uri => Assert.Contains("gemini-2.5-flash", uri));
    }
}
