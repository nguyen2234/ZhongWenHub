using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Wallet;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/wallet")]
[Authorize]
public class WalletController : BaseApiController
{
    private readonly IWalletService _walletService;
    private readonly IReadOnlyList<IPaymentProviderAdapter> _adapters;

    public WalletController(
        IWalletService walletService,
        IEnumerable<IPaymentProviderAdapter>? adapters = null)
    {
        _walletService = walletService;
        _adapters = adapters?.ToList() ?? [];
    }

    private Guid? GetCurrentUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    [HttpGet("me")]
    [ProducesResponseType(typeof(StudentWalletSummaryDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMyWallet(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        return Ok(await _walletService.GetMyWalletSummaryAsync(userId.Value, cancellationToken));
    }

    [HttpGet("me/transactions")]
    [ProducesResponseType(typeof(PagedResponse<WalletTransactionItemDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMyTransactions(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? transactionType = null,
        [FromQuery] string? status = null,
        [FromQuery] DateTime? from = null,
        [FromQuery] DateTime? to = null,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        return Ok(await _walletService.GetMyTransactionsAsync(
            userId.Value, page, pageSize, transactionType, status, from, to, cancellationToken));
    }

    [HttpGet("me/transactions/{transactionId:guid}")]
    [ProducesResponseType(typeof(WalletTransactionDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetMyTransactionDetail(Guid transactionId, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        var item = await _walletService.GetMyTransactionByIdAsync(userId.Value, transactionId, cancellationToken);
        return item == null ? NotFound(new { message = "Không tìm thấy giao dịch." }) : Ok(item);
    }

    [HttpGet("me/subscriptions")]
    [ProducesResponseType(typeof(StudentVipHistoryDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetMyVipHistory(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        return Ok(await _walletService.GetMyVipHistoryAsync(userId.Value, cancellationToken));
    }

    [HttpPost("me/deposits")]
    [ProducesResponseType(typeof(DepositRequestResultDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> CreateDepositRequest(
        [FromBody] CreateDepositRequestDto dto,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        try
        {
            var result = await _walletService.CreateDepositRequestAsync(userId.Value, dto, cancellationToken);
            return StatusCode(StatusCodes.Status201Created, result);
        }
        catch (PaymentProviderUnavailableException ex)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new
            {
                message = ex.Message,
                code = "PAYMENT_PROVIDER_NOT_CONFIGURED"
            });
        }
        catch (IdempotencyConflictException ex)
        {
            return Conflict(new { message = ex.Message, code = "IDEMPOTENCY_CONFLICT" });
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("me/withdrawals")]
    public async Task<IActionResult> GetMyWithdrawals(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId(); return userId is null ? Unauthorized() : Ok(await _walletService.GetMyWithdrawalsAsync(userId.Value, cancellationToken));
    }

    [HttpPost("me/withdrawals")]
    public async Task<IActionResult> CreateWithdrawal([FromBody] CreateWithdrawalRequestDto dto, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId(); if (userId is null) return Unauthorized();
        try { return StatusCode(StatusCodes.Status201Created, await _walletService.CreateWithdrawalAsync(userId.Value, dto, cancellationToken)); }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
    }

    [HttpPost("payments/webhook")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(WalletTransactionDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> HandlePaymentWebhook(
        [FromBody] PaymentWebhookConfirmationDto dto,
        CancellationToken cancellationToken)
    {
        var adapter = _adapters.FirstOrDefault(a =>
            a.IsReady() && string.Equals(a.ProviderName, dto.PaymentProvider, StringComparison.OrdinalIgnoreCase));

        if (adapter == null)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new
            {
                message = "Payment provider adapter chưa được cấu hình hoặc chưa sẵn sàng.",
                code = "PAYMENT_PROVIDER_NOT_CONFIGURED"
            });
        }

        var headers = Request.Headers.ToDictionary(
            k => k.Key,
            v => v.Value.ToString(),
            StringComparer.OrdinalIgnoreCase);

        if (!adapter.VerifyWebhook(dto.RawPayloadJson ?? string.Empty, headers, dto))
        {
            return Unauthorized(new { message = "Webhook signature không hợp lệ." });
        }

        var updated = await _walletService.ConfirmDepositPaymentAsync(dto, HttpContext.TraceIdentifier, cancellationToken);
        return Ok(updated);
    }
}
