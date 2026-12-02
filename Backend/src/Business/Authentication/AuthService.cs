using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using ZhongWenHub.Business.Authentication.DTOs;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Authentication;

public class AuthService : IAuthService
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly ApplicationDbContext _dbContext;
    private readonly IJwtTokenService _jwtTokenService;
    private readonly JwtSettings _jwtSettings;
    private readonly IPasswordResetEmailSender _emailSender;
    private readonly ILogger<AuthService> _logger;

    public AuthService(
        UserManager<ApplicationUser> userManager,
        ApplicationDbContext dbContext,
        IJwtTokenService jwtTokenService,
        IOptions<JwtSettings> jwtOptions,
        IPasswordResetEmailSender emailSender,
        ILogger<AuthService> logger)
    {
        _userManager = userManager;
        _dbContext = dbContext;
        _jwtTokenService = jwtTokenService;
        _jwtSettings = jwtOptions.Value;
        _emailSender = emailSender;
        _logger = logger;
    }

    public async Task<AuthResultDto> LoginAsync(LoginRequestDto request, string? ipAddress, string? userAgent, CancellationToken cancellationToken = default)
    {
        var identifier = request.UsernameOrEmail.Trim();

        var user = await _userManager.FindByEmailAsync(identifier)
                   ?? await _userManager.FindByNameAsync(identifier);

        if (user == null || user.IsDeleted)
        {
            await RecordAuditAsync(null, identifier, "LOGIN_FAILED", ipAddress, userAgent, false, "Tài khoản không tồn tại.", cancellationToken);
            return AuthResultDto.Failed(401, "Xác thực thất bại", "Tài khoản hoặc mật khẩu không chính xác.");
        }

        // Determine user roles strictly from database (cannot be spoofed by client)
        var userRoles = await _userManager.GetRolesAsync(user);
        if (!HasExactlyOneSupportedRole(userRoles))
        {
            await RecordAuditAsync(user.Id, user.UserName, "LOGIN_FAILED", ipAddress, userAgent, false, "Tài khoản không còn vai trò được hỗ trợ.", cancellationToken);
            return AuthResultDto.Failed(401, "Xác thực thất bại", "Tài khoản hoặc mật khẩu không chính xác.");
        }
        // Identity lockout applies uniformly to every role, including ADMIN.
        if (await _userManager.IsLockedOutAsync(user))
        {
            var lockoutEnd = await _userManager.GetLockoutEndDateAsync(user);
            await RecordAuditAsync(user.Id, user.UserName, "LOGIN_LOCKED", ipAddress, userAgent, false, $"Tài khoản bị tạm khóa đến {lockoutEnd}.", cancellationToken);
            return AuthResultDto.Failed(403, "Tài khoản bị khóa", "Tài khoản của bạn đã bị khóa tạm thời do nhập sai quá nhiều lần. Vui lòng thử lại sau.");
        }

        // Manual status lock or suspension applies to ALL users, including ADMIN and SUPER_ADMIN
        if (user.Status != UserStatus.ACTIVE)
        {
            var statusTitle = (user.Status == UserStatus.LOCKED || user.Status == UserStatus.SUSPENDED)
                ? "Tài khoản bị khóa"
                : "Tài khoản không khả dụng";
            var reason = !string.IsNullOrWhiteSpace(user.LockReason)
                ? $" Lý do: {user.LockReason}"
                : string.Empty;
            var statusDetail = (user.Status == UserStatus.LOCKED || user.Status == UserStatus.SUSPENDED)
                ? $"Tài khoản của bạn đã bị khóa.{reason} Vui lòng liên hệ quản trị viên để được hỗ trợ."
                : $"Tài khoản đang ở trạng thái {user.Status}, không thể đăng nhập.";

            await RecordAuditAsync(user.Id, user.UserName, "LOGIN_INACTIVE", ipAddress, userAgent, false, $"Trạng thái tài khoản: {user.Status}.{reason}", cancellationToken);
            return AuthResultDto.Failed(401, "Xác thực thất bại", "Tài khoản hoặc mật khẩu không chính xác.");
        }

        var isPasswordValid = await _userManager.CheckPasswordAsync(user, request.Password);
        if (!isPasswordValid)
        {
            var accessFailedResult = await _userManager.AccessFailedAsync(user);
            if (!accessFailedResult.Succeeded)
            {
                _logger.LogWarning("Không thể cập nhật AccessFailedCount cho user {UserId}: {Errors}",
                    user.Id, string.Join("; ", accessFailedResult.Errors.Select(e => e.Description)));
            }

            // Record audit without logging password, tokens, or sensitive information
            await RecordAuditAsync(user.Id, user.UserName, "LOGIN_FAILED", ipAddress, userAgent, false, "Sai mật khẩu.", cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
            return AuthResultDto.Failed(401, "Xác thực thất bại", "Tài khoản hoặc mật khẩu không chính xác.");
        }

        try
        {
            if (user.AccessFailedCount > 0)
            {
                var resetResult = await _userManager.ResetAccessFailedCountAsync(user);
                if (!resetResult.Succeeded)
                {
                    await _dbContext.Entry(user).ReloadAsync(cancellationToken);
                }
            }

            user.LastLoginAt = DateTime.UtcNow;
            var updateResult = await _userManager.UpdateAsync(user);
            if (!updateResult.Succeeded)
            {
                // Concurrent login from multiple clients for the same user account; reload to clear stale modified state
                await _dbContext.Entry(user).ReloadAsync(cancellationToken);
            }
        }
        catch (DbUpdateConcurrencyException)
        {
            // Concurrent login from multiple clients for the same user account; reload to clear stale modified state
            await _dbContext.Entry(user).ReloadAsync(cancellationToken);
        }

        var userDto = MapToUserDto(user, userRoles);

        var accessToken = _jwtTokenService.GenerateAccessToken(userDto, userRoles);
        var (rawRefreshToken, tokenHash, expiresAt) = _jwtTokenService.GenerateRefreshToken(request.RememberMe);

        var refreshToken = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TokenHash = tokenHash,
            ExpiresAt = expiresAt,
            CreatedByIp = ipAddress,
            IsPersistent = request.RememberMe
        };

        _dbContext.RefreshTokens.Add(refreshToken);
        await RecordAuditAsync(user.Id, user.UserName, "LOGIN_SUCCESS", ipAddress, userAgent, true, "Đăng nhập thành công.", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);

        var loginResponse = new LoginResponseDto
        {
            AccessToken = accessToken,
            ExpiresIn = _jwtSettings.AccessTokenExpirationMinutes * 60,
            TokenType = "Bearer",
            User = userDto,
            RefreshTokenExpiry = expiresAt
        };

        return AuthResultDto.Succeeded(loginResponse, rawRefreshToken, expiresAt);
    }

    public async Task<AuthResultDto> RegisterAsync(RegisterRequestDto request, string? ipAddress, string? userAgent, CancellationToken cancellationToken = default)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var existingUserByEmail = await _userManager.FindByEmailAsync(email);
        if (existingUserByEmail != null)
        {
            await RecordAuditAsync(null, email, "REGISTER_FAILED_EMAIL_EXISTS", ipAddress, userAgent, false, "Email đã được sử dụng.", cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
            return AuthResultDto.Failed(409, "Email đã tồn tại", "Địa chỉ email này đã được đăng ký tài khoản trên hệ thống.");
        }

        string username;
        if (!string.IsNullOrWhiteSpace(request.Username))
        {
            username = request.Username.Trim().ToLowerInvariant();
            if (!System.Text.RegularExpressions.Regex.IsMatch(username, @"^[a-z0-9_-]{3,50}$"))
            {
                return AuthResultDto.Failed(400, "Dữ liệu không hợp lệ", "Tên đăng nhập phải dài 3-50 ký tự và chỉ chứa chữ cái, chữ số, dấu gạch dưới hoặc gạch nối.");
            }

            var existingUserByName = await _userManager.FindByNameAsync(username);
            if (existingUserByName != null)
            {
                await RecordAuditAsync(null, username, "REGISTER_FAILED_USERNAME_EXISTS", ipAddress, userAgent, false, "Username đã được sử dụng.", cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                return AuthResultDto.Failed(409, "Username đã tồn tại", "Tên người dùng này đã được đăng ký.");
            }
        }
        else
        {
            var baseUsername = System.Text.RegularExpressions.Regex.Replace(email.Split('@')[0].ToLowerInvariant(), @"[^a-z0-9_-]", "");
            if (string.IsNullOrWhiteSpace(baseUsername) || baseUsername.Length < 3)
            {
                baseUsername = "user_" + Guid.NewGuid().ToString("N")[..8];
            }

            username = baseUsername.Length > 41 ? baseUsername[..41] : baseUsername;
            if (await _userManager.FindByNameAsync(username) != null)
            {
                username = $"{username}_{Guid.NewGuid().ToString("N")[..6]}";
            }
        }

        async Task<AuthResultDto> ExecuteRegisterAsync()
        {
            await using var transaction = _dbContext.Database.IsRelational()
                ? await _dbContext.Database.BeginTransactionAsync(cancellationToken)
                : null;

            var user = new ApplicationUser
            {
                Id = Guid.NewGuid(),
                UserName = username,
                Email = email,
                DisplayName = request.FullName.Trim(),
                Status = UserStatus.ACTIVE,
                CurrentHskLevel = "HSK 1",
                EmailConfirmed = false,
                CreatedAt = DateTime.UtcNow
            };

            var result = await _userManager.CreateAsync(user, request.Password);
            if (!result.Succeeded)
            {
                if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                var errors = result.Errors
                    .GroupBy(e => e.Code)
                    .ToDictionary(g => g.Key, g => g.Select(e => e.Description).ToArray());

                await RecordAuditAsync(null, username, "REGISTER_FAILED", ipAddress, userAgent, false, "Lỗi tạo tài khoản Identity.", cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                return AuthResultDto.Failed(400, "Đăng ký không thành công", "Thông tin đăng ký không đáp ứng yêu cầu bảo mật.", errors);
            }

            // Mặc định gán vai trò STUDENT
            var roleResult = await _userManager.AddToRoleAsync(user, RoleConstants.Student);
            if (!roleResult.Succeeded)
            {
                if (transaction != null)
                {
                    await transaction.RollbackAsync(cancellationToken);
                }
                else
                {
                    await _userManager.DeleteAsync(user);
                }
                await RecordAuditAsync(null, username, "REGISTER_FAILED_ROLE", ipAddress, userAgent, false, "Không thể gán vai trò mặc định.", cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                return AuthResultDto.Failed(500, "Đăng ký không thành công", "Không thể hoàn tất thiết lập tài khoản.");
            }

            var roles = new List<string> { RoleConstants.Student };
            var userDto = MapToUserDto(user, roles);

            var accessToken = _jwtTokenService.GenerateAccessToken(userDto, roles);
            var (rawRefreshToken, tokenHash, expiresAt) = _jwtTokenService.GenerateRefreshToken(false);

            var refreshToken = new RefreshToken
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                TokenHash = tokenHash,
                ExpiresAt = expiresAt,
                CreatedByIp = ipAddress,
                IsPersistent = false
            };

            _dbContext.RefreshTokens.Add(refreshToken);
            await RecordAuditAsync(user.Id, user.UserName, "REGISTER_SUCCESS", ipAddress, userAgent, true, "Đăng ký tài khoản mới thành công (vai trò STUDENT).", cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction != null) await transaction.CommitAsync(cancellationToken);

            var loginResponse = new LoginResponseDto
            {
                AccessToken = accessToken,
                ExpiresIn = _jwtSettings.AccessTokenExpirationMinutes * 60,
                TokenType = "Bearer",
                User = userDto,
                RefreshTokenExpiry = expiresAt
            };

            return AuthResultDto.Succeeded(loginResponse, rawRefreshToken, expiresAt);
        }

        if (_dbContext.Database.IsRelational())
        {
            var strategy = _dbContext.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync(ExecuteRegisterAsync);
        }

        return await ExecuteRegisterAsync();
    }

    public async Task<AuthResultDto> RefreshTokenAsync(string rawRefreshToken, string? ipAddress, string? userAgent, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken))
        {
            return AuthResultDto.Failed(400, "Yêu cầu không hợp lệ", "Refresh token không được để trống.");
        }

        var tokenHash = _jwtTokenService.HashToken(rawRefreshToken);
        var existingToken = await _dbContext.RefreshTokens
            .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);

        if (existingToken == null)
        {
            await RecordAuditAsync(null, null, "REFRESH_FAILED_NOT_FOUND", ipAddress, userAgent, false, "Token không tồn tại.", cancellationToken);
            return AuthResultDto.Failed(401, "Token không hợp lệ", "Phiên đăng nhập không tồn tại hoặc đã bị hủy.");
        }

        // Reuse detection: If token was already rotated (ReplacedByTokenHash != null), revoke all sessions.
        // If explicitly revoked without replacement (e.g., logout/admin revocation), reject cleanly without wiping unrelated devices.
        if (existingToken.IsRevoked)
        {
            if (string.IsNullOrWhiteSpace(existingToken.ReplacedByTokenHash))
            {
                await RecordAuditAsync(existingToken.UserId, null, "REFRESH_REVOKED_USED", ipAddress, userAgent, false,
                    "Sử dụng refresh token đã bị thu hồi.", cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                return AuthResultDto.Failed(401, "Token không hợp lệ", "Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.");
            }

            _logger.LogWarning("Phát hiện Token Reuse Attack cho UserId {UserId} từ IP {IpAddress}", existingToken.UserId, ipAddress);

            // Revoke ALL active tokens of this user for security
            var activeTokens = await _dbContext.RefreshTokens
                .Where(rt => rt.UserId == existingToken.UserId && rt.RevokedAt == null && rt.ExpiresAt > DateTime.UtcNow)
                .ToListAsync(cancellationToken);

            foreach (var token in activeTokens)
            {
                token.Revoke(ipAddress, "Thu hồi khẩn cấp do phát hiện Reuse Attack");
            }

            await RecordAuditAsync(existingToken.UserId, null, "REFRESH_REUSE_DETECTED", ipAddress, userAgent, false,
                $"Phát hiện token reuse. Đã thu hồi toàn bộ {activeTokens.Count} phiên đang hoạt động.", cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);

            return AuthResultDto.Failed(401, "Cảnh báo bảo mật", "Phát hiện dấu hiệu tấn công sử dụng lại token. Toàn bộ phiên làm việc của bạn đã bị đăng xuất vì lý do bảo mật.");
        }

        if (existingToken.IsExpired)
        {
            await RecordAuditAsync(existingToken.UserId, null, "REFRESH_EXPIRED", ipAddress, userAgent, false, "Token đã hết hạn.", cancellationToken);
            return AuthResultDto.Failed(401, "Token hết hạn", "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.");
        }

        var user = await _userManager.FindByIdAsync(existingToken.UserId.ToString());
        if (user == null || user.IsDeleted || user.Status != UserStatus.ACTIVE)
        {
            existingToken.Revoke(ipAddress, "Người dùng không còn khả dụng");
            await _dbContext.SaveChangesAsync(cancellationToken);
            return AuthResultDto.Failed(403, "Tài khoản không khả dụng", "Tài khoản người dùng đã bị khóa hoặc không tồn tại.");
        }

        var refreshRoles = await _userManager.GetRolesAsync(user);
        if (!HasExactlyOneSupportedRole(refreshRoles))
        {
            existingToken.Revoke(ipAddress, "Tài khoản có cấu hình vai trò không hợp lệ");
            await _dbContext.SaveChangesAsync(cancellationToken);
            return AuthResultDto.Failed(403, "Tài khoản không khả dụng", "Tài khoản không có vai trò hợp lệ.");
        }

        // Token rotation (atomic claim + issuance inside Serializable transaction on relational DB)
        if (_dbContext.Database.IsRelational())
        {
            var strategy = _dbContext.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync(async () =>
            {
                var (newRawToken, newTokenHash, newExpiresAt) = _jwtTokenService.GenerateRefreshToken(existingToken.IsPersistent);
                var nowUtc = DateTime.UtcNow;
                await using var tx = await _dbContext.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken);

                var claimed = await _dbContext.RefreshTokens
                    .Where(rt => rt.Id == existingToken.Id && rt.RevokedAt == null)
                    .ExecuteUpdateAsync(setters => setters
                        .SetProperty(rt => rt.RevokedAt, nowUtc)
                        .SetProperty(rt => rt.RevokedByIp, ipAddress)
                        .SetProperty(rt => rt.RevocationReason, "Đã xoay vòng token (Rotated)")
                        .SetProperty(rt => rt.ReplacedByTokenHash, newTokenHash)
                        .SetProperty(rt => rt.UpdatedAt, nowUtc),
                        cancellationToken);

                if (claimed == 0)
                {
                    var latestState = await _dbContext.RefreshTokens.AsNoTracking()
                        .Where(rt => rt.Id == existingToken.Id)
                        .Select(rt => new { rt.ReplacedByTokenHash })
                        .FirstOrDefaultAsync(cancellationToken);

                    if (string.IsNullOrWhiteSpace(latestState?.ReplacedByTokenHash))
                    {
                        await RecordAuditAsync(existingToken.UserId, user.UserName, "REFRESH_REVOKED_USED", ipAddress, userAgent, false,
                            "Token đã bị thu hồi đồng thời bởi phiên đăng xuất hoặc quản trị viên.", cancellationToken);
                        await _dbContext.SaveChangesAsync(cancellationToken);
                        await tx.CommitAsync(cancellationToken);
                        return AuthResultDto.Failed(401, "Token không hợp lệ", "Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.");
                    }

                    _logger.LogWarning("Phát hiện concurrent refresh race / reuse cho UserId {UserId} từ IP {IpAddress}", existingToken.UserId, ipAddress);
                    await _dbContext.RefreshTokens
                        .Where(rt => rt.UserId == existingToken.UserId && rt.RevokedAt == null && rt.ExpiresAt > nowUtc)
                        .ExecuteUpdateAsync(setters => setters
                            .SetProperty(rt => rt.RevokedAt, nowUtc)
                            .SetProperty(rt => rt.RevokedByIp, ipAddress)
                            .SetProperty(rt => rt.RevocationReason, "Thu hồi khẩn cấp do phát hiện concurrent reuse")
                            .SetProperty(rt => rt.UpdatedAt, nowUtc),
                            cancellationToken);

                    await RecordAuditAsync(existingToken.UserId, user.UserName, "REFRESH_REUSE_DETECTED", ipAddress, userAgent, false,
                        "Phát hiện concurrent refresh token reuse.", cancellationToken);
                    await _dbContext.SaveChangesAsync(cancellationToken);
                    await tx.CommitAsync(cancellationToken);

                    return AuthResultDto.Failed(401, "Cảnh báo bảo mật", "Phát hiện dấu hiệu tấn công sử dụng lại token. Toàn bộ phiên làm việc của bạn đã bị đăng xuất vì lý do bảo mật.");
                }

                var txRefreshToken = new RefreshToken
                {
                    Id = Guid.NewGuid(),
                    UserId = user.Id,
                    TokenHash = newTokenHash,
                    ExpiresAt = newExpiresAt,
                    CreatedByIp = ipAddress,
                    IsPersistent = existingToken.IsPersistent
                };

                _dbContext.RefreshTokens.Add(txRefreshToken);

                var rolesTx = await _userManager.GetRolesAsync(user);
                var userDtoTx = MapToUserDto(user, rolesTx);
                var accessTokenTx = _jwtTokenService.GenerateAccessToken(userDtoTx, rolesTx);

                await RecordAuditAsync(user.Id, user.UserName, "REFRESH_SUCCESS", ipAddress, userAgent, true, "Gia hạn token thành công.", cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                await tx.CommitAsync(cancellationToken);

                return AuthResultDto.Succeeded(new LoginResponseDto
                {
                    AccessToken = accessTokenTx,
                    ExpiresIn = _jwtSettings.AccessTokenExpirationMinutes * 60,
                    TokenType = "Bearer",
                    User = userDtoTx,
                    RefreshTokenExpiry = newExpiresAt
                }, newRawToken, newExpiresAt);
            });
        }

        var (fallbackRawToken, fallbackTokenHash, fallbackExpiresAt) = _jwtTokenService.GenerateRefreshToken(existingToken.IsPersistent);
        existingToken.Revoke(ipAddress, "Đã xoay vòng token (Rotated)", fallbackTokenHash);

        var newRefreshToken = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            TokenHash = fallbackTokenHash,
            ExpiresAt = fallbackExpiresAt,
            CreatedByIp = ipAddress,
            IsPersistent = existingToken.IsPersistent
        };

        _dbContext.RefreshTokens.Add(newRefreshToken);

        var roles = await _userManager.GetRolesAsync(user);
        var userDto = MapToUserDto(user, roles);
        var accessToken = _jwtTokenService.GenerateAccessToken(userDto, roles);

        await RecordAuditAsync(user.Id, user.UserName, "REFRESH_SUCCESS", ipAddress, userAgent, true, "Gia hạn token thành công.", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);

        var loginResponse = new LoginResponseDto
        {
            AccessToken = accessToken,
            ExpiresIn = _jwtSettings.AccessTokenExpirationMinutes * 60,
            TokenType = "Bearer",
            User = userDto,
            RefreshTokenExpiry = fallbackExpiresAt
        };

        return AuthResultDto.Succeeded(loginResponse, fallbackRawToken, fallbackExpiresAt);
    }

    private static bool HasExactlyOneSupportedRole(IList<string> roles) =>
        roles.Count == 1 && RoleConstants.AllRoles.Contains(roles[0], StringComparer.OrdinalIgnoreCase);

    public async Task<bool> RevokeRefreshTokenAsync(string rawRefreshToken, string? ipAddress, string reason = "User logged out", CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken))
        {
            return false;
        }

        var tokenHash = _jwtTokenService.HashToken(rawRefreshToken);
        var token = await _dbContext.RefreshTokens
            .AsNoTracking()
            .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);

        if (token == null || !token.IsActive)
        {
            return false;
        }

        if (_dbContext.Database.IsRelational())
        {
            var nowUtc = DateTime.UtcNow;
            var revokedCount = await _dbContext.RefreshTokens
                .Where(rt => rt.Id == token.Id && rt.RevokedAt == null && rt.ExpiresAt > nowUtc)
                .ExecuteUpdateAsync(setters => setters
                    .SetProperty(rt => rt.RevokedAt, nowUtc)
                    .SetProperty(rt => rt.RevokedByIp, ipAddress)
                    .SetProperty(rt => rt.RevocationReason, reason)
                    .SetProperty(rt => rt.UpdatedAt, nowUtc),
                    cancellationToken);

            if (revokedCount == 0)
            {
                return false;
            }
        }
        else
        {
            var trackedToken = await _dbContext.RefreshTokens.FirstOrDefaultAsync(rt => rt.Id == token.Id, cancellationToken);
            if (trackedToken == null || !trackedToken.IsActive)
            {
                return false;
            }
            trackedToken.Revoke(ipAddress, reason);
        }

        await RecordAuditAsync(token.UserId, null, "LOGOUT", ipAddress, null, true, reason, cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<UserDto?> GetCurrentUserProfileAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString());
        if (user == null || user.IsDeleted)
        {
            return null;
        }

        var roles = await _userManager.GetRolesAsync(user);
        return MapToUserDto(user, roles);
    }

    public async Task<UserDto?> UpdateCurrentUserProfileAsync(Guid userId, UpdateProfileRequestDto request, CancellationToken cancellationToken = default)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString());
        if (user == null || user.IsDeleted)
        {
            return null;
        }

        user.DisplayName = request.DisplayName.Trim();
        if (request.AvatarUrl != null)
        {
            user.AvatarUrl = request.AvatarUrl.Trim();
        }
        user.UpdatedAt = DateTime.UtcNow;

        var result = await _userManager.UpdateAsync(user);
        if (!result.Succeeded)
        {
            return null;
        }

        var roles = await _userManager.GetRolesAsync(user);
        return MapToUserDto(user, roles);
    }

    public async Task<(bool Success, string Message)> ChangePasswordAsync(Guid userId, ChangePasswordRequestDto request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var user = await _userManager.FindByIdAsync(userId.ToString());
        if (user == null || user.IsDeleted || user.Status != UserStatus.ACTIVE)
            return (false, "Tài khoản không khả dụng.");

        async Task<(bool Success, string Message)> ExecuteChangePasswordAsync()
        {
            await using var transaction = _dbContext.Database.IsRelational()
                ? await _dbContext.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken)
                : null;
            var result = await _userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
            if (!result.Succeeded)
            {
                if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                return (false, "Mật khẩu hiện tại không đúng hoặc mật khẩu mới không đáp ứng chính sách.");
            }

            var stampResult = await _userManager.UpdateSecurityStampAsync(user);
            if (!stampResult.Succeeded)
            {
                if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                return (false, "Không thể thu hồi các phiên đăng nhập hiện tại.");
            }

            var activeTokens = await _dbContext.RefreshTokens
                .Where(t => t.UserId == userId && t.RevokedAt == null && t.ExpiresAt > DateTime.UtcNow)
                .ToListAsync(cancellationToken);
            foreach (var token in activeTokens) token.Revoke(ipAddress, "Mật khẩu đã được thay đổi");
            await RecordAuditAsync(userId, user.UserName, "PASSWORD_CHANGED", ipAddress, null, true, "Người dùng tự đổi mật khẩu.", cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction != null) await transaction.CommitAsync(cancellationToken);
            return (true, "Đổi mật khẩu thành công. Vui lòng đăng nhập lại trên các thiết bị khác.");
        }

        if (_dbContext.Database.IsRelational())
        {
            var strategy = _dbContext.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync(ExecuteChangePasswordAsync);
        }

        return await ExecuteChangePasswordAsync();
    }

    public async Task<(bool Success, string Message)> ForgotPasswordAsync(
        ForgotPasswordRequestDto request,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        // 1. Validate email configuration upfront to fail honestly before user lookup
        try
        {
            _emailSender.ValidateConfiguration();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Cấu hình gửi email đặt lại mật khẩu không hợp lệ: {Message}", ex.Message);
            return (false, "Không thể gửi email đặt lại mật khẩu do dịch vụ thư chưa được cấu hình. Vui lòng liên hệ quản trị viên.");
        }

        var email = request.Email.Trim().ToLowerInvariant();
        var user = await _userManager.FindByEmailAsync(email);

        // Security: Always return generic message to prevent account enumeration
        const string genericMessage = "Nếu địa chỉ email tồn tại trên hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi đến hòm thư của bạn.";

        if (user == null || user.IsDeleted || user.Status != UserStatus.ACTIVE)
        {
            await RecordAuditAsync(null, email, "FORGOT_PASSWORD_REQUEST", ipAddress, null, false, "Yêu cầu cho email không tồn tại hoặc tài khoản không hoạt động.", cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
            return (true, genericMessage);
        }

        var token = await _userManager.GeneratePasswordResetTokenAsync(user);

        await RecordAuditAsync(user.Id, user.UserName, "FORGOT_PASSWORD_REQUEST", ipAddress, null, true, "Đã tạo token đặt lại mật khẩu.", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);

        try
        {
            await _emailSender.SendPasswordResetEmailAsync(user.Email!, token, cancellationToken);
            _logger.LogInformation("Password reset token generated and email dispatched for user {Email}", email);
            return (true, genericMessage);
        }
        catch (OperationCanceledException)
        {
            _logger.LogWarning("Password reset email dispatch was canceled for user {Email}", email);
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi gửi email đặt lại mật khẩu cho {Email}: {Message}", email, ex.Message);
            await RecordAuditAsync(user.Id, user.UserName, "FORGOT_PASSWORD_FAILED", ipAddress, null, false, $"Gửi email thất bại: {ex.Message}", cancellationToken);
            await _dbContext.SaveChangesAsync(CancellationToken.None);
            return (false, "Không thể gửi email đặt lại mật khẩu do lỗi dịch vụ thư. Vui lòng thử lại sau hoặc liên hệ quản trị viên.");
        }
    }

    public async Task<(bool Success, string Message)> ResetPasswordAsync(
        ResetPasswordRequestDto request,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        if (request.NewPassword != request.ConfirmPassword)
        {
            return (false, "Mật khẩu xác nhận không khớp.");
        }

        var email = request.Email.Trim().ToLowerInvariant();
        var user = await _userManager.FindByEmailAsync(email);

        if (user == null || user.IsDeleted || user.Status != UserStatus.ACTIVE)
        {
            return (false, "Yêu cầu đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
        }

        async Task<(bool Success, string Message)> ExecuteResetAsync()
        {
            await using var transaction = _dbContext.Database.IsRelational()
                ? await _dbContext.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken)
                : null;

            IdentityResult result;
            try
            {
                result = await _userManager.ResetPasswordAsync(user, request.Token, request.NewPassword);
            }
            catch (Exception ex)
            {
                if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                _logger.LogWarning(ex, "Token đặt lại mật khẩu không hợp lệ hoặc bị lỗi giải mã cho user {Email}", email);
                await RecordAuditAsync(user.Id, user.UserName, "RESET_PASSWORD_FAILED", ipAddress, null, false, "Token không hợp lệ hoặc bị lỗi giải mã.", cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                return (false, "Mã token không hợp lệ hoặc đã hết hạn. Vui lòng gửi lại yêu cầu.");
            }

            if (!result.Succeeded)
            {
                if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                var firstError = result.Errors.FirstOrDefault()?.Description
                                 ?? "Mã token không hợp lệ hoặc đã hết hạn. Vui lòng gửi lại yêu cầu.";
                await RecordAuditAsync(user.Id, user.UserName, "RESET_PASSWORD_FAILED", ipAddress, null, false, firstError, cancellationToken);
                await _dbContext.SaveChangesAsync(cancellationToken);
                return (false, firstError);
            }

            if (!user.EmailConfirmed)
            {
                user.EmailConfirmed = true;
                user.UpdatedAt = DateTime.UtcNow;
                var confirmResult = await _userManager.UpdateAsync(user);
                if (!confirmResult.Succeeded)
                {
                    if (transaction != null) await transaction.RollbackAsync(cancellationToken);
                    return (false, "Không thể hoàn tất cập nhật trạng thái xác thực tài khoản.");
                }
            }

            // Security: Revoke all existing refresh tokens to invalidate stale sessions across all devices
            var activeRefreshTokens = await _dbContext.RefreshTokens
                .Where(r => r.UserId == user.Id && r.RevokedAt == null)
                .ToListAsync(cancellationToken);

            foreach (var rt in activeRefreshTokens)
            {
                rt.Revoke(ipAddress, "Mật khẩu tài khoản đã được đặt lại");
            }

            await RecordAuditAsync(user.Id, user.UserName, "RESET_PASSWORD_SUCCESS", ipAddress, null, true, "Đặt lại mật khẩu thành công và thu hồi tất cả phiên làm việc cũ.", cancellationToken);
            await _dbContext.SaveChangesAsync(cancellationToken);
            if (transaction != null) await transaction.CommitAsync(cancellationToken);

            return (true, "Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.");
        }

        if (_dbContext.Database.IsRelational())
        {
            var strategy = _dbContext.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync(ExecuteResetAsync);
        }

        return await ExecuteResetAsync();
    }

    private static UserDto MapToUserDto(ApplicationUser user, IEnumerable<string> roles)
    {
        return new UserDto
        {
            Id = user.Id.ToString(),
            Username = user.UserName ?? string.Empty,
            Email = user.Email ?? string.Empty,
            DisplayName = user.DisplayName,
            AvatarUrl = user.AvatarUrl,
            Roles = roles.ToList(),
            Status = user.Status.ToString(),
            SecurityStamp = user.SecurityStamp,
            CreatedAt = user.CreatedAt,
            UpdatedAt = user.UpdatedAt,
            LastLoginAt = user.LastLoginAt
        };
    }

    private async Task RecordAuditAsync(
        Guid? userId,
        string? username,
        string action,
        string? ipAddress,
        string? userAgent,
        bool success,
        string? details,
        CancellationToken cancellationToken)
    {
        try
        {
            var audit = new AuthAuditRecord
            {
                Id = Guid.NewGuid(),
                UserId = userId,
                Username = username,
                Action = action,
                IpAddress = ipAddress,
                UserAgent = userAgent,
                Success = success,
                Details = details,
                CreatedAt = DateTime.UtcNow
            };

            await _dbContext.AuthAuditRecords.AddAsync(audit, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Lỗi khi ghi AuthAuditRecord cho action {Action}", action);
        }
    }
}
