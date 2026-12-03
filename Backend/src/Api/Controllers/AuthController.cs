using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ZhongWenHub.Business.Authentication;
using ZhongWenHub.Business.Authentication.DTOs;
using ZhongWenHub.Business.Users;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/auth")]
public class AuthController : BaseApiController
{
    private const string RefreshTokenCookieKey = "refreshToken";
    private readonly IAuthService _authService;
    private readonly ICurrentUserService _currentUserService;
    private readonly ILogger<AuthController> _logger;

    public AuthController(
        IAuthService _authService,
        ICurrentUserService currentUserService,
        ILogger<AuthController> logger)
    {
        this._authService = _authService;
        _currentUserService = currentUserService;
        _logger = logger;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("LoginRateLimit")]
    [ProducesResponseType(typeof(LoginResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Login([FromBody] LoginRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState
                .Where(x => x.Value?.Errors.Count > 0)
                .ToDictionary(
                    kvp => kvp.Key,
                    kvp => kvp.Value!.Errors.Select(e => e.ErrorMessage).ToArray()
                );

            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ", "Vui lòng kiểm tra lại thông tin đăng nhập.", errors);
        }

        var ipAddress = GetClientIpAddress();
        var userAgent = Request.Headers.UserAgent.ToString();

        var result = await _authService.LoginAsync(request, ipAddress, userAgent, cancellationToken);

        if (!result.Success)
        {
            return ProblemDetailsResult(result.StatusCode, result.ErrorTitle ?? "Lỗi đăng nhập", result.ErrorDetail ?? "Không thể hoàn tất đăng nhập.", result.ValidationErrors);
        }

        if (!string.IsNullOrEmpty(result.RawRefreshToken) && result.RefreshTokenExpiresAt.HasValue)
        {
            SetRefreshTokenCookie(result.RawRefreshToken, result.RefreshTokenExpiresAt.Value);
        }

        return Ok(result.LoginResponse);
    }

    [HttpPost("register")]
    [AllowAnonymous]
    [EnableRateLimiting("LoginRateLimit")]
    [ProducesResponseType(typeof(LoginResponseDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Register([FromBody] RegisterRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState
                .Where(x => x.Value?.Errors.Count > 0)
                .ToDictionary(
                    kvp => kvp.Key,
                    kvp => kvp.Value!.Errors.Select(e => e.ErrorMessage).ToArray()
                );

            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ", "Vui lòng kiểm tra lại thông tin đăng ký.", errors);
        }

        var ipAddress = GetClientIpAddress();
        var userAgent = Request.Headers.UserAgent.ToString();

        var result = await _authService.RegisterAsync(request, ipAddress, userAgent, cancellationToken);

        if (!result.Success)
        {
            return ProblemDetailsResult(result.StatusCode, result.ErrorTitle ?? "Lỗi đăng ký", result.ErrorDetail ?? "Không thể hoàn tất đăng ký.", result.ValidationErrors);
        }

        if (!string.IsNullOrEmpty(result.RawRefreshToken) && result.RefreshTokenExpiresAt.HasValue)
        {
            SetRefreshTokenCookie(result.RawRefreshToken, result.RefreshTokenExpiresAt.Value);
        }

        return StatusCode(StatusCodes.Status201Created, result.LoginResponse);
    }

    [HttpPost("refresh")]
    [HttpPost("refresh-token")]
    [AllowAnonymous]
    [EnableRateLimiting("LoginRateLimit")]
    [ProducesResponseType(typeof(LoginResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> RefreshToken([FromBody] RefreshTokenRequestDto? bodyRequest, CancellationToken cancellationToken)
    {
        var rawToken = Request.Cookies[RefreshTokenCookieKey] ?? bodyRequest?.RefreshToken;

        if (string.IsNullOrWhiteSpace(rawToken))
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Thiếu thông tin xác thực", "Không tìm thấy refresh token trong cookie hoặc payload.");
        }

        var ipAddress = GetClientIpAddress();
        var userAgent = Request.Headers.UserAgent.ToString();

        var result = await _authService.RefreshTokenAsync(rawToken, ipAddress, userAgent, cancellationToken);

        if (!result.Success)
        {
            // Clear invalid or compromised cookie
            ClearRefreshTokenCookie();
            return ProblemDetailsResult(result.StatusCode, result.ErrorTitle ?? "Lỗi xác thực", result.ErrorDetail ?? "Không thể gia hạn phiên đăng nhập.");
        }

        if (!string.IsNullOrEmpty(result.RawRefreshToken) && result.RefreshTokenExpiresAt.HasValue)
        {
            SetRefreshTokenCookie(result.RawRefreshToken, result.RefreshTokenExpiresAt.Value);
        }

        return Ok(result.LoginResponse);
    }

    [HttpPost("logout")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> Logout([FromBody] RefreshTokenRequestDto? bodyRequest, CancellationToken cancellationToken)
    {
        var rawToken = Request.Cookies[RefreshTokenCookieKey] ?? bodyRequest?.RefreshToken;
        var ipAddress = GetClientIpAddress();

        if (!string.IsNullOrWhiteSpace(rawToken))
        {
            await _authService.RevokeRefreshTokenAsync(rawToken, ipAddress, "Đăng xuất bởi người dùng", cancellationToken);
        }

        ClearRefreshTokenCookie();

        return Ok(new { message = "Đăng xuất thành công." });
    }

    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType(typeof(UserDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetCurrentUser(CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (!userId.HasValue)
        {
            return ProblemDetailsResult(StatusCodes.Status401Unauthorized, "Chưa xác thực", "Không thể xác định danh tính người dùng.");
        }

        var user = await _authService.GetCurrentUserProfileAsync(userId.Value, cancellationToken);
        if (user == null)
        {
            return ProblemDetailsResult(StatusCodes.Status404NotFound, "Không tìm thấy", "Thông tin tài khoản không tồn tại trên hệ thống.");
        }

        return Ok(user);
    }

    [HttpPut("me")]
    [Authorize]
    [ProducesResponseType(typeof(UserDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateCurrentUser([FromBody] UpdateProfileRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState
                .Where(x => x.Value?.Errors.Count > 0)
                .ToDictionary(
                    kvp => kvp.Key,
                    kvp => kvp.Value!.Errors.Select(e => e.ErrorMessage).ToArray()
                );

            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ", "Vui lòng kiểm tra lại thông tin hồ sơ.", errors);
        }

        var userId = _currentUserService.UserId;
        if (!userId.HasValue)
        {
            return ProblemDetailsResult(StatusCodes.Status401Unauthorized, "Chưa xác thực", "Không thể xác định danh tính người dùng.");
        }

        var updatedUser = await _authService.UpdateCurrentUserProfileAsync(userId.Value, request, cancellationToken);
        if (updatedUser == null)
        {
            return ProblemDetailsResult(StatusCodes.Status404NotFound, "Không tìm thấy", "Thông tin tài khoản không tồn tại trên hệ thống.");
        }

        return Ok(updatedUser);
    }

    [HttpPost("change-password")]
    [Authorize]
    [EnableRateLimiting("auth-strict")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid) return ProblemDetailsResult(400, "Dữ liệu không hợp lệ", "Vui lòng kiểm tra lại mật khẩu.");
        var userId = _currentUserService.UserId;
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không thể xác định người dùng.");
        var result = await _authService.ChangePasswordAsync(userId.Value, request, GetClientIpAddress(), cancellationToken);
        return result.Success ? Ok(new { message = result.Message }) : ProblemDetailsResult(400, "Đổi mật khẩu thất bại", result.Message);
    }

    [HttpPost("forgot-password")]
    [AllowAnonymous]
    [EnableRateLimiting("LoginRateLimit")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState
                .Where(x => x.Value?.Errors.Count > 0)
                .ToDictionary(
                    kvp => kvp.Key,
                    kvp => kvp.Value!.Errors.Select(e => e.ErrorMessage).ToArray()
                );

            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ", "Vui lòng kiểm tra lại thông tin yêu cầu.", errors);
        }

        var ip = GetClientIpAddress();
        var (success, message) = await _authService.ForgotPasswordAsync(request, ip, cancellationToken);

        if (!success)
        {
            return ProblemDetailsResult(StatusCodes.Status503ServiceUnavailable, "Gửi email thất bại", message);
        }

        return Ok(new
        {
            success,
            message
        });
    }

    [HttpPost("reset-password")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-strict")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequestDto request, CancellationToken cancellationToken)
    {
        if (!ModelState.IsValid)
        {
            var errors = ModelState
                .Where(x => x.Value?.Errors.Count > 0)
                .ToDictionary(
                    kvp => kvp.Key,
                    kvp => kvp.Value!.Errors.Select(e => e.ErrorMessage).ToArray()
                );

            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Dữ liệu không hợp lệ", "Vui lòng kiểm tra lại thông tin đặt lại mật khẩu.", errors);
        }

        var ip = GetClientIpAddress();
        var (success, message) = await _authService.ResetPasswordAsync(request, ip, cancellationToken);

        if (!success)
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Đặt lại mật khẩu thất bại", message);
        }

        return Ok(new
        {
            success = true,
            message
        });
    }

    private void SetRefreshTokenCookie(string token, DateTime expiresAt)
    {
        var cookieOptions = new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Expires = expiresAt,
            Path = "/api/v1/auth"
        };

        Response.Cookies.Append(RefreshTokenCookieKey, token, cookieOptions);
    }

    private void ClearRefreshTokenCookie()
    {
        Response.Cookies.Delete(RefreshTokenCookieKey, new CookieOptions
        {
            HttpOnly = true,
            Secure = Request.IsHttps,
            SameSite = SameSiteMode.Lax,
            Path = "/api/v1/auth"
        });
    }

    private string? GetClientIpAddress()
    {
        // Rely strictly on RemoteIpAddress resolved by ASP.NET Core ForwardedHeadersMiddleware
        // so untrusted clients cannot spoof X-Forwarded-For for audit attribution.
        return HttpContext.Connection.RemoteIpAddress?.ToString();
    }
}
