using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Wallet;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("")]
public class VietQrPaymentsController : BaseApiController
{
    private readonly IVietQrPaymentService _vietQrService;

    public VietQrPaymentsController(IVietQrPaymentService vietQrService)
    {
        _vietQrService = vietQrService;
    }

    private Guid? GetCurrentUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    // ==========================================
    // STUDENT ENDPOINTS
    // ==========================================

    [HttpGet("api/v1/payments/vietqr/bank-config")]
    [Authorize]
    [ProducesResponseType(typeof(VietQrBankConfigDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetPublicBankConfig(CancellationToken cancellationToken)
    {
        return Ok(await _vietQrService.GetBankConfigAsync(cancellationToken));
    }

    [HttpPost("api/v1/payments/vietqr/orders")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    [ProducesResponseType(typeof(VietQrOrderDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateOrder(
        [FromBody] CreateVietQrOrderRequestDto dto,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        try
        {
            var created = await _vietQrService.CreateOrderAsync(userId.Value, dto, cancellationToken);
            return CreatedAtAction(nameof(GetMyOrderById), new { orderId = created.Id }, created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("api/v1/payments/vietqr/orders/{orderId:guid}/mark-transferred")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    [ProducesResponseType(typeof(VietQrOrderDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> MarkTransferred(
        Guid orderId,
        [FromBody] SubmitVietQrTransferProofDto? dto,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        try
        {
            var updated = await _vietQrService.MarkTransferredAsync(userId.Value, orderId, dto ?? new SubmitVietQrTransferProofDto(), cancellationToken);
            return Ok(updated);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("api/v1/payments/vietqr/orders/me")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    [ProducesResponseType(typeof(PagedResponse<VietQrOrderDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMyOrders(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? status = null,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        return Ok(await _vietQrService.GetMyOrdersAsync(userId.Value, page, pageSize, status, cancellationToken));
    }

    [HttpPost("api/v1/payments/vietqr/orders/{orderId:guid}/cancel")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    [ProducesResponseType(typeof(VietQrOrderDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> CancelOrder(Guid orderId, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        try { return Ok(await _vietQrService.CancelOrderAsync(userId.Value, orderId, cancellationToken)); }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
    }

    [HttpGet("api/v1/payments/vietqr/orders/me/{orderId:guid}")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    [ProducesResponseType(typeof(VietQrOrderDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetMyOrderById(Guid orderId, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();

        var order = await _vietQrService.GetMyOrderByIdAsync(userId.Value, orderId, cancellationToken);
        return order == null ? NotFound(new { message = "Không tìm thấy đơn thanh toán." }) : Ok(order);
    }

    // ==========================================
    // ADMIN ENDPOINTS
    // ==========================================

    [HttpGet("api/v1/admin/payments/vietqr/bank-config")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(VietQrBankConfigDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAdminBankConfig(CancellationToken cancellationToken)
    {
        return Ok(await _vietQrService.GetBankConfigAsync(cancellationToken));
    }

    [HttpPut("api/v1/admin/payments/vietqr/bank-config")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(VietQrBankConfigDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> UpdateAdminBankConfig(
        [FromBody] UpdateVietQrBankConfigDto dto,
        CancellationToken cancellationToken)
    {
        var adminId = GetCurrentUserId();
        if (adminId == null) return Unauthorized();

        return Ok(await _vietQrService.UpdateBankConfigAsync(adminId.Value, dto, cancellationToken));
    }

    [HttpGet("api/v1/admin/payments/vietqr/orders")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(PagedResponse<VietQrOrderDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAdminOrders(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? status = null,
        [FromQuery] string? targetType = null,
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        return Ok(await _vietQrService.GetAdminOrdersAsync(page, pageSize, status, targetType, search, cancellationToken));
    }

    [HttpGet("api/v1/admin/payments/vietqr/orders/{orderId:guid}")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(VietQrOrderDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetAdminOrderById(Guid orderId, CancellationToken cancellationToken)
    {
        var order = await _vietQrService.GetAdminOrderByIdAsync(orderId, cancellationToken);
        return order == null ? NotFound(new { message = "Không tìm thấy đơn thanh toán." }) : Ok(order);
    }

    [HttpPost("api/v1/admin/payments/vietqr/orders/{orderId:guid}/confirm")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(VietQrOrderDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ConfirmOrder(
        Guid orderId,
        [FromBody] ReviewVietQrOrderDto? dto,
        CancellationToken cancellationToken)
    {
        var adminId = GetCurrentUserId();
        if (adminId == null) return Unauthorized();

        try
        {
            return Ok(await _vietQrService.ConfirmOrderAsync(adminId.Value, orderId, dto ?? new ReviewVietQrOrderDto(), cancellationToken));
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpPost("api/v1/admin/payments/vietqr/orders/{orderId:guid}/reject")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(VietQrOrderDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RejectOrder(
        Guid orderId,
        [FromBody] ReviewVietQrOrderDto? dto,
        CancellationToken cancellationToken)
    {
        var adminId = GetCurrentUserId();
        if (adminId == null) return Unauthorized();

        try
        {
            return Ok(await _vietQrService.RejectOrderAsync(adminId.Value, orderId, dto ?? new ReviewVietQrOrderDto(), cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpPost("api/v1/admin/payments/vietqr/orders/{orderId:guid}/refund")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(VietQrOrderDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> MarkRefunded(
        Guid orderId,
        [FromBody] RefundVietQrOrderDto dto,
        CancellationToken cancellationToken)
    {
        var adminId = GetCurrentUserId();
        if (adminId == null) return Unauthorized();

        try
        {
            return Ok(await _vietQrService.MarkRefundedAsync(adminId.Value, orderId, dto, cancellationToken));
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpPost("api/v1/admin/payments/vietqr/orders/{orderId:guid}/reconcile-cancel")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(VietQrOrderDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ReconcileDuplicateCancel(
        Guid orderId,
        [FromBody] ReviewVietQrOrderDto dto,
        CancellationToken cancellationToken)
    {
        var adminId = GetCurrentUserId();
        if (adminId == null) return Unauthorized();

        try
        {
            return Ok(await _vietQrService.ReconcileDuplicateCancelAsync(adminId.Value, orderId, dto, cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpPost("api/v1/admin/payments/vietqr/orders/{orderId:guid}/reconcile-refund-required")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(VietQrOrderDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ReconcileDuplicateToRefundRequired(
        Guid orderId,
        [FromBody] ReviewVietQrOrderDto dto,
        CancellationToken cancellationToken)
    {
        var adminId = GetCurrentUserId();
        if (adminId == null) return Unauthorized();

        try
        {
            return Ok(await _vietQrService.ReconcileDuplicateToRefundRequiredAsync(adminId.Value, orderId, dto, cancellationToken));
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpGet("api/v1/admin/payments/vietqr/revenue")]
    [Authorize(Policy = PolicyConstants.AdminAccess)]
    [ProducesResponseType(typeof(VietQrRevenueSummaryDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAdminRevenue(CancellationToken cancellationToken)
    {
        return Ok(await _vietQrService.GetAdminRevenueSummaryAsync(cancellationToken));
    }

    // ==========================================
    // TEACHER ENDPOINTS
    // ==========================================

    [HttpGet("api/v1/teacher/payments/vietqr/orders")]
    [Authorize(Policy = PolicyConstants.TeacherAccess)]
    [ProducesResponseType(typeof(PagedResponse<VietQrOrderDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetTeacherOrders(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? status = null,
        CancellationToken cancellationToken = default)
    {
        var teacherId = GetCurrentUserId();
        if (teacherId == null) return Unauthorized();

        return Ok(await _vietQrService.GetTeacherPackageOrdersAsync(teacherId.Value, page, pageSize, status, cancellationToken));
    }

    [HttpGet("api/v1/teacher/payments/vietqr/revenue")]
    [Authorize(Policy = PolicyConstants.TeacherAccess)]
    [ProducesResponseType(typeof(VietQrRevenueSummaryDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetTeacherRevenue(CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (teacherId == null) return Unauthorized();

        return Ok(await _vietQrService.GetTeacherRevenueSummaryAsync(teacherId.Value, cancellationToken));
    }
}
