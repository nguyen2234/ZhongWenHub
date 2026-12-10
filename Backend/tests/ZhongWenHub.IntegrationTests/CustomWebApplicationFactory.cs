using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;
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

            await dbContext.Database.EnsureCreatedAsync();
            await DbInitializer.SeedAsync(dbContext, userManager, roleManager, Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance);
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
            await EnsureFixtureUserAsync(userManager, "student@zhongwenhub.edu.vn", "student_test", "StudentPassword123!", "Integration Student", RoleConstants.Student);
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

    private static async Task EnsureFixtureUserAsync(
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
            return;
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
            return;
        }

        var roleResult = await userManager.AddToRoleAsync(user, role);
        if (!roleResult.Succeeded)
        {
            throw new InvalidOperationException($"Failed to assign role '{role}' to '{email}': {string.Join(", ", roleResult.Errors.Select(e => e.Description))}");
        }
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
