using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Persistence;
using ZhongWenHub.Business.Wallet;
using System.Text.Json;
using Xunit;

[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace ZhongWenHub.IntegrationTests;

public class CustomWebApplicationFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private const string DefaultTestConnectionString =
        "Server=.\\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;";

    public string TestConnectionString { get; } =
        Environment.GetEnvironmentVariable("TEST_SQLSERVER_CONNECTION_STRING")
        ?? DefaultTestConnectionString;

    private bool IsDisposableCleanDb =>
        DatabaseSafetyGuard.IsDisposableTestDatabase(DatabaseSafetyGuard.ExtractDatabaseName(TestConnectionString));

    private static readonly SemaphoreSlim SeedLock = new(1, 1);
    private static readonly HashSet<string> SeededConnections = new(StringComparer.OrdinalIgnoreCase);

    private bool ShouldDeleteCleanDbOnDispose =>
        string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("TEST_SQLSERVER_CONNECTION_STRING"))
        && IsDisposableCleanDb;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        DatabaseSafetyGuard.ValidateRuntimeConnection(TestConnectionString, "Testing");
        builder.UseEnvironment("Testing");

        builder.ConfigureAppConfiguration((context, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = TestConnectionString,
                ["JwtSettings:Secret"] = "ZhongWenHub_IntegrationTest_Super_Secret_Key_32_Bytes_Long_2026!",
                ["RateLimiting:LoginPermitLimit"] = "1000",
                ["Gemini:RateLimitPermitPerMinute"] = "1000",
                ["Gemini:DailyTokenBudgetPerUser"] = "500000"
            });
        });

        builder.ConfigureServices(services =>
        {
            // Keep payment service registration explicit in the real-API test host.
            services.AddScoped<IVietQrPaymentService, VietQrPaymentService>();

            var dbContextDescriptor = services.SingleOrDefault(
                d => d.ServiceType == typeof(DbContextOptions<ApplicationDbContext>));
            if (dbContextDescriptor != null)
            {
                services.Remove(dbContextDescriptor);
            }

            services.AddDbContext<ApplicationDbContext>(options =>
            {
                options.UseSqlServer(TestConnectionString);
            });
        });
    }

    public async Task InitializeAsync()
    {
        DatabaseSafetyGuard.ValidateRuntimeConnection(TestConnectionString, "Testing");

        if (!IsDisposableCleanDb)
        {
            return;
        }

        await SeedLock.WaitAsync();
        try
        {
            if (SeededConnections.Contains(TestConnectionString))
            {
                return;
            }

            using var scope = Services.CreateScope();
            var sp = scope.ServiceProvider;
            var dbContext = sp.GetRequiredService<ApplicationDbContext>();
            var userManager = sp.GetRequiredService<UserManager<ApplicationUser>>();
            var roleManager = sp.GetRequiredService<RoleManager<ApplicationRole>>();

            // Build disposable integration databases through the same migration chain as
            // deployed environments. EnsureCreated skips migration history and can hide
            // schema drift, so it is not suitable for the reproducible H01 bootstrap.
            await dbContext.Database.MigrateAsync();
            await DbInitializer.SeedAsync(dbContext, userManager, roleManager, Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance, applyMigrations: false);
            foreach (var roleName in RoleConstants.AllRoles)
            {
                if (!await roleManager.RoleExistsAsync(roleName))
                {
                    var roleResult = await roleManager.CreateAsync(new ApplicationRole(roleName, roleName));
                    if (!roleResult.Succeeded)
                    {
                        throw new InvalidOperationException($"Failed to create integration role '{roleName}': {string.Join(", ", roleResult.Errors.Select(e => e.Description))}");
                    }
                }
            }

            await EnsureFixtureUserAsync(userManager, "admin@gmail.com", "admin@gmail.com", "admin", "Integration Admin", RoleConstants.Admin);
            await EnsureFixtureUserAsync(userManager, "admin@zhongwenhub.edu.vn", "admin_demo", "AdminPassword123!", "Integration Admin Alias", RoleConstants.Admin);
            var aiTutorUser = await EnsureFixtureUserAsync(userManager, "student@zhongwenhub.edu.vn", "student_test", "StudentPassword123!", "Integration Student", RoleConstants.Student);
            var aiTutorSubscription = await dbContext.UserSubscriptions.FirstOrDefaultAsync(subscription => subscription.UserId == aiTutorUser.Id);
            if (aiTutorSubscription == null)
            {
                dbContext.UserSubscriptions.Add(new UserSubscription
                {
                    Id = Guid.NewGuid(),
                    UserId = aiTutorUser.Id,
                    Plan = "Premium",
                    Status = "ACTIVE",
                    StartDate = DateTime.UtcNow,
                    CreatedAt = DateTime.UtcNow
                });
                await dbContext.SaveChangesAsync();
            }
            await EnsureLegacyAdminUserFixturesAsync(userManager);
            await EnsureHsk1VocabularyFixtureAsync(dbContext);
            await EnsureFixtureUserAsync(userManager, "content@gmail.com", "content@gmail.com", "Content123!", "Integration Content Manager", RoleConstants.ContentManager);
            await EnsureFixtureUserAsync(userManager, "contentmanager@zhongwenhub.edu.vn", "contentmanager_test", "ContentManager123!", "Integration Content Manager 2", RoleConstants.ContentManager);
            await EnsureFixtureUserAsync(userManager, "teacher@zhongwenhub.edu.vn", "teacher_test", "TeacherPassword123!", "Integration Teacher", RoleConstants.Teacher);
            await EnsureFixtureUserAsync(userManager, "support@zhongwenhub.edu.vn", "support_test", "SupportPassword123!", "Integration Support", role: null);

            SeededConnections.Add(TestConnectionString);
        }
        catch
        {
            await CleanupDisposableDatabaseAsync();
            throw;
        }
        finally
        {
            SeedLock.Release();
        }
    }

    private static async Task EnsureLegacyAdminUserFixturesAsync(UserManager<ApplicationUser> userManager)
    {
        await EnsureFixtureUserAsync(userManager, "student@example.com", "student_example", "ExamplePassword123!", "Legacy Integration Student", RoleConstants.Student);
    }

    private static async Task EnsureHsk1VocabularyFixtureAsync(ApplicationDbContext dbContext)
    {
        if (await dbContext.Vocabularies.CountAsync(vocabulary => vocabulary.HskLevel == 1) >= 150)
        {
            return;
        }

        var root = new DirectoryInfo(AppContext.BaseDirectory);
        string? path = null;
        while (root != null)
        {
            var candidate = Path.Combine(root.FullName, "data", "hsk20", "staging", "hsk20_vocab_hsk1.json");
            if (File.Exists(candidate)) { path = candidate; break; }
            root = root.Parent;
        }
        if (!File.Exists(path))
        {
            throw new FileNotFoundException("HSK1 integration fixture dataset is missing.", path);
        }

        using var document = JsonDocument.Parse(await File.ReadAllTextAsync(path));
        foreach (var item in document.RootElement.GetProperty("words").EnumerateArray())
        {
            var sourceEntryId = item.TryGetProperty("hanzi", out var hanzi) ? $"HSK20-HSK1-{hanzi.GetString()}" : null;
            if (sourceEntryId == null || await dbContext.Vocabularies.AnyAsync(vocabulary =>
                vocabulary.SourceEntryId == sourceEntryId ||
                (vocabulary.HskLevel == 1 && vocabulary.Hanzi == hanzi.GetString())))
            {
                continue;
            }

            var exampleHanzi = item.TryGetProperty("exampleHanzi", out var exampleZh) ? exampleZh.GetString() : null;
            var examplePinyin = item.TryGetProperty("examplePinyin", out var examplePy) ? examplePy.GetString() : null;
            var exampleMeaning = item.TryGetProperty("exampleMeaningVi", out var exampleVi) ? exampleVi.GetString() : null;
            dbContext.Vocabularies.Add(new VocabularyEntity
            {
                Id = Guid.NewGuid(), HskLevel = 1, Hanzi = hanzi.GetString() ?? string.Empty,
                Traditional = item.TryGetProperty("traditional", out var traditional) ? traditional.GetString() : null,
                Pinyin = item.GetProperty("pinyin").GetString() ?? string.Empty,
                MeaningVi = item.GetProperty("meaningVi").GetString() ?? string.Empty,
                MeaningEn = item.TryGetProperty("meaningEn", out var meaningEn) ? meaningEn.GetString() : null,
                PartOfSpeech = item.TryGetProperty("partOfSpeech", out var pos) ? pos.GetString() : null,
                SourceDataset = "HSK_2_0", SourceEntryId = sourceEntryId, Status = "PUBLISHED",
                ExamplesJson = exampleHanzi == null ? null : JsonSerializer.Serialize(new[] { new { zh = exampleHanzi, pinyin = examplePinyin, meaningVi = exampleMeaning } })
            });
        }
        await dbContext.SaveChangesAsync();
    }

    private static async Task<ApplicationUser> EnsureFixtureUserAsync(
        UserManager<ApplicationUser> userManager,
        string email,
        string userName,
        string password,
        string displayName,
        string? role)
    {
        var existing = await userManager.FindByEmailAsync(email);
        if (existing != null)
        {
            if (!await userManager.CheckPasswordAsync(existing, password))
            {
                existing.PasswordHash = userManager.PasswordHasher.HashPassword(existing, password);
                await userManager.UpdateAsync(existing);
            }
            if (role != null && !await userManager.IsInRoleAsync(existing, role))
            {
                await userManager.AddToRoleAsync(existing, role);
            }
            return existing;
        }

        var user = new ApplicationUser
        {
            Id = Guid.NewGuid(),
            UserName = userName,
            Email = email,
            EmailConfirmed = true,
            DisplayName = displayName,
            Status = UserStatus.ACTIVE,
            CreatedAt = DateTime.UtcNow
        };
        user.PasswordHash = userManager.PasswordHasher.HashPassword(user, password);

        var createResult = await userManager.CreateAsync(user);
        if (!createResult.Succeeded)
        {
            throw new InvalidOperationException($"Failed to seed integration fixture user '{email}': {string.Join(", ", createResult.Errors.Select(e => e.Description))}");
        }

        if (role == null)
        {
            return user;
        }

        var roleResult = await userManager.AddToRoleAsync(user, role);
        if (!roleResult.Succeeded)
        {
            var roleResult = await userManager.AddToRoleAsync(user, role);
            if (!roleResult.Succeeded)
            {
                throw new InvalidOperationException($"Failed to assign role '{role}' to '{email}': {string.Join(", ", roleResult.Errors.Select(e => e.Description))}");
            }
        }

        return user;
    }

    private async Task CleanupDisposableDatabaseAsync()
    {
        if (!ShouldDeleteCleanDbOnDispose)
        {
            return;
        }

        DatabaseSafetyGuard.AssertSafeToDropTestDatabase(TestConnectionString);
        SqlConnection.ClearAllPools();

        using var scope = Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await dbContext.Database.EnsureDeletedAsync();
    }

    public new async Task DisposeAsync()
    {
        try
        {
            await CleanupDisposableDatabaseAsync();
        }
        finally
        {
            await base.DisposeAsync();
        }
    }

    public HttpClient CreateNoCookieClient()
    {
        return CreateClient(new WebApplicationFactoryClientOptions
        {
            HandleCookies = false
        });
    }
}
