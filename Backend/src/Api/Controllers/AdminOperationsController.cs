using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Admin;
using ZhongWenHub.Business.Admin.DTOs;
using ZhongWenHub.Data.Constants;
using System.Security.Claims;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/admin/operations")]
[Authorize(Roles = RoleConstants.Admin)]
public class AdminOperationsController : BaseApiController
{
    private readonly IAdminOperationsService _operationsService;

    public AdminOperationsController(IAdminOperationsService operationsService)
    {
        _operationsService = operationsService;
    }

    [HttpGet("support-requests")]
    public async Task<IActionResult> GetSupportRequests([FromQuery] string? status, [FromQuery] string? search, CancellationToken cancellationToken)
        => Ok(await _operationsService.GetAdminSupportRequestsAsync(status, search, cancellationToken));

    [HttpPost("support-requests/{id:guid}/response")]
    public async Task<IActionResult> SendSupportResponse(Guid id, [FromBody] ZhongWenHub.Business.Support.SendAdminSupportResponseDto dto, CancellationToken cancellationToken)
    {
        var rawId = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!Guid.TryParse(rawId, out var adminId)) return Unauthorized();
        var name = User.FindFirstValue("displayName") ?? User.Identity?.Name ?? "Admin";
        try { return Ok(await _operationsService.SendAdminSupportResponseAsync(id, adminId, name, dto, cancellationToken)); }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return StatusCode(503, new { message = ex.Message }); }
        catch (System.Net.Mail.SmtpException ex) { return StatusCode(502, new { message = "Không gửi được email phản hồi. Có thể thử gửi lại." }); }
    }

    [HttpPost("support-requests/{id:guid}/close")]
    public async Task<IActionResult> CloseSupportRequest(Guid id, CancellationToken cancellationToken)
    {
        try { return Ok(await _operationsService.CloseAdminSupportRequestAsync(id, cancellationToken)); }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
    }

    [HttpGet("ai-stats")]
    [ProducesResponseType(typeof(AdminAIOperationsStatsDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAIOperationsStats(CancellationToken cancellationToken)
    {
        var result = await _operationsService.GetAIOperationsStatsAsync(cancellationToken);
        return Ok(result);
    }

    [HttpGet("analytics")]
    [ProducesResponseType(typeof(AdminAnalyticsReportDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetAnalyticsReport([FromQuery] string range = "30d", CancellationToken cancellationToken = default)
    {
        var result = await _operationsService.GetAnalyticsReportAsync(range, cancellationToken);
        return Ok(result);
    }

    [HttpGet("settings")]
    [ProducesResponseType(typeof(AdminSystemSettingsDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetSystemSettings(CancellationToken cancellationToken)
    {
        var result = await _operationsService.GetSystemSettingsAsync(cancellationToken);
        return Ok(result);
    }

    [HttpPut("settings")]
    [ProducesResponseType(typeof(AdminSystemSettingsDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> UpdateSystemSettings([FromBody] AdminSystemSettingsDto dto, CancellationToken cancellationToken)
    {
        if (dto == null)
        {
            return BadRequest(new { message = "Dữ liệu cấu hình không hợp lệ." });
        }

        if (dto.Require2FA)
        {
            return BadRequest(new { message = "Chính sách xác thực hai yếu tố (Require2FA) chưa được hệ thống hỗ trợ. Vui lòng tắt tùy chọn này." });
        }

        if (dto.IsMaintenanceMode)
        {
            return BadRequest(new { message = "Chế độ bảo trì (IsMaintenanceMode) hiện chưa được hỗ trợ kích hoạt động từ giao diện web để đảm bảo an toàn vận hành hạ tầng." });
        }

        if (dto.MaxLoginAttempts != 5)
        {
            return BadRequest(new { message = "Số lần đăng nhập tối đa (MaxLoginAttempts) hiện đang được cố định ở mức 5 lần theo chính sách ASP.NET Core Identity và chưa hỗ trợ thay đổi động từ web." });
        }

        if (dto.SessionTimeoutMinutes != 60)
        {
            return BadRequest(new { message = "Thời gian phiên làm việc (SessionTimeoutMinutes) hiện đang được cố định ở mức 60 phút theo chính sách bảo mật JWT và chưa hỗ trợ thay đổi động từ web." });
        }

        var allowedLanguages = new[] { "vi-VN", "zh-CN", "en-US" };
        if (!allowedLanguages.Contains(dto.DefaultLanguage))
        {
            return BadRequest(new { message = $"Ngôn ngữ mặc định '{dto.DefaultLanguage}' chưa được hỗ trợ. Các ngôn ngữ hợp lệ: vi-VN, zh-CN, en-US." });
        }

        try
        {
            var result = await _operationsService.UpdateSystemSettingsAsync(dto, cancellationToken);
            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("ai-config")]
    [ProducesResponseType(typeof(AdminAiProviderConfigDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAiProviderConfig(CancellationToken cancellationToken)
    {
        return Ok(await _operationsService.GetAiProviderConfigAsync(cancellationToken));
    }

    [HttpPut("ai-config")]
    [ProducesResponseType(typeof(AdminAiProviderConfigDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> UpdateAiProviderConfig([FromBody] UpdateAdminAiProviderConfigDto dto, CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _operationsService.UpdateAiProviderConfigAsync(dto, cancellationToken));
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("ai-config/test")]
    [ProducesResponseType(typeof(TestAiConnectionResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> TestAiProviderConnection([FromBody] TestAiConnectionRequestDto dto, CancellationToken cancellationToken)
    {
        if (dto == null) return BadRequest(new { message = "Dữ liệu kiểm tra kết nối không hợp lệ." });
        var result = await _operationsService.TestAiProviderConnectionAsync(dto, cancellationToken);
        return Ok(result);
    }

    [HttpPost("ai-config/verify-and-save")]
    [ProducesResponseType(typeof(VerifyAndSaveAiConfigResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(VerifyAndSaveAiConfigResultDto), StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> VerifyAndSaveAiProviderConfig([FromBody] UpdateAdminAiProviderConfigDto dto, CancellationToken cancellationToken)
    {
        if (dto == null) return BadRequest(new { message = "Dữ liệu cấu hình AI không hợp lệ." });
        try
        {
            var result = await _operationsService.VerifyAndSaveAiProviderConfigAsync(dto, cancellationToken);
            if (!result.Saved)
            {
                return BadRequest(result);
            }
            return Ok(result);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("teaching-packages")]
    [ProducesResponseType(typeof(List<AdminTeachingPackageOversightDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetTeachingPackages(CancellationToken cancellationToken)
    {
        return Ok(await _operationsService.GetAdminTeachingPackagesAsync(cancellationToken));
    }

    [HttpPatch("teaching-packages/{packageId:guid}/status")]
    [ProducesResponseType(typeof(AdminTeachingPackageOversightDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateTeachingPackageStatus(
        Guid packageId,
        [FromBody] UpdateAdminTeachingPackageStatusDto dto,
        CancellationToken cancellationToken)
    {
        try
        {
            var updated = await _operationsService.UpdateAdminTeachingPackageStatusAsync(packageId, dto?.Status ?? string.Empty, cancellationToken);
            if (updated == null) return NotFound(new { message = "Không tìm thấy gói dạy học." });
            return Ok(updated);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("teaching-packages/{packageId:guid}/approve")]
    [ProducesResponseType(typeof(AdminTeachingPackageOversightDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ApproveTeachingPackage(
        Guid packageId,
        CancellationToken cancellationToken)
    {
        try
        {
            var raw = User.FindFirstValue(System.Security.Claims.ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
            if (!Guid.TryParse(raw, out var adminId))
            {
                return Unauthorized(new { message = "Không xác định được Admin." });
            }

            var updated = await _operationsService.ApproveTeachingPackageAsync(packageId, adminId, cancellationToken);
            if (updated == null) return NotFound(new { message = "Không tìm thấy gói dạy học." });
            return Ok(updated);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("teaching-packages/{packageId:guid}/reject")]
    [ProducesResponseType(typeof(AdminTeachingPackageOversightDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RejectTeachingPackage(
        Guid packageId,
        [FromBody] RejectAdminTeachingPackageDto dto,
        CancellationToken cancellationToken)
    {
        try
        {
            var raw = User.FindFirstValue(System.Security.Claims.ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
            if (!Guid.TryParse(raw, out var adminId))
            {
                return Unauthorized(new { message = "Không xác định được Admin." });
            }

            var updated = await _operationsService.RejectTeachingPackageAsync(packageId, adminId, dto?.Reason ?? string.Empty, cancellationToken);
            if (updated == null) return NotFound(new { message = "Không tìm thấy gói dạy học." });
            return Ok(updated);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
