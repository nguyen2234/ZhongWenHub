using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Business.Users.DTOs;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public sealed class AdminUserServiceRegressionTests
{
    [Fact]
    public async Task Dashboard_CountsEscalatedAndReopenedTicketsAndUsesCalendarDates()
    {
        var fixture = await CreateFixtureAsync();
        await using var db = fixture.Db;
        using var users = fixture.Users;
        using var roles = fixture.Roles;
        foreach (var status in new[] { "NEW", "REOPENED", "ESCALATED", "IN_PROGRESS", "WAITING_STUDENT", "RESOLVED", "CLOSED" })
            db.SupportTickets.Add(new SupportTicket { Id = Guid.NewGuid(), TicketCode = status, Status = status });
        await db.SaveChangesAsync();

        var stats = await fixture.Service.GetDashboardStatsAsync(new AdminDashboardFilterDto
        {
            Range = "custom", StartDate = new DateTime(2026, 12, 1), EndDate = new DateTime(2026, 12, 3)
        });
        Assert.Equal(2, stats.OpenSupportTickets);
        Assert.Equal(3, stats.InProgressSupportTickets);
        Assert.Equal(5, stats.PendingSupportTickets);
        Assert.Equal(2, stats.ResolvedSupportTickets);
        Assert.Equal(new DateTime(2026, 12, 1, 0, 0, 0, DateTimeKind.Utc), stats.AppliedStartDateUtc);
        Assert.Equal(new DateTime(2026, 12, 4, 0, 0, 0, DateTimeKind.Utc).AddTicks(-1), stats.AppliedEndDateUtc);
    }

    private static async Task<(ApplicationDbContext Db, UserManager<ApplicationUser> Users, RoleManager<ApplicationRole> Roles, AdminUserService Service)> CreateFixtureAsync(
        params (string Name, string Email, string Role)[] users)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"AdminUserService_{Guid.NewGuid():N}")
            .Options;
        var db = new ApplicationDbContext(options);
        var normalizer = new UpperInvariantLookupNormalizer();
        var identityOptions = Options.Create(new IdentityOptions());
        var services = new ServiceCollection().BuildServiceProvider();
        var userStore = new UserStore<ApplicationUser, ApplicationRole, ApplicationDbContext, Guid>(db);
        var userManager = new UserManager<ApplicationUser>(
            userStore, identityOptions, new PasswordHasher<ApplicationUser>(),
            new IUserValidator<ApplicationUser>[] { new UserValidator<ApplicationUser>() },
            Array.Empty<IPasswordValidator<ApplicationUser>>(), normalizer, new IdentityErrorDescriber(),
            services, NullLogger<UserManager<ApplicationUser>>.Instance);
        var roleStore = new RoleStore<ApplicationRole, ApplicationDbContext, Guid>(db);
        var roleManager = new RoleManager<ApplicationRole>(
            roleStore, new IRoleValidator<ApplicationRole>[] { new RoleValidator<ApplicationRole>() },
            normalizer, new IdentityErrorDescriber(), NullLogger<RoleManager<ApplicationRole>>.Instance);
        foreach (var roleName in RoleConstants.AllRoles)
            Assert.True((await roleManager.CreateAsync(new ApplicationRole(roleName))).Succeeded);

        foreach (var item in users)
        {
            var user = new ApplicationUser
            {
                Id = Guid.NewGuid(),
                UserName = item.Email,
                Email = item.Email,
                EmailConfirmed = true,
                DisplayName = item.Name,
                Status = UserStatus.ACTIVE
            };
            Assert.True((await userManager.CreateAsync(user, "Test!Password123")).Succeeded);
            Assert.True((await userManager.AddToRoleAsync(user, item.Role)).Succeeded);
        }

        return (db, userManager, roleManager, new AdminUserService(
            userManager, roleManager, db, NullLogger<AdminUserService>.Instance));
    }

    [Fact]
    public async Task UpdateUserAndStatus_CannotDeactivateTheOnlyActiveAdmin()
    {
        var fixture = await CreateFixtureAsync(("Admin", "admin@example.test", RoleConstants.Admin));
        await using var db = fixture.Db;
        using var users = fixture.Users;
        using var roles = fixture.Roles;
        var admin = await users.FindByEmailAsync("admin@example.test");
        Assert.NotNull(admin);

        var update = await fixture.Service.UpdateUserAsync(admin.Id, new UpdateAdminUserDto
        {
            Name = "Admin", Email = admin.Email!, Status = nameof(UserStatus.SUSPENDED)
        }, admin.Id, null);
        Assert.False(update.Success);
        Assert.Equal(400, update.StatusCode);

        var status = await fixture.Service.UpdateStatusAsync(
            admin.Id, nameof(UserStatus.INACTIVE), null, admin.Id, null);
        Assert.False(status.Success);
        Assert.Equal(400, status.StatusCode);

        var roleUpdate = await fixture.Service.UpdateUserAsync(admin.Id, new UpdateAdminUserDto
        {
            Name = "Admin", Email = admin.Email!, Roles = new List<string> { RoleConstants.Student }
        }, admin.Id, null);
        Assert.False(roleUpdate.Success);
        Assert.Equal(400, roleUpdate.StatusCode);

        var directRoleUpdate = await fixture.Service.UpdateRolesAsync(
            admin.Id, new List<string> { RoleConstants.Student }, admin.Id, null);
        Assert.False(directRoleUpdate.Success);

        var lockResult = await fixture.Service.LockUserAsync(admin.Id, null, admin.Id, null);
        Assert.False(lockResult.Success);

        var deleteResult = await fixture.Service.DeleteUserAsync(admin.Id, admin.Id, null);
        Assert.False(deleteResult.Success);

        var stored = await users.FindByIdAsync(admin.Id.ToString());
        Assert.Equal(UserStatus.ACTIVE, stored!.Status);
        Assert.True(await users.IsInRoleAsync(stored, RoleConstants.Admin));
    }

    [Fact]
    public async Task UpdatingEmail_PreservesUsername()
    {
        var fixture = await CreateFixtureAsync(
            ("Admin", "admin@example.test", RoleConstants.Admin),
            ("Student", "student@example.test", RoleConstants.Student));
        await using var db = fixture.Db;
        using var users = fixture.Users;
        using var roles = fixture.Roles;
        var admin = await users.FindByEmailAsync("admin@example.test");
        var student = await users.FindByEmailAsync("student@example.test");
        Assert.NotNull(admin);
        Assert.NotNull(student);
        var username = student.UserName;

        var result = await fixture.Service.UpdateUserAsync(student.Id, new UpdateAdminUserDto
        {
            Name = student.DisplayName, Email = "student.new@example.test"
        }, admin.Id, null);

        Assert.True(result.Success, result.ErrorMessage);
        Assert.Equal(username, student.UserName);
        Assert.Equal("student.new@example.test", student.Email);
    }

    [Fact]
    public async Task ChangingRole_UpdatesSecurityStampAndRevokesRefreshTokens()
    {
        var fixture = await CreateFixtureAsync(
            ("Admin", "admin@example.test", RoleConstants.Admin),
            ("Student", "student@example.test", RoleConstants.Student));
        await using var db = fixture.Db;
        using var users = fixture.Users;
        using var roles = fixture.Roles;
        var admin = await users.FindByEmailAsync("admin@example.test");
        var student = await users.FindByEmailAsync("student@example.test");
        Assert.NotNull(admin);
        Assert.NotNull(student);
        var oldStamp = student.SecurityStamp;
        var refreshToken = new RefreshToken
        {
            UserId = student.Id, TokenHash = "test-token-hash", ExpiresAt = DateTime.UtcNow.AddDays(1)
        };
        db.RefreshTokens.Add(refreshToken);
        await db.SaveChangesAsync();

        var result = await fixture.Service.UpdateRolesAsync(
            student.Id, new List<string> { RoleConstants.Teacher }, admin.Id, "127.0.0.1");

        Assert.True(result.Success, result.ErrorMessage);
        Assert.NotEqual(oldStamp, student.SecurityStamp);
        Assert.NotNull(refreshToken.RevokedAt);
        Assert.Equal("127.0.0.1", refreshToken.RevokedByIp);
        Assert.True(await users.IsInRoleAsync(student, RoleConstants.Teacher));
        Assert.False(await users.IsInRoleAsync(student, RoleConstants.Student));
    }

    [Fact]
    public async Task LockingAccount_UpdatesSecurityStampAndRevokesRefreshTokens()
    {
        var fixture = await CreateFixtureAsync(
            ("Admin", "admin@example.test", RoleConstants.Admin),
            ("Student", "student@example.test", RoleConstants.Student));
        await using var db = fixture.Db;
        using var users = fixture.Users;
        using var roles = fixture.Roles;
        var admin = await users.FindByEmailAsync("admin@example.test");
        var student = await users.FindByEmailAsync("student@example.test");
        Assert.NotNull(admin);
        Assert.NotNull(student);
        var oldStamp = student.SecurityStamp;
        var refreshToken = new RefreshToken
        {
            UserId = student.Id, TokenHash = "test-token-hash", ExpiresAt = DateTime.UtcNow.AddDays(1)
        };
        db.RefreshTokens.Add(refreshToken);
        await db.SaveChangesAsync();

        var result = await fixture.Service.LockUserAsync(
            student.Id, "policy violation", admin.Id, "127.0.0.1");

        Assert.True(result.Success, result.ErrorMessage);
        Assert.Equal(UserStatus.LOCKED, student.Status);
        Assert.NotEqual(oldStamp, student.SecurityStamp);
        Assert.NotNull(refreshToken.RevokedAt);
        Assert.Equal("127.0.0.1", refreshToken.RevokedByIp);
    }

    [Fact]
    public async Task UpdateUser_WhenIdentityValidationFails_DoesNotPersistPartialChanges()
    {
        var fixture = await CreateFixtureAsync(
            ("Admin", "admin@example.test", RoleConstants.Admin),
            ("Student", "student@example.test", RoleConstants.Student));
        await using var db = fixture.Db;
        using var users = fixture.Users;
        using var roles = fixture.Roles;
        var admin = await users.FindByEmailAsync("admin@example.test");
        var student = await users.FindByEmailAsync("student@example.test");
        Assert.NotNull(admin);
        Assert.NotNull(student);

        users.UserValidators.Add(new RejectDisplayNameValidator());
        var result = await fixture.Service.UpdateUserAsync(student.Id, new UpdateAdminUserDto
        {
            Name = "Rejected", Email = "student.changed@example.test", Status = nameof(UserStatus.INACTIVE)
        }, admin.Id, null);

        Assert.False(result.Success);
        Assert.Equal(400, result.StatusCode);
        var persisted = await db.Users.AsNoTracking().SingleAsync(user => user.Id == student.Id);
        Assert.Equal("Student", persisted.DisplayName);
        Assert.Equal("student@example.test", persisted.Email);
        Assert.Equal(UserStatus.ACTIVE, persisted.Status);
    }

    private sealed class RejectDisplayNameValidator : IUserValidator<ApplicationUser>
    {
        public Task<IdentityResult> ValidateAsync(UserManager<ApplicationUser> manager, ApplicationUser user) =>
            Task.FromResult(user.DisplayName == "Rejected"
                ? IdentityResult.Failed(new IdentityError { Code = "RejectedName", Description = "This test name is rejected." })
                : IdentityResult.Success);
    }
}
