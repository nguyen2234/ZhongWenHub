using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

/// <summary>Prepares real role accounts for browser acceptance only in a disposable MigrationVerify database.</summary>
public sealed class P05QaAccountsSeedTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public P05QaAccountsSeedTests(CustomWebApplicationFactory factory) => _factory = factory;

    [Fact]
    [Trait("Category", "P05E2ESeed")]
    public async Task EnsureP05RoleAccounts_ForBrowserAcceptance()
    {
        var databaseName = DatabaseSafetyGuard.ExtractDatabaseName(_factory.TestConnectionString);
        if (!DatabaseSafetyGuard.IsMigrationVerificationDatabase(databaseName))
            throw new InvalidOperationException("P05 browser accounts may only be prepared in an isolated MigrationVerify database.");

        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var roles = new[]
        {
            ("E2E_TEACHER_EMAIL", "E2E_TEACHER_PASSWORD", "teacher.hung.demo@zhongwenhub.edu.vn", RoleConstants.Teacher, "P05 Teacher"),
            ("E2E_TEACHER_B_EMAIL", "E2E_TEACHER_B_PASSWORD", "teacher.b.qa@zhongwenhub.test", RoleConstants.Teacher, "P05 Teacher B"),
            ("E2E_STUDENT_EMAIL", "E2E_STUDENT_PASSWORD", "student.an.demo@zhongwenhub.edu.vn", RoleConstants.Student, "P05 Student"),
            ("E2E_STUDENT_B_EMAIL", "E2E_STUDENT_B_PASSWORD", "student.binh.demo@zhongwenhub.edu.vn", RoleConstants.Student, "P05 Student B"),
            ("E2E_CONTENT_MANAGER_EMAIL", "E2E_CONTENT_MANAGER_PASSWORD", "content.hongphuc.demo@zhongwenhub.edu.vn", RoleConstants.ContentManager, "P05 Content Manager"),
        };

        foreach (var (emailKey, passwordKey, fallbackEmail, role, displayName) in roles)
        {
            var email = Environment.GetEnvironmentVariable(emailKey)?.Trim();
            if (string.IsNullOrWhiteSpace(email)) email = fallbackEmail;
            var password = Environment.GetEnvironmentVariable(passwordKey)
                ?? Environment.GetEnvironmentVariable("DEV_DEMO_PASSWORD");
            if (string.IsNullOrWhiteSpace(password))
                throw new InvalidOperationException($"P05 seed requires local environment password for {emailKey}.");

            var user = await users.FindByEmailAsync(email);
            if (user is null)
            {
                user = new ApplicationUser
                {
                    Id = Guid.NewGuid(), Email = email, UserName = email, EmailConfirmed = true,
                    DisplayName = displayName, Status = UserStatus.ACTIVE,
                };
                var created = await users.CreateAsync(user, password);
                if (!created.Succeeded)
                    throw new InvalidOperationException($"Could not create P05 {role} account: {string.Join(", ", created.Errors.Select(error => error.Code))}");
            }
            else
            {
                var token = await users.GeneratePasswordResetTokenAsync(user);
                var reset = await users.ResetPasswordAsync(user, token, password);
                if (!reset.Succeeded)
                    throw new InvalidOperationException($"Could not refresh P05 {role} credentials: {string.Join(", ", reset.Errors.Select(error => error.Code))}");
                user.EmailConfirmed = true;
                user.DisplayName = displayName;
                user.Status = UserStatus.ACTIVE;
                var updated = await users.UpdateAsync(user);
                if (!updated.Succeeded)
                    throw new InvalidOperationException($"Could not activate P05 {role} account: {string.Join(", ", updated.Errors.Select(error => error.Code))}");
            }

            var currentRoles = await users.GetRolesAsync(user);
            var rolesToRemove = currentRoles.Where(existing => !string.Equals(existing, role, StringComparison.OrdinalIgnoreCase)).ToArray();
            if (rolesToRemove.Length > 0)
            {
                var removed = await users.RemoveFromRolesAsync(user, rolesToRemove);
                if (!removed.Succeeded)
                    throw new InvalidOperationException($"Could not isolate P05 {role} account role: {string.Join(", ", removed.Errors.Select(error => error.Code))}");
            }

            if (!await users.IsInRoleAsync(user, role))
            {
                var assigned = await users.AddToRoleAsync(user, role);
                if (!assigned.Succeeded)
                    throw new InvalidOperationException($"Could not assign P05 {role} role: {string.Join(", ", assigned.Errors.Select(error => error.Code))}");
            }
        }
    }
}
