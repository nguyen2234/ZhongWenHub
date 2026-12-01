using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Notifications;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/notifications")]
[Authorize]
public class NotificationsController : BaseApiController
{
    private readonly INotificationService _notificationService;

    public NotificationsController(INotificationService notificationService)
    {
        _notificationService = notificationService;
    }

    private Guid? GetCurrentUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    [HttpGet]
    public async Task<IActionResult> GetMyNotifications(
        [FromQuery] bool unreadOnly = false,
        [FromQuery] int limit = 30,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _notificationService.GetMyNotificationsAsync(userId.Value, unreadOnly, limit, cancellationToken));
    }

    [HttpPost("{id:guid}/read")]
    public async Task<IActionResult> MarkAsRead(Guid id, CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        var updated = await _notificationService.MarkAsReadAsync(userId.Value, id, cancellationToken);
        if (!updated) return ProblemDetailsResult(404, "Không tìm thấy", "Không tìm thấy thông báo.");
        return NoContent();
    }

    [HttpPost("read-all")]
    public async Task<IActionResult> MarkAllAsRead(CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        var count = await _notificationService.MarkAllAsReadAsync(userId.Value, cancellationToken);
        return Ok(new { markedCount = count });
    }
}
