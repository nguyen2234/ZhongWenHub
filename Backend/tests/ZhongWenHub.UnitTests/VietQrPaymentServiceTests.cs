using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Subscriptions;
using ZhongWenHub.Business.Wallet;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;
using ZhongWenHub.Business.Wallet.SePay;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;

namespace ZhongWenHub.UnitTests;

public class VietQrPaymentServiceTests
{
    [Fact]
    public void SePayTransaction_ParsesOfficialClassicApiFieldsAndStringId()
    {
        const string payload = "{\"id\":\"4921642486\",\"transaction_date\":\"2026-12-14 10:11:12\",\"account_number\":\"0123456789\",\"amount_in\":\"150000\",\"amount_out\":\"0\",\"transaction_content\":\"ZWHQR20261214ABCDEF01\",\"reference_number\":\"FT-001\",\"bank_brand_name\":\"MB Bank\"}";
        var parsed = JsonSerializer.Deserialize<SePayBankTransaction>(payload, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(parsed);
        Assert.Equal(4921642486L, parsed.Id);
        Assert.Equal("0123456789", parsed.AccountNumber);
        Assert.Equal("ZWHQR20261214ABCDEF01", parsed.Content);
        Assert.Equal("FT-001", parsed.ReferenceNumber);
        Assert.Equal("IN", parsed.TransferType);
        Assert.Equal(150000m, parsed.TransferAmount);
    }

    [Fact]
    public void SePayTransaction_DetectsOutgoingAmountAsOutgoing()
    {
        var parsed = JsonSerializer.Deserialize<SePayBankTransaction>("{\"id\":7,\"amount_in\":0,\"amount_out\":25000}", new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(parsed);
        Assert.Equal("OUT", parsed.TransferType);
        Assert.Equal(25000m, parsed.TransferAmount);
    }

    private class FakeSubscriptionService : ISubscriptionService
    {
        public IReadOnlyList<SubscriptionPlanDto> GetPlans() => new List<SubscriptionPlanDto>
        {
            new SubscriptionPlanDto("Premium", "Gói Premium", "VIP", 199000m, 100, 10, true, true, true, Array.Empty<string>(), 1, true),
        };

        public Task<IReadOnlyList<SubscriptionPlanDto>> GetPlansAsync(bool includeInactive = false, CancellationToken cancellationToken = default) =>
            Task.FromResult<IReadOnlyList<SubscriptionPlanDto>>(new List<SubscriptionPlanDto>
            {
                new SubscriptionPlanDto("Premium", "Gói Premium", "VIP", 199000m, 100, 10, true, true, true, Array.Empty<string>(), 1, true),
            });

        public Task<SubscriptionPlanDto> UpdateAdminPlanAsync(string planCode, UpdateAdminSubscriptionPlanDto dto, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<UserSubscriptionSummaryDto> GetMySubscriptionAsync(Guid userId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<SubscriptionEntitlementsDto> GetEntitlementsAsync(Guid userId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<SubscriptionActionResultDto> UpgradeAsync(Guid userId, UpgradeSubscriptionRequestDto request, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<SubscriptionActionResultDto> RenewAsync(Guid userId, RenewSubscriptionRequestDto request, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<SubscriptionActionResultDto> CancelAsync(Guid userId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<AdminSubscriberItemDto>> GetAdminSubscribersAsync(CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<UserSubscriptionSummaryDto> GrantAdminSubscriptionAsync(AdminGrantSubscriptionDto dto, CancellationToken cancellationToken = default) => throw new NotImplementedException();
    }

    private sealed class FakeSePayTransactionClient(params SePayBankTransaction[] transactions) : ISePayTransactionClient
    {
        public Task<SePayTransactionPage> GetTransactionsAsync(string? cursor, CancellationToken cancellationToken = default) =>
            Task.FromResult(new SePayTransactionPage(
                transactions.Where(x => !long.TryParse(cursor, out var cursorId) || x.Id > cursorId).ToArray(),
                transactions.Length == 0 ? cursor : transactions.Max(x => x.Id).ToString()));
    }

    private static ApplicationDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new ApplicationDbContext(options);
    }

    private static SePayPollingService CreateSePayPollingService(ApplicationDbContext db, params SePayBankTransaction[] transactions)
    {
        var options = new TestOptionsMonitor<SePayOptions>(new SePayOptions
        {
            PollingEnabled = true, LivePollingAuthorized = true, ApiToken = "synthetic-test-token", BankCode = "MB", BankName = "MB Bank",
            AccountNumber = "0123456789", AccountHolder = "ZHONGWENHUB",
        });
        return new SePayPollingService(db, new FakeSePayTransactionClient(transactions), options,
            DataProtectionProvider.Create("ZhongWenHub.SePay.Tests"), new FakeSubscriptionService());
    }

    private static VietQrPaymentService CreateOrders(ApplicationDbContext db) =>
        new(db, new FakeSubscriptionService(), CreateSePayPollingService(db));

    [Theory]
    [InlineData(1)]
    [InlineData(100000000)]
    public async Task WalletTopup_AcceptsWholeVndWithinLimits(int amount)
    {
        using var db = CreateDb();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, UserName = "topup-test", Email = "topup@test.local" });
        await db.SaveChangesAsync();
        var order = await CreateOrders(db).CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto
        {
            TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = amount,
        });
        Assert.Equal(amount, order.AmountVnd);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(100000001)]
    public async Task WalletTopup_RejectsAmountsOutsideLimits(int amount)
    {
        using var db = CreateDb();
        await Assert.ThrowsAsync<ArgumentException>(() => CreateOrders(db).CreateOrderAsync(Guid.NewGuid(),
            new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = amount }));
    }

    [Fact]
    public async Task OrderReadback_LabelsSqlUtcTimestampsForBrowser()
    {
        using var db = CreateDb();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, UserName = "utc-test", Email = "utc@test.local" });
        var createdAt = new DateTime(2026, 12, 15, 2, 0, 0, DateTimeKind.Unspecified);
        var order = new VietQrPaymentOrder
        {
            UserId = studentId, OrderCode = "ZWHQRUTC001", TargetType = "VIP_PLAN", TargetId = "Premium",
            CreatedAt = createdAt, ExpiresAt = createdAt.AddMinutes(30), Status = "PENDING",
        };
        db.VietQrPaymentOrders.Add(order);
        await db.SaveChangesAsync();

        var result = await CreateOrders(db).GetMyOrderByIdAsync(studentId, order.Id);
        Assert.NotNull(result);
        Assert.Equal(DateTimeKind.Utc, result.CreatedAt.Kind);
        Assert.Equal(DateTimeKind.Utc, result.ExpiresAt!.Value.Kind);
        Assert.Equal(createdAt.AddMinutes(30).Ticks, result.ExpiresAt.Value.Ticks);
        Assert.EndsWith("Z", JsonSerializer.Serialize(result.ExpiresAt).Trim('"'));
    }

    [Fact]
    public async Task SePayConfig_CannotEnablePollingWithoutDeploymentAuthorization()
    {
        using var db = CreateDb();
        var options = new TestOptionsMonitor<SePayOptions>(new SePayOptions());
        var service = new SePayPollingService(db, new FakeSePayTransactionClient([]), options,
            DataProtectionProvider.Create("ZhongWenHub.SePay.Authorization.Tests"), new FakeSubscriptionService());

        var exception = await Assert.ThrowsAsync<ArgumentException>(() => service.UpdateAdminConfigAsync(Guid.NewGuid(), new UpdateSePayAdminConfigDto
        {
            BaseUrl = "https://my.sepay.vn", PollingEnabled = true,
        }));

        Assert.Contains("LivePollingAuthorized", exception.Message);
        Assert.Empty(await db.SystemSettings.ToListAsync());
    }

    [Fact]
    public async Task SePayPolling_DoesNotImportWhenDeploymentAuthorizationIsAbsent()
    {
        using var db = CreateDb();
        var options = new TestOptionsMonitor<SePayOptions>(new SePayOptions
        {
            PollingEnabled = true, ApiToken = "synthetic-test-token",
            BankCode = "MB", AccountNumber = "0123456789"
        });
        var service = new SePayPollingService(db, new FakeSePayTransactionClient(
            new SePayBankTransaction(101, "MB", "2026-12-14 10:11:12", "0123456789", null, "TEST", 100000m, 0m, "REF", "MB")),
            options, DataProtectionProvider.Create("ZhongWenHub.SePay.Authorization.Tests"), new FakeSubscriptionService());

        await service.PollOnceAsync();
        Assert.Empty(await db.SePayTransactions.ToListAsync());
        Assert.False((await service.GetAdminConfigAsync()).LivePollingAuthorized);
    }

    private sealed class TestOptionsMonitor<T>(T value) : Microsoft.Extensions.Options.IOptionsMonitor<T>
    {
        public T CurrentValue => value;
        public T Get(string? name) => value;
        public IDisposable? OnChange(Action<T, string?> listener) => null;
    }

    [Theory]
    [InlineData(0, "CONFIRMED", 10000)]
    [InlineData(-1, "REFUND_REQUIRED", 0)]
    public async Task WalletTopup_MinutePrecision_OnlyAcceptsCreationMinute(int minuteOffset, string expectedStatus, int expectedBalance)
    {
        using var db = CreateDb();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "minute@test.local", UserName = "minute@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 0m, Currency = "VND" });
        await db.SaveChangesAsync();
        var order = await CreateOrders(db).CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 10000m });
        var entity = await db.VietQrPaymentOrders.SingleAsync();
        var minute = DateTime.UtcNow.AddMinutes(-2);
        minute = new DateTime(minute.Ticks - minute.Ticks % TimeSpan.TicksPerMinute, DateTimeKind.Utc);
        entity.CreatedAt = minute.AddSeconds(32);
        await db.SaveChangesAsync();
        var polling = CreateSePayPollingService(db, new SePayBankTransaction(9011, "MB", minute.AddMinutes(minuteOffset).AddHours(7).ToString("yyyy-MM-dd HH:mm:ss"), "0123456789", null, order.OrderCode, 10000m, 0m, "TEST-MINUTE", "MB"));
        await polling.PollOnceAsync();
        await polling.PollOnceAsync();
        Assert.Equal(expectedStatus, entity.Status);
        Assert.Equal((decimal)expectedBalance, (await db.UserWallets.SingleAsync()).Balance);
        Assert.Equal(expectedBalance > 0 ? 1 : 0, await db.WalletTransactions.CountAsync());
    }

