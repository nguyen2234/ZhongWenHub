using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Subscriptions;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/subscriptions")]
[Authorize]
public class SubscriptionController : BaseApiController
{
    private readonly ISubscriptionService _subscriptionService;

    public SubscriptionController(ISubscriptionService subscriptionService)
    {
        _subscriptionService = subscriptionService;
    }

    private Guid? GetCurrentUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    [HttpGet("plans")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(IReadOnlyList<SubscriptionPlanDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPlans(CancellationToken cancellationToken)
    {
        return Ok(await _subscriptionService.GetPlansAsync(includeInactive: false, cancellationToken));
    }

    [HttpGet("admin/plans")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(IReadOnlyList<SubscriptionPlanDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAdminPlans(CancellationToken cancellationToken)
    {
        return Ok(await _subscriptionService.GetPlansAsync(includeInactive: true, cancellationToken));
    }

    [HttpPut("admin/plans/{planCode}")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(SubscriptionPlanDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateAdminPlan(
        string planCode,
        [FromBody] UpdateAdminSubscriptionPlanDto dto,
        CancellationToken cancellationToken)
    {
        var updated = await _subscriptionService.UpdateAdminPlanAsync(planCode, dto, cancellationToken);
        return Ok(updated);
    }

    [HttpGet("admin/subscribers")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(IReadOnlyList<AdminSubscriberItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAdminSubscribers(CancellationToken cancellationToken)
    {
        return Ok(await _subscriptionService.GetAdminSubscribersAsync(cancellationToken));
    }

    [HttpPost("admin/grant")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(UserSubscriptionSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> GrantAdminSubscription(
        [FromBody] AdminGrantSubscriptionDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _subscriptionService.GrantAdminSubscriptionAsync(dto, cancellationToken);
        return Ok(result);
    }

    [HttpGet("me")]
    [ProducesResponseType(typeof(UserSubscriptionSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetMySubscription(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue)
        {
            return ProblemDetailsResult(StatusCodes.Status401Unauthorized, "Chưa xác thực", "Vui lòng đăng nhập để xem thông tin gói VIP.");
        }

        var summary = await _subscriptionService.GetMySubscriptionAsync(userId.Value, cancellationToken);
        return Ok(summary);
    }

    [HttpPost("upgrade")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    [ProducesResponseType(StatusCodes.Status410Gone)]
    public IActionResult Upgrade([FromBody] UpgradeSubscriptionRequestDto request)
    {
        return ProblemDetailsResult(StatusCodes.Status410Gone, "Luồng thanh toán đã thay đổi",
            "Vui lòng tạo đơn thanh toán VIP qua /api/v1/payments/vietqr/orders.");
    }

    [HttpPost("renew")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    [ProducesResponseType(StatusCodes.Status410Gone)]
    public IActionResult Renew([FromBody] RenewSubscriptionRequestDto request)
    {
        return ProblemDetailsResult(StatusCodes.Status410Gone, "Luồng thanh toán đã thay đổi",
            "Vui lòng tạo đơn thanh toán VIP qua /api/v1/payments/vietqr/orders.");
    }

    [HttpPost("cancel")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    [ProducesResponseType(typeof(UserSubscriptionSummaryDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Cancel(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue)
        {
            return ProblemDetailsResult(StatusCodes.Status401Unauthorized, "Chưa xác thực", "Vui lòng đăng nhập để hủy gia hạn gói VIP.");
        }

        var result = await _subscriptionService.CancelAsync(userId.Value, cancellationToken);
        if (!result.Success)
        {
            return ProblemDetailsResult(result.StatusCode, result.ErrorTitle ?? "Hủy gói thất bại", result.ErrorDetail ?? "Không thể hủy gói.");
        }

        return Ok(result.Subscription);
    }
}
