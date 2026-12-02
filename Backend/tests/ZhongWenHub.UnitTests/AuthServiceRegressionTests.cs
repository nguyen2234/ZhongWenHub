using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using ZhongWenHub.Business.Authentication;
using ZhongWenHub.Business.Authentication.DTOs;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public sealed class AuthServiceRegressionTests
{
    private sealed class FakeEmailSender : IPasswordResetEmailSender
    {
        public string? LastToken { get; private set; }
        public string? LastEmail { get; private set; }
        public void ValidateConfiguration() { }
        public Task SendPasswordResetEmailAsync(string toEmail, string resetToken, CancellationToken cancellationToken = default)
        {
            LastEmail = toEmail;
            LastToken = resetToken;
            return Task.CompletedTask;
        }
    }

    private static async Task<(ApplicationDbContext Db, UserManager<ApplicationUser> Users, AuthService Service, FakeEmailSender EmailSender)> CreateFixtureAsync()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"AuthService_{Guid.NewGuid():N}")
            .Options;
        var db = new ApplicationDbContext(options);
        var normalizer = new UpperInvariantLookupNormalizer();
        var identityOptions = Options.Create(new IdentityOptions
        {
            Password = new PasswordOptions
            {
                RequireDigit = true,
                RequireLowercase = true,
                RequireUppercase = true,
                RequireNonAlphanumeric = false,
                RequiredLength = 8
            },
            User = new UserOptions { RequireUniqueEmail = true }
        });
        var services = new ServiceCollection()
            .AddDataProtection()
            .Services
            .BuildServiceProvider();

        var userStore = new UserStore<ApplicationUser, ApplicationRole, ApplicationDbContext, Guid>(db);
        var userManager = new UserManager<ApplicationUser>(
            userStore, identityOptions, new PasswordHasher<ApplicationUser>(),
            new IUserValidator<ApplicationUser>[] { new UserValidator<ApplicationUser>() },
            new IPasswordValidator<ApplicationUser>[] { new PasswordValidator<ApplicationUser>() },
            normalizer, new IdentityErrorDescriber(),
            services, NullLogger<UserManager<ApplicationUser>>.Instance);
        userManager.RegisterTokenProvider(TokenOptions.DefaultProvider, new DataProtectorTokenProvider<ApplicationUser>(
            services.GetRequiredService<Microsoft.AspNetCore.DataProtection.IDataProtectionProvider>(),
            Options.Create(new DataProtectionTokenProviderOptions()),
            NullLogger<DataProtectorTokenProvider<ApplicationUser>>.Instance));

        var roleStore = new RoleStore<ApplicationRole, ApplicationDbContext, Guid>(db);
        var roleManager = new RoleManager<ApplicationRole>(
            roleStore, new IRoleValidator<ApplicationRole>[] { new RoleValidator<ApplicationRole>() },
            normalizer, new IdentityErrorDescriber(), NullLogger<RoleManager<ApplicationRole>>.Instance);

        foreach (var roleName in RoleConstants.AllRoles)
        {
            Assert.True((await roleManager.CreateAsync(new ApplicationRole(roleName))).Succeeded);
        }

        var jwtOptions = Options.Create(new JwtSettings
        {
            Secret = "TestSuperSecretKeyForJwtValidation_AtLeast32Chars!",
            Issuer = "ZhongWenHub",
            Audience = "ZhongWenHub-Client",
            AccessTokenExpirationMinutes = 15,
            RefreshTokenExpirationDays = 7,
            RefreshTokenExpirationDaysRememberMe = 30
        });
        var jwtService = new JwtTokenService(jwtOptions);
        var emailSender = new FakeEmailSender();
        var authService = new AuthService(userManager, db, jwtService, jwtOptions, emailSender, NullLogger<AuthService>.Instance);

        return (db, userManager, authService, emailSender);
    }

    [Fact]
    public async Task RegisterAsync_CreatesStudentUserAndPersistsAuditAndRefreshToken()
    {
        var (db, users, service, _) = await CreateFixtureAsync();
        await using var _db = db;
        using var _users = users;

        var result = await service.RegisterAsync(new RegisterRequestDto
        {
            Email = "newstudent@example.test",
            Username = "new_student_01",
            FullName = "New Student",
            Password = "Password123",
            ConfirmPassword = "Password123"
        }, "127.0.0.1", "UnitTest");

        Assert.True(result.Success);
        Assert.NotNull(result.LoginResponse);
        Assert.Contains(RoleConstants.Student, result.LoginResponse!.User.Roles);

        var createdUser = await users.FindByEmailAsync("newstudent@example.test");
        Assert.NotNull(createdUser);
        Assert.False(createdUser!.EmailConfirmed);
        Assert.True(await db.RefreshTokens.AnyAsync(rt => rt.UserId == createdUser.Id && !rt.IsPersistent));
        Assert.True(await db.AuthAuditRecords.AnyAsync(a => a.UserId == createdUser.Id && a.Action == "REGISTER_SUCCESS" && a.Success));
    }

    [Fact]
    public async Task RememberMe_PreservesPersistentLifetimeAcrossRefreshRotation()
    {
        var (db, users, service, _) = await CreateFixtureAsync();
        await using var _db = db;
        using var _users = users;

        await service.RegisterAsync(new RegisterRequestDto
        {
            Email = "remember@example.test",
            Username = "remember_user",
            FullName = "Remember User",
            Password = "Password123",
            ConfirmPassword = "Password123"
        }, "127.0.0.1", "UnitTest");

        var loginResult = await service.LoginAsync(new LoginRequestDto
        {
            UsernameOrEmail = "remember@example.test",
            Password = "Password123",
            RememberMe = true
        }, "127.0.0.1", "UnitTest");

        Assert.True(loginResult.Success);
        var daysUntilExpiry = (loginResult.RefreshTokenExpiresAt!.Value - DateTime.UtcNow).TotalDays;
        Assert.InRange(daysUntilExpiry, 29, 31);

        var refreshed = await service.RefreshTokenAsync(loginResult.RawRefreshToken!, "127.0.0.1", "UnitTest");
        Assert.True(refreshed.Success);
        var rotatedDays = (refreshed.RefreshTokenExpiresAt!.Value - DateTime.UtcNow).TotalDays;
        Assert.InRange(rotatedDays, 29, 31);
    }

    [Fact]
    public async Task RefreshTokenAsync_DistinguishesLoggedOutTokenFromRotatedReuseAttack()
    {
        var (db, users, service, _) = await CreateFixtureAsync();
        await using var _db = db;
        using var _users = users;

        await service.RegisterAsync(new RegisterRequestDto
        {
            Email = "sessions@example.test",
            Username = "sessions_user",
            FullName = "Sessions User",
            Password = "Password123",
            ConfirmPassword = "Password123"
        }, "127.0.0.1", "UnitTest");

        var deviceA = await service.LoginAsync(new LoginRequestDto { UsernameOrEmail = "sessions@example.test", Password = "Password123" }, "127.0.0.1", "DeviceA");
        var deviceB = await service.LoginAsync(new LoginRequestDto { UsernameOrEmail = "sessions@example.test", Password = "Password123" }, "127.0.0.2", "DeviceB");

        // Logout Device A only
        Assert.True(await service.RevokeRefreshTokenAsync(deviceA.RawRefreshToken!, "127.0.0.1"));

        // Replaying logged-out token from Device A fails cleanly, WITHOUT revoking Device B
        var replayLoggedOut = await service.RefreshTokenAsync(deviceA.RawRefreshToken!, "127.0.0.1", "DeviceA");
        Assert.False(replayLoggedOut.Success);
        Assert.Equal(401, replayLoggedOut.StatusCode);

        var deviceBRefresh = await service.RefreshTokenAsync(deviceB.RawRefreshToken!, "127.0.0.2", "DeviceB");
        Assert.True(deviceBRefresh.Success);

        // Now replay the rotated Device B old token -> triggers Reuse Attack and revokes ALL sessions
        var reuseAttack = await service.RefreshTokenAsync(deviceB.RawRefreshToken!, "127.0.0.9", "Attacker");
        Assert.False(reuseAttack.Success);
        Assert.Equal(401, reuseAttack.StatusCode);

        var deviceBNext = await service.RefreshTokenAsync(deviceBRefresh.RawRefreshToken!, "127.0.0.2", "DeviceB");
        Assert.False(deviceBNext.Success);
    }

    [Fact]
    public async Task ChangePasswordAndResetPassword_RevokeTokensAndConfirmEmail()
    {
        var (db, users, service, emailSender) = await CreateFixtureAsync();
        await using var _db = db;
        using var _users = users;

        var reg = await service.RegisterAsync(new RegisterRequestDto
        {
            Email = "pw@example.test",
            Username = "pw_user",
            FullName = "PW User",
            Password = "Password123",
            ConfirmPassword = "Password123"
        }, "127.0.0.1", "UnitTest");
        var user = await users.FindByEmailAsync("pw@example.test");
        Assert.NotNull(user);
        var originalStamp = user!.SecurityStamp;

        var changeResult = await service.ChangePasswordAsync(user.Id, new ChangePasswordRequestDto
        {
            CurrentPassword = "Password123",
            NewPassword = "NewPassword123",
            ConfirmPassword = "NewPassword123"
        }, "127.0.0.1");

        Assert.True(changeResult.Success);
        Assert.NotEqual(originalStamp, (await users.FindByIdAsync(user.Id.ToString()))!.SecurityStamp);
        Assert.False((await service.RefreshTokenAsync(reg.RawRefreshToken!, "127.0.0.1", "UnitTest")).Success);

        var forgot = await service.ForgotPasswordAsync(new ForgotPasswordRequestDto { Email = "pw@example.test" }, "127.0.0.1");
        Assert.True(forgot.Success);
        Assert.NotNull(emailSender.LastToken);

        var reset = await service.ResetPasswordAsync(new ResetPasswordRequestDto
        {
            Email = "pw@example.test",
            Token = emailSender.LastToken!,
            NewPassword = "ResetPassword123",
            ConfirmPassword = "ResetPassword123"
        }, "127.0.0.1");

        Assert.True(reset.Success);
        Assert.False((await users.FindByIdAsync(user.Id.ToString()))!.EmailConfirmed);
    }
}
