using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Wallet.SePay;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/admin/payments/sepay")]
[Authorize(Policy = PolicyConstants.AdminAccess)]
public sealed class AdminSePayController(ISePayPollingService sePay) : BaseApiController
{
    [HttpGet("transactions")]
    public Task<ZhongWenHub.Business.Common.DTOs.PagedResponse<SePayTransactionAdminDto>> Transactions([FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] string? matchStatus = null, CancellationToken cancellationToken = default) => sePay.GetAdminTransactionsAsync(page, pageSize, matchStatus, cancellationToken);

    [HttpPost("transactions/{providerTransactionId}/confirm-order/{orderId:guid}")]
    public async Task<IActionResult> ConfirmOrder(string providerTransactionId, Guid orderId, CancellationToken cancellationToken)
    {
        try
        {
            var transaction = await sePay.GetAdminTransactionsAsync(1, 100, null, cancellationToken);
            var matched = transaction.Items.FirstOrDefault(x => x.ProviderTransactionId == providerTransactionId && x.VietQrPaymentOrderId == orderId && x.MatchStatus == "MATCHED");
            if (matched is null) return NotFound(new { message = "Không tìm thấy giao dịch SePay đã khớp với đơn." });
            var rawId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? User.FindFirst("sub")?.Value;
            if (!Guid.TryParse(rawId, out var adminId)) return Unauthorized();
            return Ok(await HttpContext.RequestServices.GetRequiredService<ZhongWenHub.Business.Wallet.IVietQrPaymentService>().ConfirmOrderAsync(adminId, orderId, new ZhongWenHub.Business.Wallet.ReviewVietQrOrderDto { BankTransactionReference = providerTransactionId, ConfirmedAmountVnd = matched.AmountVnd, AdminNote = "Confirmed from matched SePay transaction." }, cancellationToken));
        }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
    }

    [HttpGet("config")]
    public Task<SePayAdminConfigDto> Get(CancellationToken cancellationToken) => sePay.GetAdminConfigAsync(cancellationToken);

    [HttpPut("config")]
    public async Task<IActionResult> Update([FromBody] UpdateSePayAdminConfigDto dto, CancellationToken cancellationToken)
    {
        var rawId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? User.FindFirst("sub")?.Value;
        if (!Guid.TryParse(rawId, out var adminId)) return Unauthorized();
        try { return Ok(await sePay.UpdateAdminConfigAsync(adminId, dto, cancellationToken)); }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
    }
}
