using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Wallet.SePay;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/payments/sepay/webhook")]
public sealed class SePayWebhookController(ISePayPollingService sePay, IConfiguration configuration) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost]
    public async Task<IActionResult> Receive([FromBody] SePayWebhookRequest request, CancellationToken cancellationToken)
    {
        // This key is independent of the SePay user API token and is configured
        // in the server's secret store and in SePay's webhook security settings.
        var key = configuration["SePay:WebhookApiKey"];
        var header = Request.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(key) || key.Length < 32 || !header.StartsWith("Apikey ", StringComparison.OrdinalIgnoreCase))
            return Unauthorized();
        var actualHash = SHA256.HashData(Encoding.UTF8.GetBytes(header[7..]));
        var expectedHash = SHA256.HashData(Encoding.UTF8.GetBytes(key));
        if (!CryptographicOperations.FixedTimeEquals(actualHash, expectedHash)) return Unauthorized();

        if (request.Id <= 0 || request.TransferAmount <= 0 || string.IsNullOrWhiteSpace(request.AccountNumber)
            || (request.TransferType is null || !request.TransferType.Equals("in", StringComparison.OrdinalIgnoreCase)
                && !request.TransferType.Equals("out", StringComparison.OrdinalIgnoreCase)))
            return BadRequest(new { message = "Dữ liệu giao dịch SePay không hợp lệ." });

        var incoming = request.TransferType.Equals("in", StringComparison.OrdinalIgnoreCase);
        var transaction = new SePayBankTransaction(request.Id, request.Gateway, request.TransactionDate,
            request.AccountNumber, request.Code, request.Content, incoming ? request.TransferAmount : 0m,
            incoming ? 0m : request.TransferAmount, request.ReferenceCode, request.Gateway);
        await sePay.ImportWebhookAsync(transaction, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, new { success = true });
    }
}

public sealed class SePayWebhookRequest
{
    public long Id { get; set; }
    public string? Gateway { get; set; }
    public string? TransactionDate { get; set; }
    public string? AccountNumber { get; set; }
    public string? Code { get; set; }
    public string? Content { get; set; }
    public string? TransferType { get; set; }
    public decimal TransferAmount { get; set; }
    public string? ReferenceCode { get; set; }
}
