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
    public Task<ZhongWenHub.Business.Common.DTOs.PagedResponse<SePayTransactionAdminDto>> Transactions([FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] string? matchStatus = null, [FromQuery] string? search = null, CancellationToken cancellationToken = default) => sePay.GetAdminTransactionsAsync(page, pageSize, matchStatus, search, cancellationToken);

    [HttpPost("transactions/{providerTransactionId}/confirm-order/{orderId:guid}")]
    public IActionResult ConfirmOrder(string providerTransactionId, Guid orderId) => Conflict(new { message = "SePay matched payments are automatically fulfilled. Admin approval is reserved for withdrawal requests; use the anomaly reconciliation queue for exceptions." });

    [HttpGet("config")]
    public Task<SePayAdminConfigDto> Get(CancellationToken cancellationToken) => sePay.GetAdminConfigAsync(cancellationToken);

    [HttpPost("config/validate-token")]
    public async Task<IActionResult> ValidateToken([FromBody] ValidateSePayTokenRequestDto dto, CancellationToken cancellationToken)
    {
        try { return Ok(await sePay.ValidateApiTokenAsync(dto.ApiToken, cancellationToken)); }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return StatusCode(StatusCodes.Status502BadGateway, new { message = ex.Message }); }
        catch (HttpRequestException) { return StatusCode(StatusCodes.Status502BadGateway, new { message = "Không thể kết nối SePay. Vui lòng thử lại sau." }); }
        catch (System.Text.Json.JsonException) { return StatusCode(StatusCodes.Status502BadGateway, new { message = "SePay trả dữ liệu không hợp lệ. Vui lòng thử lại sau." }); }
        catch (FormatException) { return BadRequest(new { message = "Định dạng API Token SePay không hợp lệ." }); }
    }

    [HttpPut("config")]
    public async Task<IActionResult> Update([FromBody] UpdateSePayAdminConfigDto dto, CancellationToken cancellationToken)
    {
        var rawId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? User.FindFirst("sub")?.Value;
        if (!Guid.TryParse(rawId, out var adminId)) return Unauthorized();
        try { return Ok(await sePay.UpdateAdminConfigAsync(adminId, dto, cancellationToken)); }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return StatusCode(StatusCodes.Status502BadGateway, new { message = ex.Message }); }
        catch (HttpRequestException) { return StatusCode(StatusCodes.Status502BadGateway, new { message = "Không thể kết nối SePay. Vui lòng thử lại sau." }); }
        catch (System.Text.Json.JsonException) { return StatusCode(StatusCodes.Status502BadGateway, new { message = "SePay trả dữ liệu không hợp lệ. Vui lòng thử lại sau." }); }
        catch (FormatException) { return BadRequest(new { message = "Định dạng API Token SePay không hợp lệ." }); }
    }

    [HttpDelete("config")]
    public async Task<IActionResult> Disconnect(CancellationToken cancellationToken)
    {
        var rawId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? User.FindFirst("sub")?.Value;
        if (!Guid.TryParse(rawId, out var adminId)) return Unauthorized();
        return Ok(await sePay.DisconnectAsync(adminId, cancellationToken));
    }
}
