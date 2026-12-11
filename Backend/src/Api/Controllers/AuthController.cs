using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.Formats;
using SixLabors.ImageSharp.Formats.Jpeg;
using SixLabors.ImageSharp.Formats.Png;
using SixLabors.ImageSharp.Formats.Webp;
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

    [HttpPost("me/avatar")]
    [Authorize]
    [Consumes("multipart/form-data")]
    [ProducesResponseType(typeof(UserDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UploadAvatar(IFormFile? file, CancellationToken cancellationToken)
    {
        var userId = _currentUserService.UserId;
        if (!userId.HasValue)
        {
            return ProblemDetailsResult(StatusCodes.Status401Unauthorized, "Chưa xác thực", "Không thể xác định danh tính người dùng.");
        }

        if (file == null || file.Length == 0)
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Tệp không hợp lệ", "Vui lòng chọn ảnh đại diện.");
        }

        const long maxAvatarBytes = 2 * 1024 * 1024;
        if (file.Length > maxAvatarBytes)
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Ảnh quá lớn", "Kích thước ảnh đại diện tối đa là 2 MB.");
        }

        var ext = Path.GetExtension(file.FileName)?.ToLowerInvariant();
        if (ext is not (".jpg" or ".jpeg" or ".png" or ".webp"))
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Định dạng không hỗ trợ", "Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.");
        }

        var contentType = (file.ContentType ?? string.Empty).ToLowerInvariant();
        if (contentType is not ("image/jpeg" or "image/png" or "image/webp"))
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "MIME không hợp lệ", "Content-Type của ảnh không hợp lệ.");
        }

        const int maxWidth = 4096;
        const int maxHeight = 4096;
        const long maxPixels = 16_777_216;

        await using var memoryStream = new MemoryStream();
        await file.CopyToAsync(memoryStream, cancellationToken);
        memoryStream.Position = 0;

        ImageInfo? imageInfo;
        IImageFormat? detectedFormat;
        try
        {
            detectedFormat = await Image.DetectFormatAsync(memoryStream, cancellationToken);
            memoryStream.Position = 0;
            imageInfo = await Image.IdentifyAsync(memoryStream, cancellationToken);
        }
        catch (Exception)
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Nội dung tệp không hợp lệ", "Không thể nhận diện định dạng ảnh hợp lệ.");
        }

        if (imageInfo == null || detectedFormat == null || !IsFormatMatchingExtensionAndMime(detectedFormat, ext, contentType))
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Nội dung tệp không hợp lệ", "Định dạng ảnh thực tế không khớp với phần mở rộng hoặc Content-Type.");
        }

        if (imageInfo.Width <= 0 || imageInfo.Height <= 0
            || imageInfo.Width > maxWidth || imageInfo.Height > maxHeight
            || (long)imageInfo.Width * imageInfo.Height > maxPixels)
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Kích thước ảnh vượt giới hạn", "Ảnh đại diện không được vượt quá 4096x4096 pixel.");
        }

        memoryStream.Position = 0;
        try
        {
            using var decodedImage = await Image.LoadAsync(memoryStream, cancellationToken);
        }
        catch (Exception)
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Ảnh bị lỗi", "Không thể giải mã tệp ảnh. Vui lòng chọn ảnh hợp lệ.");
        }

        var current = await _authService.GetCurrentUserProfileAsync(userId.Value, cancellationToken);
        if (current == null)
        {
            return ProblemDetailsResult(StatusCodes.Status404NotFound, "Không tìm thấy", "Thông tin tài khoản không tồn tại.");
        }

        var userFolder = userId.Value.ToString("N");
        var safeDir = Path.GetFullPath(Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", "uploads", "avatars", userFolder));
        Directory.CreateDirectory(safeDir);
        var fileName = $"{Guid.NewGuid():N}{ext}";
        var fullPath = Path.GetFullPath(Path.Combine(safeDir, fileName));
        if (!fullPath.StartsWith(safeDir + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
        {
            return ProblemDetailsResult(StatusCodes.Status400BadRequest, "Đường dẫn không hợp lệ", "Đường dẫn lưu ảnh không hợp lệ.");
        }

        memoryStream.Position = 0;
        await using (var fs = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            await memoryStream.CopyToAsync(fs, cancellationToken);
        }

        var avatarUrl = $"/uploads/avatars/{userFolder}/{fileName}";
        object updated;
        try
        {
            updated = await _authService.UpdateCurrentUserProfileAsync(userId.Value, new UpdateProfileRequestDto
            {
                DisplayName = current.DisplayName,
                AvatarUrl = avatarUrl
            }, cancellationToken);
        }
        catch
        {
            TryDeleteFileSafe(fullPath, safeDir);
            throw;
        }

        if (!string.IsNullOrWhiteSpace(current.AvatarUrl))
        {
            var expectedPrefix = $"/uploads/avatars/{userFolder}/";
            if (current.AvatarUrl.StartsWith(expectedPrefix, StringComparison.OrdinalIgnoreCase))
            {
                var oldFileName = Path.GetFileName(current.AvatarUrl);
                if (!string.IsNullOrWhiteSpace(oldFileName))
                {
                    var oldFullPath = Path.GetFullPath(Path.Combine(safeDir, oldFileName));
                    if (!string.Equals(oldFullPath, fullPath, StringComparison.OrdinalIgnoreCase))
                    {
                        TryDeleteFileSafe(oldFullPath, safeDir);
                    }
                }
            }
        }

        return Ok(updated);
    }

    private static bool IsFormatMatchingExtensionAndMime(IImageFormat format, string ext, string contentType)
    {
        if (format is JpegFormat)
        {
            return ext is ".jpg" or ".jpeg" && contentType == "image/jpeg";
        }
        if (format is PngFormat)
        {
            return ext == ".png" && contentType == "image/png";
        }
        if (format is WebpFormat)
        {
            return ext == ".webp" && contentType == "image/webp";
        }
        return false;
    }

    private static void TryDeleteFileSafe(string targetPath, string allowedDir)
    {
        try
        {
            var fullTarget = Path.GetFullPath(targetPath);
            var fullAllowed = Path.GetFullPath(allowedDir);
            if (!fullTarget.StartsWith(fullAllowed + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
            if (System.IO.File.Exists(fullTarget))
            {
                System.IO.File.Delete(fullTarget);
            }
        }
        catch
        {
            // Best-effort cleanup
        }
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
