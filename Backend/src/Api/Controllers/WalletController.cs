using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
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
    private readonly IConfiguration _configuration;

    public WalletController(IWalletService walletService, IConfiguration configuration)
    {
        _walletService = walletService;
        _configuration = configuration;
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
    public async Task<IActionResult> CreateDepositRequest(
        [FromBody] CreateDepositRequestDto dto,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null) return Unauthorized();
        var result = await _walletService.CreateDepositRequestAsync(userId.Value, dto, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, result);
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
        var expectedSecret = _configuration["PaymentProvider:WebhookSecret"] ?? _configuration["PaymentProvider__WebhookSecret"];
        if (string.IsNullOrWhiteSpace(expectedSecret))
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new
            {
                message = "Payment provider webhook chưa được cấu hình trên máy chủ.",
                code = "PAYMENT_PROVIDER_NOT_CONFIGURED"
            });
        }

        var provided = Request.Headers["X-Webhook-Secret"].FirstOrDefault() ?? string.Empty;
        var a = Encoding.UTF8.GetBytes(expectedSecret);
        var b = Encoding.UTF8.GetBytes(provided);
        if (a.Length != b.Length || !CryptographicOperations.FixedTimeEquals(a, b))
        {
            return Unauthorized(new { message = "Webhook signature không hợp lệ." });
        }

        var updated = await _walletService.ConfirmDepositPaymentAsync(dto, cancellationToken);
        return Ok(updated);
    }
}