    [Fact]
    public async Task WalletTopup_RequiresMatchingAmount_AndCreditsOnce()
    {
        using var db = CreateDb();
        var studentId = Guid.NewGuid();
        var adminId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "topup@test.local", UserName = "topup@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 50000m, Currency = "VND" });
        await db.SaveChangesAsync();
        var service = CreateOrders(db);
        var request = new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 100000m };
        var order = await service.CreateOrderAsync(studentId, request);
        Assert.Equal(order.Id, (await service.CreateOrderAsync(studentId, request)).Id);
        request.AmountVnd = 200000m;
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.CreateOrderAsync(studentId, request));
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.MarkTransferredAsync(Guid.NewGuid(), order.Id, new SubmitVietQrTransferProofDto()));
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.MarkTransferredAsync(studentId, order.Id, new SubmitVietQrTransferProofDto()));
        Assert.Equal(50000m, (await db.UserWallets.SingleAsync()).Balance);
        var polling = CreateSePayPollingService(db, new SePayBankTransaction(1001, "MB", DateTime.UtcNow.AddHours(7).AddSeconds(2).ToString("yyyy-MM-dd HH:mm:ss"), "0123456789", null, order.OrderCode, 100000m, 0m, "TEST-TOPUP", "MB"));
        await polling.PollOnceAsync();
        var confirmed = await db.VietQrPaymentOrders.SingleAsync(x => x.Id == order.Id);
        Assert.Equal("CONFIRMED", confirmed.Status);
        var ledger = await db.WalletTransactions.SingleAsync();
        Assert.Equal(100000m, ledger.Amount);
        Assert.Equal(50000m, ledger.BalanceBefore);
        Assert.Equal(150000m, ledger.BalanceAfter);
        Assert.Equal(0m, (await service.GetAdminRevenueSummaryAsync()).TotalConfirmedRevenueVnd);
        await polling.PollOnceAsync();
        Assert.Equal(150000m, (await db.UserWallets.SingleAsync()).Balance);
        Assert.Equal(1, await db.WalletTransactions.CountAsync());
    }

    [Fact]
    public async Task VipOrder_FullFlow_ActivatesVip_RecordsLedgerZeroAmount_AndBlocksDuplicateConfirm()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();

        db.Users.Add(new ApplicationUser { Id = studentId, Email = "stu@test.local", UserName = "stu@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 50000m, Currency = "VND" });
        await db.SaveChangesAsync();

        var service = CreateOrders(db);

        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto
        {
            TargetType = "VIP_PLAN",
            TargetId = "Premium",
        });

        Assert.Equal(199000m, order.AmountVnd);
        Assert.Equal("PENDING", order.Status);
        Assert.Contains("amount=199000", order.QrImageUrl);

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.MarkTransferredAsync(studentId, order.Id, new SubmitVietQrTransferProofDto { StudentNote = "Đã CK" }));
        var polling = CreateSePayPollingService(db, new SePayBankTransaction(1002, "MB", DateTime.UtcNow.AddHours(7).AddSeconds(2).ToString("yyyy-MM-dd HH:mm:ss"), "0123456789", null, order.OrderCode, 199000m, 0m, "FT-UNIT-001", "MB"));
        await polling.PollOnceAsync();
        var confirmed = await db.VietQrPaymentOrders.SingleAsync(x => x.Id == order.Id);
        Assert.Equal("CONFIRMED", confirmed.Status);
        Assert.Equal("1002", confirmed.BankTransactionReference);
        Assert.NotNull(confirmed.WalletTransactionId);
        await polling.PollOnceAsync();
        Assert.Equal(1, await db.WalletTransactions.CountAsync(t => t.UserId == studentId && t.TransactionType == "VIETQR_VIP_PAYMENT"));

        // Wallet balance untouched (no double charge), ledger entry recorded with Amount = 0
        var wallet = await db.UserWallets.FirstAsync(w => w.UserId == studentId);
        Assert.Equal(50000m, wallet.Balance);
        var ledger = await db.WalletTransactions.FirstAsync(t => t.Id == confirmed.WalletTransactionId);
        Assert.Equal(0m, ledger.Amount);
        Assert.Equal("VIETQR_VIP_PAYMENT", ledger.TransactionType);

        // VIP activated
        var sub = await db.UserSubscriptions.FirstOrDefaultAsync(s => s.UserId == studentId && s.Status == "Active");
        Assert.NotNull(sub);
        Assert.Equal("Premium", sub!.Plan);

        // The provider transaction is consumed once; a replay cannot fulfill another order.
        var order2 = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        var replayPolling = CreateSePayPollingService(db, new SePayBankTransaction(1002, "MB", DateTime.UtcNow.AddHours(7).AddSeconds(2).ToString("yyyy-MM-dd HH:mm:ss"), "0123456789", null, order2.OrderCode, 199000m, 0m, "FT-UNIT-001", "MB"));
        await replayPolling.PollOnceAsync();
        Assert.Equal("PENDING", (await db.VietQrPaymentOrders.SingleAsync(x => x.Id == order2.Id)).Status);
        Assert.Equal(1, await db.WalletTransactions.CountAsync(t => t.UserId == studentId && t.TransactionType == "VIETQR_VIP_PAYMENT"));

        // Replaying a provider transaction already consumed by the first order cannot
        // fulfill another order or create a second financial ledger entry.
        Assert.Equal(1, await db.WalletTransactions.CountAsync(t => t.UserId == studentId && t.TransactionType == "VIETQR_VIP_PAYMENT"));
    }

    [Fact]
    public async Task DuplicateSePayTransfer_IsFlaggedWithoutReversingFirstFulfillmentOrRevenue()
    {
        using var db = CreateDb();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "duplicate-transfer@test.local", UserName = "duplicate-transfer@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 10000m, Currency = "VND" });
        await db.SaveChangesAsync();

        var service = CreateOrders(db);
        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        var at = DateTime.UtcNow.AddHours(7).AddSeconds(2).ToString("yyyy-MM-dd HH:mm:ss");
        var polling = CreateSePayPollingService(db,
            new SePayBankTransaction(1101, "MB", at, "0123456789", null, order.OrderCode, 199000m, 0m, "FT-FIRST", "MB"),
            new SePayBankTransaction(1102, "MB", at, "0123456789", null, order.OrderCode, 199000m, 0m, "FT-SECOND", "MB"));

        await polling.PollOnceAsync();

        var persistedOrder = await db.VietQrPaymentOrders.SingleAsync(x => x.Id == order.Id);
        Assert.Equal("CONFIRMED", persistedOrder.Status);
        Assert.Equal(199000m, (await service.GetAdminRevenueSummaryAsync()).TotalConfirmedRevenueVnd);
        Assert.Contains("1102", persistedOrder.AdminNote);
        var imported = await db.SePayTransactions.OrderBy(x => x.ProviderTransactionId).ToListAsync();
        Assert.Equal(new[] { "MATCHED", "DUPLICATE" }, imported.Select(x => x.MatchStatus));
        Assert.All(imported, x => Assert.Equal(order.Id, x.VietQrPaymentOrderId));
        Assert.Equal(1, await db.WalletTransactions.CountAsync(x => x.UserId == studentId && x.TransactionType == "VIETQR_VIP_PAYMENT"));
        Assert.Equal(1, await db.UserSubscriptions.CountAsync(x => x.UserId == studentId && x.Status == "Active"));
        Assert.Equal(10000m, (await db.UserWallets.SingleAsync(x => x.UserId == studentId)).Balance);
    }

    [Fact]
    public async Task ExpiredTopup_IsFlaggedAndNeverCreditsWallet()
    {
        using var db = CreateDb();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "late-topup@test.local", UserName = "late-topup@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 70000m, Currency = "VND" });
        await db.SaveChangesAsync();
        var service = CreateOrders(db);
        var requestId = Guid.NewGuid();
        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = requestId.ToString(), AmountVnd = 100000m });
        var expiredOrder = await db.VietQrPaymentOrders.SingleAsync(x => x.Id == order.Id);
        expiredOrder.ExpiresAt = DateTime.UtcNow.AddMinutes(-10);
        expiredOrder.CreatedAt = DateTime.UtcNow.AddMinutes(-40);
        expiredOrder.Status = "EXPIRED";
        await db.SaveChangesAsync();
        var date = DateTimeOffset.UtcNow.AddMinutes(-5).ToString("O");
        var polling = CreateSePayPollingService(db, new SePayBankTransaction(1201, "MB", date, "0123456789", null, order.TransferContent, 100000m, 0m, "FT-LATE-TOPUP", "MB"));

        await polling.PollOnceAsync();

        Assert.Equal("REFUND_REQUIRED", (await db.VietQrPaymentOrders.SingleAsync(x => x.Id == order.Id)).Status);
        Assert.Equal("LATE_PAYMENT_REVIEW", (await db.SePayTransactions.SingleAsync()).MatchStatus);
        Assert.Equal(70000m, (await db.UserWallets.SingleAsync(x => x.UserId == studentId)).Balance);
        Assert.Empty(await db.WalletTransactions.Where(x => x.UserId == studentId && x.TransactionType == "VIETQR_TOPUP").ToListAsync());
    }

    [Fact]
    public async Task ExpiredTopup_PaidBeforeExpiry_IsAutomaticallyCreditedOnceWhenImportedLate()
    {
        using var db = CreateDb();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "delayed-topup@test.local", UserName = "delayed-topup@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 70000m, Currency = "VND" });
        await db.SaveChangesAsync();
        var service = CreateOrders(db);
        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 100000m });
        var expiredOrder = await db.VietQrPaymentOrders.SingleAsync(x => x.Id == order.Id);
        expiredOrder.ExpiresAt = DateTime.UtcNow.AddMinutes(-10);
        expiredOrder.CreatedAt = DateTime.UtcNow.AddMinutes(-40);
        expiredOrder.Status = "EXPIRED";
        await db.SaveChangesAsync();
        var paidBeforeExpiry = new DateTimeOffset(expiredOrder.ExpiresAt!.Value, TimeSpan.Zero).AddMinutes(-1).ToOffset(TimeSpan.FromHours(7)).ToString("yyyy-MM-dd HH:mm:ss");
        var bankTransaction = new SePayBankTransaction(1202, "MB", paidBeforeExpiry, "0123456789", null, order.TransferContent, 100000m, 0m, "FT-ON-TIME-DELAYED-TOPUP", "MB");
        var polling = CreateSePayPollingService(db, bankTransaction);

        await polling.PollOnceAsync();
        await polling.PollOnceAsync();

        Assert.Equal("CONFIRMED", (await db.VietQrPaymentOrders.SingleAsync(x => x.Id == order.Id)).Status);
        Assert.Equal("MATCHED", (await db.SePayTransactions.SingleAsync()).MatchStatus);
        Assert.Equal(170000m, (await db.UserWallets.SingleAsync(x => x.UserId == studentId)).Balance);
        Assert.Single(await db.WalletTransactions.Where(x => x.UserId == studentId && x.TransactionType == "VIETQR_TOPUP").ToListAsync());
    }

    [Fact]
    public async Task VipDuplicateOrder_RequiresRefund_WhileLaterRenewalExtendsSubscription()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "vip-renewal@test.local", UserName = "vip-renewal@test.local", DisplayName = "VIP Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 250000m, Currency = "VND" });
        await db.SaveChangesAsync();

        var service = CreateOrders(db);

        var firstOrder = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        Assert.Equal("CONFIRMED", (await service.ConfirmOrderAsync(adminId, firstOrder.Id,
            new ReviewVietQrOrderDto { BankTransactionReference = "FT-VIP-FIRST" })).Status);

        var subscription = await db.UserSubscriptions.SingleAsync(s => s.UserId == studentId && s.Status == "Active");
        var firstEndDate = subscription.EndDate;
        var ledgerCountAfterFirst = await db.WalletTransactions.CountAsync(t => t.UserId == studentId);

        var legacyDuplicate = new VietQrPaymentOrder
        {
            OrderCode = "ZWHQRVIPDUP01", UserId = studentId, TargetType = "VIP_PLAN", TargetId = "Premium",
            TargetTitle = "Gói Premium", AmountVnd = 199000m, Status = "RECONCILE_DUPLICATE",
            BankCode = "MB", BankName = "MB Bank", AccountNumber = "0123456789", AccountHolder = "ZHONGWENHUB",
            TransferContent = "ZWHQRVIPDUP01", QrImageUrl = "https://img.vietqr.io/test.png",
            CreatedAt = subscription.StartDate.AddSeconds(-1),
        };
        db.VietQrPaymentOrders.Add(legacyDuplicate);
        await db.SaveChangesAsync();
        // ApplicationDbContext intentionally stamps CreatedAt for newly added BaseEntity
        // instances. Set the historical timestamp after insertion to model a legacy order.
        legacyDuplicate.CreatedAt = subscription.StartDate.AddSeconds(-1);
        await db.SaveChangesAsync();

        var duplicateResult = await service.ConfirmOrderAsync(adminId, legacyDuplicate.Id,
            new ReviewVietQrOrderDto { BankTransactionReference = "FT-VIP-DUPLICATE" });
        Assert.Equal("REFUND_REQUIRED", duplicateResult.Status);
        Assert.Equal("FT-VIP-DUPLICATE", duplicateResult.BankTransactionReference);
        Assert.Equal(firstEndDate, (await db.UserSubscriptions.SingleAsync(s => s.Id == subscription.Id)).EndDate);
        Assert.Equal(ledgerCountAfterFirst, await db.WalletTransactions.CountAsync(t => t.UserId == studentId));
        Assert.Contains(await db.AuthAuditRecords.ToListAsync(), audit => audit.Action == "VIETQR_VIP_DUPLICATE_TO_REFUND_REQUIRED");

        // A fresh order created after the current term started is a legitimate renewal.
        var renewalOrder = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        var renewalResult = await service.ConfirmOrderAsync(adminId, renewalOrder.Id,
            new ReviewVietQrOrderDto { BankTransactionReference = "FT-VIP-RENEWAL" });
        Assert.Equal("CONFIRMED", renewalResult.Status);
        Assert.Equal(firstEndDate!.Value.AddMonths(1), (await db.UserSubscriptions.SingleAsync(s => s.Id == subscription.Id)).EndDate);
        Assert.Equal(ledgerCountAfterFirst + 1, await db.WalletTransactions.CountAsync(t => t.UserId == studentId));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.MarkTransferredAsync(studentId, legacyDuplicate.Id, new SubmitVietQrTransferProofDto()));
    }

    [Fact]
    public async Task TeachingPackageOrder_ConfirmCreatesPendingEnrollment_AndScopesTeacherRevenue()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var teacherId = Guid.NewGuid();
        var otherTeacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();

        db.Users.Add(new ApplicationUser { Id = studentId, Email = "stu2@test.local", UserName = "stu2@test.local", DisplayName = "Student 2" });
        var cohort = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherId, Name = "Lớp HSK 1 Cấp tốc", Code = "PKGTEST01", Capacity = 30, StartDate = DateTime.UtcNow.Date };
        db.TeachingClasses.Add(cohort);
        var pkg = new TeachingPackage
        {
            TeacherId = teacherId,
            Title = "Lớp HSK 1 Cấp tốc",
            FeeVnd = 1200000m,
            Status = "OPEN",
            LinkedClassId = cohort.Id,
            Capacity = 30,
        };
        db.TeachingPackages.Add(pkg);
        await db.SaveChangesAsync();

        var service = CreateOrders(db);

        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto
        {
            TargetType = "TEACHING_PACKAGE",
            TargetId = pkg.Id.ToString(),
        });

        var confirmed = await service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { BankTransactionReference = "FT-UNIT-PKG-001" });
        Assert.Equal("CONFIRMED", confirmed.Status);
        Assert.NotNull(confirmed.EnrollmentId);

        var enrollment = await db.TeachingPackageEnrollments.FirstAsync(e => e.Id == confirmed.EnrollmentId);
        Assert.Equal("APPROVED", enrollment.Status);
        Assert.True(await db.TeachingClassMembers.AnyAsync(m => m.ClassId == cohort.Id && m.StudentId == studentId && m.Status == "ACTIVE"));

        var teacherRev = await service.GetTeacherRevenueSummaryAsync(teacherId);
        Assert.Equal(1200000m, teacherRev.TotalConfirmedRevenueVnd);
        Assert.Equal(1, teacherRev.ConfirmedOrdersCount);

        var otherRev = await service.GetTeacherRevenueSummaryAsync(otherTeacherId);
        Assert.Equal(0m, otherRev.TotalConfirmedRevenueVnd);

        // Blocking new order when PENDING/APPROVED enrollment or CONFIRMED order exists
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto
            {
                TargetType = "TEACHING_PACKAGE",
                TargetId = pkg.Id.ToString(),
            }));

        // Duplicate paid order confirmed -> routed to REFUND_REQUIRED without re-activating enrollment
        var dupOrder = new VietQrPaymentOrder
        {
            OrderCode = "ZWHQRDUP001",
            UserId = studentId,
            TargetType = "TEACHING_PACKAGE",
            TargetId = pkg.Id.ToString(),
            TargetTitle = pkg.Title,
            TeacherId = teacherId,
            AmountVnd = pkg.FeeVnd,
            Status = "AWAITING_VERIFICATION",
            BankCode = "VCB",
            BankName = "Vietcombank",
            AccountNumber = "999888777",
            AccountHolder = "ZHONGWENHUB",
            TransferContent = "ZWHQRDUP001",
            QrImageUrl = "https://img.vietqr.io/test.png",
        };
        db.VietQrPaymentOrders.Add(dupOrder);
        await db.SaveChangesAsync();

        var dupConfirmed = await service.ConfirmOrderAsync(adminId, dupOrder.Id, new ReviewVietQrOrderDto { BankTransactionReference = "FT-UNIT-DUP-REF" });
        Assert.Equal("REFUND_REQUIRED", dupConfirmed.Status);
        Assert.Null(dupConfirmed.EnrollmentId);
    }

    [Theory]
    [InlineData(3)]
    [InlineData(0)]
    public async Task SePayPaidCourse_EnrollsOnceAndActivatesLinkedClassMembership(int capacity)
    {
        using var db = CreateDb();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "course@test.local", UserName = "course@test.local" });
        var cohort = new TeachingClass { TeacherId = teacherId, Name = "Course", Code = "TESTCOURSE", Capacity = 3, StartDate = DateTime.UtcNow.Date };
        var package = new TeachingPackage { TeacherId = teacherId, Title = "Course", FeeVnd = 120000m, Status = "OPEN", LinkedClassId = cohort.Id, Capacity = capacity };
        db.TeachingClasses.Add(cohort);
        db.TeachingPackages.Add(package);
        db.TeachingPackageEnrollments.Add(new TeachingPackageEnrollment { PackageId = package.Id, StudentId = Guid.NewGuid(), Status = "PENDING" });
        await db.SaveChangesAsync();
        var orders = CreateOrders(db);
        var request = new CreateVietQrOrderRequestDto { TargetType = "TEACHING_PACKAGE", TargetId = package.Id.ToString(), IdempotencyKey = "course-test" };
        var order = await orders.CreateOrderAsync(studentId, request);
        var payment = CreateSePayPollingService(db, new SePayBankTransaction(1005, "MB",
            DateTime.UtcNow.AddHours(7).AddSeconds(2).ToString("yyyy-MM-dd HH:mm:ss"), "0123456789", null, order.OrderCode, 120000m, 0m, "COURSE-REF", "MB"));

        await payment.PollOnceAsync();
        await payment.PollOnceAsync();

        var savedOrder = await db.VietQrPaymentOrders.SingleAsync(x => x.Id == order.Id);
        var enrollment = await db.TeachingPackageEnrollments.SingleAsync(x => x.PackageId == package.Id && x.StudentId == studentId);
        Assert.Equal("CONFIRMED", savedOrder.Status);
        Assert.Equal(enrollment.Id, savedOrder.EnrollmentId);
        Assert.Equal("APPROVED", enrollment.Status);
        Assert.Equal("ACTIVE", (await db.TeachingClassMembers.SingleAsync(x => x.ClassId == cohort.Id && x.StudentId == studentId)).Status);
        Assert.Single(await db.WalletTransactions.Where(x => x.ReferenceCode == order.OrderCode).ToListAsync());
        Assert.Equal(order.Id, (await orders.CreateOrderAsync(studentId, request)).Id);
    }

    [Theory]
    [InlineData("APPROVED")]
    [InlineData("PENDING")]
    public async Task TeachingPackageOrder_ConfirmationAtCapacityRequiresRefund_WithoutEnrollment(string enrollmentStatus)
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        var enrolledStudentId = Guid.NewGuid();
        db.Users.AddRange(
            new ApplicationUser { Id = studentId, Email = "payer@test.local", UserName = "payer@test.local", DisplayName = "Payer" },
            new ApplicationUser { Id = enrolledStudentId, Email = "active@test.local", UserName = "active@test.local", DisplayName = "Active" });
        var cohort = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherId, Name = "Small course", Code = "PKGFULL01", Capacity = 1, StartDate = DateTime.UtcNow.Date };
        var package = new TeachingPackage { TeacherId = teacherId, Title = "Small course", FeeVnd = 120000m, Status = "OPEN", LinkedClassId = cohort.Id, Capacity = 1 };
        db.TeachingClasses.Add(cohort);
        db.TeachingPackages.Add(package);
        await db.SaveChangesAsync();

        var service = CreateOrders(db);
        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "TEACHING_PACKAGE", TargetId = package.Id.ToString() });
        db.TeachingPackageEnrollments.Add(new TeachingPackageEnrollment { PackageId = package.Id, StudentId = enrolledStudentId, Status = enrollmentStatus });
        await db.SaveChangesAsync();
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.CreateOrderAsync(Guid.NewGuid(),
            new CreateVietQrOrderRequestDto { TargetType = "TEACHING_PACKAGE", TargetId = package.Id.ToString() }));

        var confirmed = await service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { BankTransactionReference = "FT-UNIT-PKG-FULL" });

        Assert.Equal("REFUND_REQUIRED", confirmed.Status);
        Assert.Null(confirmed.EnrollmentId);
        Assert.Single(await db.TeachingPackageEnrollments.Where(e => e.PackageId == package.Id).ToListAsync());
        Assert.Empty(await db.WalletTransactions.Where(t => t.ReferenceCode == order.OrderCode).ToListAsync());
    }

    [Fact]
    public async Task CreateOrder_ReusesOpenOrder_ForSameStudentAndTarget()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "stu3@test.local", UserName = "stu3@test.local", DisplayName = "Student 3" });
        await db.SaveChangesAsync();

        var service = CreateOrders(db);

        var first = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        var second = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "VIP_PLAN", TargetId = "Premium" });
        Assert.Equal(first.Id, second.Id);
        Assert.Equal(first.OrderCode, second.OrderCode);
    }
    [Fact]
    public async Task CancelOrder_IsOwnerScopedIdempotent_AndDoesNotChangeWalletOrLedger()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "cancel@test.local", UserName = "cancel@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 75000m, Currency = "VND" });
        await db.SaveChangesAsync();
        var service = CreateOrders(db);
        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 50000m });

        await Assert.ThrowsAsync<KeyNotFoundException>(() => service.CancelOrderAsync(Guid.NewGuid(), order.Id));
        Assert.Equal("CANCELLED", (await service.CancelOrderAsync(studentId, order.Id)).Status);
        Assert.Equal("CANCELLED", (await service.CancelOrderAsync(studentId, order.Id)).Status);
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { ConfirmedAmountVnd = 50000m, BankTransactionReference = "CANCELLED-REF" }));
        Assert.Equal(75000m, (await db.UserWallets.SingleAsync()).Balance);
        Assert.Empty(await db.WalletTransactions.ToListAsync());
    }

    [Fact]
    public async Task ExpiredOrder_IsClosedByConfirmWithoutChangingWalletOrLedger()
    {
        using var db = CreateDb();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser { Id = studentId, Email = "expiry@test.local", UserName = "expiry@test.local", DisplayName = "Student" });
        db.UserWallets.Add(new UserWallet { UserId = studentId, Balance = 75000m, Currency = "VND" });
        await db.SaveChangesAsync();
        var service = CreateOrders(db);
        var order = await service.CreateOrderAsync(studentId, new CreateVietQrOrderRequestDto { TargetType = "WALLET_TOPUP", TargetId = Guid.NewGuid().ToString(), AmountVnd = 50000m });
        var entity = await db.VietQrPaymentOrders.SingleAsync(o => o.Id == order.Id);
        entity.ExpiresAt = DateTime.UtcNow.AddMinutes(-1);
        await db.SaveChangesAsync();

        var result = await service.ConfirmOrderAsync(adminId, order.Id, new ReviewVietQrOrderDto { ConfirmedAmountVnd = 50000m, BankTransactionReference = "EXPIRED-REF" });
        Assert.Equal("CANCELLED", result.Status);
        Assert.Equal(75000m, (await db.UserWallets.SingleAsync()).Balance);
        Assert.Empty(await db.WalletTransactions.ToListAsync());
    }
}
