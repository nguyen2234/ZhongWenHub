using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Wallet;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/admin/wallet")]
[Authorize(Policy = PolicyConstants.AdminAccess)]
public class AdminWalletController : BaseApiController
{
    private readonly IWalletService _walletService;

    public AdminWalletController(IWalletService walletService)
    {
        _walletService = walletService;
    }

    [HttpGet("withdrawals")]
    public async Task<IActionResult> GetWithdrawals([FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] string? status = null, CancellationToken cancellationToken = default) => Ok(await _walletService.GetAdminWithdrawalsAsync(page, pageSize, status, cancellationToken));

    [HttpPost("withdrawals/{withdrawalId:guid}/approve")]
    public async Task<IActionResult> ApproveWithdrawal(Guid withdrawalId, [FromBody] ReviewWithdrawalRequestDto dto, CancellationToken cancellationToken)
    {
        if (!TryGetAdminId(out var adminId)) return Unauthorized();
        try { return Ok(await _walletService.ReviewWithdrawalAsync(adminId, withdrawalId, true, dto, cancellationToken)); }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
    }

    [HttpPost("withdrawals/{withdrawalId:guid}/reject")]
    public async Task<IActionResult> RejectWithdrawal(Guid withdrawalId, [FromBody] ReviewWithdrawalRequestDto dto, CancellationToken cancellationToken)
    {
        if (!TryGetAdminId(out var adminId)) return Unauthorized();
        try { return Ok(await _walletService.ReviewWithdrawalAsync(adminId, withdrawalId, false, dto, cancellationToken)); }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
    }

    [HttpPost("withdrawals/{withdrawalId:guid}/complete")]
    public async Task<IActionResult> CompleteWithdrawal(Guid withdrawalId, [FromBody] ReviewWithdrawalRequestDto dto, CancellationToken cancellationToken)
    {
        if (!TryGetAdminId(out var adminId)) return Unauthorized();
        try { return Ok(await _walletService.CompleteWithdrawalAsync(adminId, withdrawalId, dto.PayoutTransactionReference ?? string.Empty, cancellationToken)); }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
    }

    private bool TryGetAdminId(out Guid adminId) => Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub"), out adminId);

    [HttpGet("transactions")]
    [ProducesResponseType(typeof(PagedResponse<AdminWalletTransactionListItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetTransactions(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? search = null,
        [FromQuery] string? transactionType = null,
        [FromQuery] string? status = null,
        [FromQuery] Guid? userId = null,
        [FromQuery] DateTime? from = null,
        [FromQuery] DateTime? to = null,
        CancellationToken cancellationToken = default)
    {
        return Ok(await _walletService.GetAdminTransactionsAsync(
            page, pageSize, search, transactionType, status, userId, from, to, cancellationToken));
    }

    [HttpGet("transactions/{id:guid}")]
    [ProducesResponseType(typeof(AdminWalletTransactionListItemDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetTransactionById(Guid id, CancellationToken cancellationToken)
    {
        var tx = await _walletService.GetAdminTransactionByIdAsync(id, cancellationToken);
        return tx == null ? NotFound(new { message = "Không tìm thấy giao dịch." }) : Ok(tx);
    }

    [HttpGet("reconciliation")]
    [ProducesResponseType(typeof(WalletReconciliationReportDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetReconciliation(
        [FromQuery] Guid? userId = null,
        CancellationToken cancellationToken = default)
    {
        return Ok(await _walletService.GetReconciliationReportAsync(userId, cancellationToken));
    }

    [HttpGet("audit-logs")]
    [ProducesResponseType(typeof(PagedResponse<AdminWalletAuditLogDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetAuditLogs(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? search = null,
        [FromQuery] string? action = null,
        [FromQuery] Guid? targetUserId = null,
        [FromQuery] DateTime? from = null,
        [FromQuery] DateTime? to = null,
        CancellationToken cancellationToken = default)
    {
        return Ok(await _walletService.GetAdminAuditLogsAsync(
            page, pageSize, search, action, targetUserId, from, to, cancellationToken));
    }

    [HttpPost("adjust")]
    [ProducesResponseType(typeof(AdminWalletTransactionListItemDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> AdjustBalance(
        [FromBody] AdminWalletAdjustRequestDto dto,
        CancellationToken cancellationToken)
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!Guid.TryParse(raw, out var adminId)) return Unauthorized();
        try
        {
            var result = await _walletService.AdminAdjustBalanceAsync(adminId, dto, HttpContext.TraceIdentifier, cancellationToken);
            return Ok(result);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
