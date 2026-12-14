using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.AspNetCore.Identity;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public sealed class VietQrReconciliationE2ESeedTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public VietQrReconciliationE2ESeedTests(CustomWebApplicationFactory factory) => _factory = factory;

    [Fact]
    [Trait("Category", "VietQrE2ESeed")]
    public async Task SeedReconciliationOrders_ForRealBackendPlaywrightRun()
    {
        var databaseName = DatabaseSafetyGuard.ExtractDatabaseName(_factory.TestConnectionString);
        if (!DatabaseSafetyGuard.IsMigrationVerificationDatabase(databaseName))
        {
            throw new InvalidOperationException("VietQR browser fixtures may only be seeded into an isolated MigrationVerify database.");
        }

        var requestedRunId = Environment.GetEnvironmentVariable("VIETQR_E2E_RUN_ID");
        var runId = string.IsNullOrWhiteSpace(requestedRunId)
            ? Guid.NewGuid().ToString("N")[..16].ToUpperInvariant()
            : requestedRunId.Trim();
        if (!Regex.IsMatch(runId, "^[A-Z0-9]{8,24}$"))
        {
            throw new InvalidOperationException("VIETQR_E2E_RUN_ID must be 8-24 uppercase alphanumeric characters when supplied.");
        }

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        await EnsureQaAccountAsync(userManager, "E2E_ADMIN_EMAIL", "E2E_ADMIN_PASSWORD", RoleConstants.Admin, "VietQR QA Admin");
        await EnsureQaAccountAsync(userManager, "E2E_STUDENT_EMAIL", "E2E_STUDENT_PASSWORD", RoleConstants.Student, "VietQR QA Student");
        await EnsureQaAccountAsync(userManager, "E2E_TEACHER_EMAIL", "E2E_TEACHER_PASSWORD", RoleConstants.Teacher, "VietQR QA Teacher");
        var paidSandboxPackage = await db.TeachingPackages
            .FirstOrDefaultAsync(package => package.Title == "KH39 E2E Paid Sandbox", cancellationToken: default);
        var qaTeacher = await userManager.FindByEmailAsync(Environment.GetEnvironmentVariable("E2E_TEACHER_EMAIL")!);
        if (paidSandboxPackage is null || qaTeacher is null || paidSandboxPackage.TeacherId != qaTeacher.Id)
        {
            throw new InvalidOperationException("VietQR isolated seeding requires the approved paid sandbox package owned by the E2E teacher.");
        }
        var linkedClass = await db.TeachingClasses
            .FirstOrDefaultAsync(classEntity => classEntity.Id == paidSandboxPackage.LinkedClassId, cancellationToken: default);
        if (linkedClass is null || linkedClass.TeacherId != qaTeacher.Id)
        {
            throw new InvalidOperationException("VietQR isolated seeding requires the linked class to be owned by the E2E teacher.");
        }
        // Keep the disposable browser fixture usable across repeatable runs without
        // weakening the capacity checks on ordinary courses or production data.
        if (paidSandboxPackage.Capacity < 100)
        {
            paidSandboxPackage.Capacity = 100;
        }
        if (linkedClass.Capacity < 100)
        {
            linkedClass.Capacity = 100;
        }
        if (db.Entry(paidSandboxPackage).State == EntityState.Modified || db.Entry(linkedClass).State == EntityState.Modified)
        {
            await db.SaveChangesAsync();
        }
        var studentId = Guid.NewGuid();
        var email = $"vietqr-reconcile-{runId.ToLowerInvariant()}@zhongwenhub.test";
        db.Users.Add(new ApplicationUser
        {
            Id = studentId,
            Email = email,
            UserName = email,
            EmailConfirmed = true,
            DisplayName = $"VietQR Reconciliation {runId}",
            Status = UserStatus.ACTIVE,
        });

        var now = DateTime.UtcNow;
        var canonicalOrderCode = $"ZWHQRRECON{runId}CAN";
        db.VietQrPaymentOrders.AddRange(
            CreateOrder(canonicalOrderCode, studentId, "PENDING", now.AddMinutes(-5)),
            CreateOrder($"ZWHQRRECON{runId}CNF", studentId, "RECONCILE_DUPLICATE", now.AddMinutes(-4)),
            CreateOrder($"ZWHQRRECON{runId}RFN", studentId, "RECONCILE_DUPLICATE", now.AddMinutes(-3)),
            CreateOrder($"ZWHQRRECON{runId}CNL", studentId, "RECONCILE_DUPLICATE", now.AddMinutes(-2)));
        await db.SaveChangesAsync();

        Console.WriteLine($"Seeded VietQR reconciliation orders for {runId}: {canonicalOrderCode}, ZWHQRRECON{runId}CNF, ZWHQRRECON{runId}RFN, ZWHQRRECON{runId}CNL");
    }

    private static async Task EnsureQaAccountAsync(UserManager<ApplicationUser> userManager, string emailVariable, string passwordVariable, string role, string displayName)
    {
        var email = Environment.GetEnvironmentVariable(emailVariable)?.Trim();
        var password = Environment.GetEnvironmentVariable(passwordVariable);
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password))
        {
            throw new InvalidOperationException($"VietQR isolated browser seeding requires {emailVariable} and {passwordVariable} from the local test environment.");
        }

        var user = await userManager.FindByEmailAsync(email);
        if (user is null)
        {
            user = new ApplicationUser
            {
                Id = Guid.NewGuid(),
                Email = email,
                UserName = email,
                EmailConfirmed = true,
                DisplayName = displayName,
                Status = UserStatus.ACTIVE,
            };
            var created = await userManager.CreateAsync(user, password);
            if (!created.Succeeded)
            {
                throw new InvalidOperationException($"Could not create isolated {role} fixture: {string.Join(", ", created.Errors.Select(error => error.Code))}");
            }
        }
        else
        {
            var token = await userManager.GeneratePasswordResetTokenAsync(user);
            var reset = await userManager.ResetPasswordAsync(user, token, password);
            if (!reset.Succeeded)
            {
                throw new InvalidOperationException($"Could not reset isolated {role} fixture: {string.Join(", ", reset.Errors.Select(error => error.Code))}");
            }
            user.EmailConfirmed = true;
            user.DisplayName = displayName;
            user.Status = UserStatus.ACTIVE;
            var updated = await userManager.UpdateAsync(user);
            if (!updated.Succeeded)
            {
                throw new InvalidOperationException($"Could not update isolated {role} fixture: {string.Join(", ", updated.Errors.Select(error => error.Code))}");
            }
        }

        if (!await userManager.IsInRoleAsync(user, role))
        {
            var roleResult = await userManager.AddToRoleAsync(user, role);
            if (!roleResult.Succeeded)
            {
                throw new InvalidOperationException($"Could not assign isolated {role} fixture: {string.Join(", ", roleResult.Errors.Select(error => error.Code))}");
            }
        }
    }

    private static VietQrPaymentOrder CreateOrder(string orderCode, Guid studentId, string status, DateTime createdAt) => new()
    {
        OrderCode = orderCode,
        UserId = studentId,
        TargetType = "VIP_PLAN",
        TargetId = "Premium",
        TargetTitle = "Premium",
        AmountVnd = 199000m,
        Status = status,
        BankCode = "MB",
        BankName = "MB Bank (test)",
        AccountNumber = "0000000000",
        AccountHolder = "ZHONGWENHUB TEST",
        TransferContent = orderCode,
        QrImageUrl = "https://img.vietqr.io/image/MB-0000000000-compact2.png?amount=199000",
        CreatedAt = createdAt,
    };
}
