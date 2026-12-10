using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public sealed class VietQrReconciliationE2ESeedTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public VietQrReconciliationE2ESeedTests(CustomWebApplicationFactory factory) => _factory = factory;

    [Fact]
    [Trait("Category", "VietQrE2ESeed")]
    public async Task SeedReconciliationOrders_ForRealBackendPlaywrightRun()
    {
        var requestedRunId = Environment.GetEnvironmentVariable("VIETQR_E2E_RUN_ID");
        var runId = string.IsNullOrWhiteSpace(requestedRunId)
            ? Guid.NewGuid().ToString("N")[..16].ToUpperInvariant()
            : requestedRunId.Trim();
        if (!Regex.IsMatch(runId, "^[A-Z0-9]{8,24}$"))
        {
            throw new InvalidOperationException("VIETQR_E2E_RUN_ID must be 8-24 uppercase alphanumeric characters when supplied.");
        }

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var studentId = Guid.NewGuid();
        var email = $"vietqr-reconcile-{runId.ToLowerInvariant()}@zhongwenhub.test";
        db.Users.Add(new ApplicationUser
        {
            Id = studentId,
            Email = email,
            UserName = email,
            EmailConfirmed = true,
            DisplayName = $"VietQR Reconciliation {runId}",
            Status = UserStatus.ACTIVE,
        });

        var now = DateTime.UtcNow;
        var canonicalOrderCode = $"ZWHQRRECON{runId}CAN";
        db.VietQrPaymentOrders.AddRange(
            CreateOrder(canonicalOrderCode, studentId, "PENDING", now.AddMinutes(-5)),
            CreateOrder($"ZWHQRRECON{runId}CNF", studentId, "RECONCILE_DUPLICATE", now.AddMinutes(-4)),
            CreateOrder($"ZWHQRRECON{runId}RFN", studentId, "RECONCILE_DUPLICATE", now.AddMinutes(-3)),
            CreateOrder($"ZWHQRRECON{runId}CNL", studentId, "RECONCILE_DUPLICATE", now.AddMinutes(-2)));
        await db.SaveChangesAsync();

        Console.WriteLine($"Seeded VietQR reconciliation orders for {runId}: {canonicalOrderCode}, ZWHQRRECON{runId}CNF, ZWHQRRECON{runId}RFN, ZWHQRRECON{runId}CNL");
    }

    private static VietQrPaymentOrder CreateOrder(string orderCode, Guid studentId, string status, DateTime createdAt) => new()
    {
        OrderCode = orderCode,
        UserId = studentId,
        TargetType = "VIP_PLAN",
        TargetId = "Premium",
        TargetTitle = "Premium",
        AmountVnd = 199000m,
        Status = status,
        BankCode = "MB",
        BankName = "MB Bank (test)",
        AccountNumber = "0000000000",
        AccountHolder = "ZHONGWENHUB TEST",
        TransferContent = orderCode,
        QrImageUrl = "https://img.vietqr.io/image/MB-0000000000-compact2.png?amount=199000",
        CreatedAt = createdAt,
    };
}
