using System.Data;
using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.AspNetCore.DataProtection;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;
using ZhongWenHub.Business.Subscriptions;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Data.Entities.Teacher;

namespace ZhongWenHub.Business.Wallet.SePay;

public sealed class SePayPollingService(ApplicationDbContext db, ISePayTransactionClient client, IOptionsMonitor<SePayOptions> options, IDataProtectionProvider protectionProvider, ISubscriptionService subscriptions) : ISePayPollingService
{
    private const string CursorKey = "sepay_poll_cursor";
    private const string StatusKey = "sepay_poll_status";
    private static readonly SemaphoreSlim PollLock = new(1, 1);
    private readonly IDataProtector secretProtector = protectionProvider.CreateProtector("ZhongWenHub.SePay.ApiToken.v1");

    public async Task<ZhongWenHub.Business.Common.DTOs.PagedResponse<SePayTransactionAdminDto>> GetAdminTransactionsAsync(int page = 1, int pageSize = 50, string? matchStatus = null, string? search = null, CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page); pageSize = Math.Clamp(pageSize, 1, 100);
        var query = db.SePayTransactions.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(matchStatus)) query = query.Where(x => x.MatchStatus == matchStatus.Trim().ToUpperInvariant());
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(x => x.ProviderTransactionId.Contains(term)
                || x.ReferenceCode != null && x.ReferenceCode.Contains(term)
                || x.Content != null && x.Content.Contains(term)
                || x.BankAccountNumber != null && x.BankAccountNumber.Contains(term));
        }
        var total = await query.CountAsync(cancellationToken);
        var rows = await query.OrderByDescending(x => x.TransactionAt).ThenByDescending(x => x.ImportedAt).Skip((page - 1) * pageSize).Take(pageSize).Select(x => new SePayTransactionAdminDto { ProviderTransactionId = x.ProviderTransactionId, ReferenceCode = x.ReferenceCode, BankAccountNumber = x.BankAccountNumber, Content = x.Content, TransferType = x.TransferType, AmountVnd = x.AmountVnd, TransactionAt = x.TransactionAt, MatchStatus = x.MatchStatus, VietQrPaymentOrderId = x.VietQrPaymentOrderId, ImportedAt = x.ImportedAt }).ToListAsync(cancellationToken);
        return new ZhongWenHub.Business.Common.DTOs.PagedResponse<SePayTransactionAdminDto> { Items = rows, TotalItems = total, PageNumber = page, PageSize = pageSize };
    }

    public async Task<SePayAdminConfigDto> GetAdminConfigAsync(CancellationToken cancellationToken = default)
    {
        var setting = await db.SystemSettings.AsNoTracking().FirstOrDefaultAsync(x => x.Key == "sepay_config", cancellationToken);
        var config = setting is null ? options.CurrentValue : JsonSerializer.Deserialize<SePayOptions>(setting.Value) ?? new SePayOptions();
        config.LivePollingAuthorized = options.CurrentValue.LivePollingAuthorized;
        return await MapConfigAsync(Unprotect(config), cancellationToken);
    }

    public async Task<IReadOnlyList<SePayBankAccountOptionDto>> ValidateApiTokenAsync(string apiToken, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(apiToken)) throw new ArgumentException("Vui lòng nhập API Token SePay.");
        var accounts = await client.GetBankAccountsAsync(apiToken.Trim(), cancellationToken);
        var activeAccounts = accounts.Where(x => x.IsActive).ToList();
        if (activeAccounts.Count == 0) throw new ArgumentException("Token hợp lệ nhưng không tìm thấy tài khoản ngân hàng SePay đang hoạt động.");
        return activeAccounts.Select(x => new SePayBankAccountOptionDto(x.Id, x.BankCode, x.BankName, x.AccountNumber, x.AccountHolder, x.IsActive)).ToList();
    }

    public async Task<SePayAdminConfigDto> UpdateAdminConfigAsync(Guid adminId, UpdateSePayAdminConfigDto dto, CancellationToken cancellationToken = default)
    {
        if (dto.PollingEnabled && !options.CurrentValue.LivePollingAuthorized)
            throw new ArgumentException("SePay polling requires the LivePollingAuthorized deployment setting.");
        if (string.IsNullOrWhiteSpace(dto.ApiToken)) throw new ArgumentException("Vui lòng nhập API Token SePay để kết nối hoặc thay đổi Token.");
        var accounts = (await client.GetBankAccountsAsync(dto.ApiToken.Trim(), cancellationToken)).Where(x => x.IsActive).ToList();
        if (accounts.Count == 0) throw new ArgumentException("Token hợp lệ nhưng không tìm thấy tài khoản ngân hàng SePay đang hoạt động.");
        var selectedAccount = accounts.Count == 1
            ? accounts[0]
            : accounts.FirstOrDefault(x => string.Equals(x.AccountNumber, dto.BankAccountNumber?.Trim(), StringComparison.OrdinalIgnoreCase)
                && string.Equals(x.BankCode, dto.BankCode?.Trim(), StringComparison.OrdinalIgnoreCase));
        if (selectedAccount is null) throw new ArgumentException("Hãy chọn một trong các tài khoản ngân hàng đang hoạt động được liên kết với Token.");
        await PollLock.WaitAsync(cancellationToken);
        try
        {
        var prior = await db.SystemSettings.FirstOrDefaultAsync(x => x.Key == "sepay_config", cancellationToken);
        var config = prior is null ? new SePayOptions() : Unprotect(JsonSerializer.Deserialize<SePayOptions>(prior.Value) ?? new SePayOptions());
        var connectionChanged = !string.Equals(config.ApiToken, dto.ApiToken.Trim(), StringComparison.Ordinal)
            || !string.Equals(config.AccountNumber, selectedAccount.AccountNumber, StringComparison.OrdinalIgnoreCase)
            || !string.Equals(config.BankCode, selectedAccount.BankCode, StringComparison.OrdinalIgnoreCase);
        if (connectionChanged)
        {
            var cursor = await db.SystemSettings.FirstOrDefaultAsync(x => x.Key == CursorKey, cancellationToken);
            if (cursor is not null) db.SystemSettings.Remove(cursor);
        }
        config.LivePollingAuthorized = options.CurrentValue.LivePollingAuthorized;
        config.BaseUrl = "https://my.sepay.vn";
        config.BankCode = Clean(selectedAccount.BankCode); config.BankName = Clean(selectedAccount.BankName);
        config.AccountNumber = Clean(selectedAccount.AccountNumber); config.AccountHolder = Clean(selectedAccount.AccountHolder);
        config.QrTemplate = "compact2";
        config.PollIntervalSeconds = 30;
        config.PageSize = 5000;
        // A validated connection does not grant deployment authorization.
        config.PollingEnabled = config.LivePollingAuthorized;
        config.ApiTokenProtected = secretProtector.Protect(dto.ApiToken.Trim());
        config.ApiToken = null;
        var json = JsonSerializer.Serialize(config);
        if (prior is null) db.SystemSettings.Add(new SystemSetting { Key = "sepay_config", Value = json, Description = "SePay API token encrypted at rest and selected receiving account." });
        else { prior.Value = json; prior.UpdatedAt = DateTime.UtcNow; }
        var accountNumber = config.AccountNumber ?? string.Empty;
        db.AuthAuditRecords.Add(new AuthAuditRecord { UserId = adminId, Action = "SEPAY_CONFIG_UPDATED", Details = JsonSerializer.Serialize(new { adminId, config.BankCode, accountLastFour = accountNumber.Length > 4 ? accountNumber[^4..] : accountNumber, config.PollingEnabled }) });
        await db.SaveChangesAsync(cancellationToken);
        return await MapConfigAsync(Unprotect(config), cancellationToken);
        }
        finally { PollLock.Release(); }
    }

    public async Task<SePayAdminConfigDto> DisconnectAsync(Guid adminId, CancellationToken cancellationToken = default)
    {
        await PollLock.WaitAsync(cancellationToken);
        try
        {
        var prior = await db.SystemSettings.FirstOrDefaultAsync(x => x.Key == "sepay_config", cancellationToken);
        var cursor = await db.SystemSettings.FirstOrDefaultAsync(x => x.Key == CursorKey, cancellationToken);
        if (cursor is not null) db.SystemSettings.Remove(cursor);
        var config = new SePayOptions();
        var json = JsonSerializer.Serialize(config);
        if (prior is null) db.SystemSettings.Add(new SystemSetting { Key = "sepay_config", Value = json, Description = "SePay connection settings." });
        else { prior.Value = json; prior.UpdatedAt = DateTime.UtcNow; }
        db.AuthAuditRecords.Add(new AuthAuditRecord { UserId = adminId, Action = "SEPAY_CONFIG_DISCONNECTED", Details = JsonSerializer.Serialize(new { adminId }) });
        await db.SaveChangesAsync(cancellationToken);
        config.LivePollingAuthorized = options.CurrentValue.LivePollingAuthorized;
        return await MapConfigAsync(config, cancellationToken);
        }
        finally { PollLock.Release(); }
    }

    public async Task PollOnceAsync(CancellationToken cancellationToken = default)
    {
        if (!await PollLock.WaitAsync(0, cancellationToken)) return;
        try
        {
            await ExpirePendingOrdersAsync(cancellationToken);
            var configRow = await db.SystemSettings.AsNoTracking().FirstOrDefaultAsync(x => x.Key == "sepay_config", cancellationToken);
            var config = configRow is null ? options.CurrentValue : Unprotect(JsonSerializer.Deserialize<SePayOptions>(configRow.Value) ?? new SePayOptions());
            config.LivePollingAuthorized = options.CurrentValue.LivePollingAuthorized;
            if (!config.IsReady) return;
            var cursorSetting = await db.SystemSettings.AsNoTracking().FirstOrDefaultAsync(x => x.Key == CursorKey, cancellationToken);
            var cursor = cursorSetting?.Value;
            var imported = 0;
            long? highestId = null;
            DateTime? upperBound = null;
            while (true)
            {
                var page = upperBound.HasValue
                    ? await client.GetTransactionsBeforeAsync(cursor, upperBound.Value, cancellationToken)
                    : await client.GetTransactionsAsync(cursor, cancellationToken);
                var ordered = page.Transactions.OrderBy(x => x.Id).ToList();
                foreach (var bankTx in ordered) await ImportTransactionAsync(bankTx, config, cancellationToken);
                imported += ordered.Count;
                if (!upperBound.HasValue && ordered.Count > 0)
                    highestId = ordered.Max(x => x.Id);
                if (ordered.Count < 5000) break;

                // v1 only supports a lower ID bound and returns the newest records.
                // Walk backwards using an inclusive date bound, overlapping the
                // boundary second; the shared import path deduplicates the overlap.
                var dates = ordered.Select(x => DateTime.TryParseExact(x.TransactionDate, "yyyy-MM-dd HH:mm:ss",
                    CultureInfo.InvariantCulture, DateTimeStyles.None, out var date) ? (DateTime?)date : null).ToArray();
                if (dates.Any(x => !x.HasValue))
                    throw new InvalidOperationException("Không thể phân trang giao dịch SePay vì thời gian giao dịch không hợp lệ.");
                var oldest = dates.Min()!.Value;
                if (upperBound.HasValue && oldest >= upperBound.Value)
                    throw new InvalidOperationException("Có quá nhiều giao dịch SePay trong cùng một giây; cần đối soát thủ công trước khi tiếp tục.");
                upperBound = oldest;
                await Task.Delay(TimeSpan.FromMilliseconds(600), cancellationToken);
            }
            // Never advance until every overlapping page has been imported.
            if (highestId.HasValue)
                await SetSettingAsync(CursorKey, highestId.Value.ToString(CultureInfo.InvariantCulture), cancellationToken);
            await SetSettingAsync(StatusKey, JsonSerializer.Serialize(new { at = DateTimeOffset.UtcNow, status = "OK", count = imported }), cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            var message = ex is SePayRateLimitException
                ? "SePay đang giới hạn tần suất truy cập; hệ thống sẽ tự thử lại."
                : ex is InvalidOperationException && ex.Message.StartsWith("Có quá nhiều giao dịch SePay", StringComparison.Ordinal)
                    ? "Có quá nhiều giao dịch trong cùng một giây; cần đối soát trên SePay."
                    : "Không thể đồng bộ SePay; hệ thống sẽ tự thử lại.";
            await SetSettingAsync(StatusKey, JsonSerializer.Serialize(new { at = DateTimeOffset.UtcNow, status = "ERROR", message }), cancellationToken);
            throw;
        }
        finally { PollLock.Release(); }
    }

    public async Task ImportWebhookAsync(SePayBankTransaction source, CancellationToken cancellationToken = default)
    {
        if (!options.CurrentValue.LivePollingAuthorized)
            throw new InvalidOperationException("SePay reconciliation is disabled by deployment configuration.");
        var setting = await db.SystemSettings.AsNoTracking().FirstOrDefaultAsync(x => x.Key == "sepay_config", cancellationToken);
        if (setting is null) throw new InvalidOperationException("SePay chưa được kết nối.");
        var config = Unprotect(JsonSerializer.Deserialize<SePayOptions>(setting.Value) ?? new SePayOptions());
        if (string.IsNullOrWhiteSpace(config.ApiToken) || string.IsNullOrWhiteSpace(config.AccountNumber))
            throw new InvalidOperationException("SePay chưa được kết nối.");
        await ImportTransactionAsync(source, config, cancellationToken);
    }

    private async Task ImportTransactionAsync(SePayBankTransaction source, SePayOptions config, CancellationToken cancellationToken)
    {
        if (!db.Database.IsRelational()) { await ImportTransactionCoreAsync(source, config, cancellationToken); return; }
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(() => ImportTransactionCoreAsync(source, config, cancellationToken));
    }

    private async Task ImportTransactionCoreAsync(SePayBankTransaction source, SePayOptions config, CancellationToken cancellationToken)
    {
        var id = source.Id.ToString(System.Globalization.CultureInfo.InvariantCulture);
        await using var transaction = db.Database.IsRelational() ? await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken) : null;
        if (await db.SePayTransactions.AnyAsync(x => x.ProviderTransactionId == id, cancellationToken)) { if (transaction is not null) await transaction.RollbackAsync(cancellationToken); return; }
        var row = new SePayTransaction { ProviderTransactionId = id, ReferenceCode = Clean(source.ReferenceNumber), BankAccountNumber = Clean(source.AccountNumber), Content = Clean(source.Content), TransferType = source.TransferType, AmountVnd = source.TransferAmount, TransactionAt = ParseTransactionAt(source.TransactionDate) };
        db.SePayTransactions.Add(row);
        var content = $"{source.Content ?? string.Empty} {source.Code ?? string.Empty}".ToUpperInvariant();
        // Order codes are generated as isolated alphanumeric tokens. Requiring token
        // boundaries avoids matching an old/short code inside a different code.
        var candidates = await db.VietQrPaymentOrders.Where(o => o.TransferContent != string.Empty).ToListAsync(cancellationToken);
        // Providers often repeat the transfer memo in both `code` and
        // `transaction_content`; count matching orders, not repeated occurrences.
        var matches = candidates.Where(o => ContainsOrderToken(content, o.OrderCode)).Take(2).ToArray();
        var order = matches.Length == 1 ? matches[0] : null;
        if (order is null)
        {
            var depositCandidates = await db.WalletTransactions.Where(t => t.Status == "PENDING" && t.TransactionType == "DEPOSIT" && t.ReferenceCode != null).ToListAsync(cancellationToken);
            var depositMatches = depositCandidates.Where(t => ContainsOrderToken(content, t.ReferenceCode!)).Take(2).ToArray();
            var deposit = depositMatches.Length == 1 ? depositMatches[0] : null;
            if (depositMatches.Length > 1) row.MatchStatus = "AMBIGUOUS_REFERENCE";
            if (deposit is not null && row.TransferType == "IN" && string.Equals(row.BankAccountNumber, config.AccountNumber, StringComparison.OrdinalIgnoreCase))
            {
                if (row.AmountVnd != deposit.Amount) row.MatchStatus = "AMOUNT_MISMATCH";
                else if (!row.TransactionAt.HasValue || PredatesCreation(row.TransactionAt.Value, deposit.CreatedAt) || !deposit.ExpiresAt.HasValue || row.TransactionAt.Value.UtcDateTime > deposit.ExpiresAt.Value) row.MatchStatus = "LATE_PAYMENT_REVIEW";
                else
                {
                    deposit = await db.WalletTransactions.FirstAsync(t => t.Id == deposit.Id, cancellationToken);
                    if (deposit.Status == "PENDING")
                    {
                        var wallet = await db.UserWallets.FirstOrDefaultAsync(w => w.Id == deposit.WalletId, cancellationToken);
                        if (wallet is not null)
                        {
                            var before = wallet.Balance; wallet.Balance += deposit.Amount; wallet.UpdatedAt = DateTime.UtcNow;
                            deposit.Status = "COMPLETED"; deposit.PaymentProvider = "SePay"; deposit.ProviderTransactionId = id; deposit.BalanceBefore = before; deposit.BalanceAfter = wallet.Balance; deposit.CompletedAt = DateTime.UtcNow; deposit.Reason = $"SePay deposit confirmed ({id})"; row.MatchStatus = "MATCHED";
                        }
                    }
                    else row.MatchStatus = "DUPLICATE";
                    await db.SaveChangesAsync(cancellationToken);
                }
            }
        }
        if (matches.Length > 1 && row.TransferType == "IN" && string.Equals(row.BankAccountNumber, config.AccountNumber, StringComparison.OrdinalIgnoreCase))
        {
            row.MatchStatus = "AMBIGUOUS_REFERENCE";
        }
        else if (order is not null && row.TransferType == "IN" && row.AmountVnd > 0 && string.Equals(row.BankAccountNumber, config.AccountNumber, StringComparison.OrdinalIgnoreCase))
        {
            row.VietQrPaymentOrderId = order.Id;
            if (order.Status == "CONFIRMED" || order.Status == "REFUNDED" || order.Status == "RECONCILE_DUPLICATE" || order.Status == "REFUND_REQUIRED")
            {
                row.MatchStatus = "DUPLICATE";
                // Keep the original order's confirmed state: its paid revenue and
                // fulfillment remain valid. The additional bank transfer is an
                // abnormal inbox item for manual review, never a second fulfillment.
                if (order.Status == "CONFIRMED")
                    order.AdminNote = $"A second SePay transaction ({id}) matched this already fulfilled order; review the duplicate transfer.";
                order.UpdatedAt = DateTime.UtcNow;
            }
            else if (!row.TransactionAt.HasValue || PredatesCreation(row.TransactionAt.Value, order.CreatedAt) || order.Status is not ("PENDING" or "EXPIRED")
                || order.ExpiresAt is { } expires && (!row.TransactionAt.HasValue || row.TransactionAt.Value.UtcDateTime > expires))
            {
                row.MatchStatus = "LATE_PAYMENT_REVIEW";
                order.Status = "REFUND_REQUIRED"; order.BankTransactionReference = id; order.AdminNote = "SePay found payment for a cancelled or expired order; manual refund/reconciliation required."; order.UpdatedAt = DateTime.UtcNow;
            }
            else if (row.AmountVnd != order.AmountVnd)
            {
                row.MatchStatus = "AMOUNT_MISMATCH";
                order.Status = "REFUND_REQUIRED"; order.BankTransactionReference = id; order.AdminNote = $"SePay amount mismatch: received {row.AmountVnd:N0} VND; expected {order.AmountVnd:N0} VND. Manual reconciliation required."; order.UpdatedAt = DateTime.UtcNow;
            }
            else
            {
                row.MatchStatus = "MATCHED";
                if (order.TargetType == "WALLET_TOPUP")
                {
                    order.BankTransactionReference = id;
                    order.Status = "CONFIRMED"; order.ReviewedAt = DateTime.UtcNow;
                    await FulfillWalletTopupAsync(order, id, cancellationToken);
                }
                else
                {
                    await FulfillOrderAsync(order, id, row.TransactionAt, cancellationToken);
                }
                if (order.Status == "REFUND_REQUIRED") row.MatchStatus = order.AdminNote?.Contains("amount mismatch", StringComparison.OrdinalIgnoreCase) == true ? "AMOUNT_MISMATCH" : "RECONCILIATION_REQUIRED";
                order.UpdatedAt = DateTime.UtcNow;
            }
        }
        await db.SaveChangesAsync(cancellationToken);
        if (transaction is not null) await transaction.CommitAsync(cancellationToken);
    }

    private async Task ExpirePendingOrdersAsync(CancellationToken token)
    {
        var now = DateTime.UtcNow;
        var expired = await db.VietQrPaymentOrders.Where(x => x.Status == "PENDING" && x.ExpiresAt.HasValue && x.ExpiresAt <= now).ToListAsync(token);
        foreach (var order in expired) { order.Status = "EXPIRED"; order.AdminNote = "Order expired after 30 minutes without a matched payment."; order.UpdatedAt = now; }
        if (expired.Count > 0) await db.SaveChangesAsync(token);
    }

    private static bool PredatesCreation(DateTimeOffset transactionAt, DateTime createdAt)
    {
        var paidAt = transactionAt.UtcDateTime;
        // Some bank feeds provide minute precision (seconds are zero). Accept
        // the creation minute only; exact order reference and amount still apply.
        var earliest = paidAt.Second == 0 && paidAt.Millisecond == 0
            ? new DateTime(createdAt.Ticks - createdAt.Ticks % TimeSpan.TicksPerMinute, createdAt.Kind)
            : createdAt;
        return paidAt < earliest;
    }

    private static DateTimeOffset? ParseTransactionAt(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var text = value.Trim();
        var hasExplicitOffset = text.EndsWith('Z') || text.EndsWith('z')
            || text.Length >= 6 && (text[^6] == '+' || text[^6] == '-') && text[^3] == ':';
        if (hasExplicitOffset)
            return DateTimeOffset.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.None, out var offsetDate) ? offsetDate : null;

        // SePay's documented v1 API returns "yyyy-MM-dd HH:mm:ss" in Vietnam
        // time without an offset. Never let the host machine's local timezone
        // reinterpret this financial timestamp.
        if (!DateTime.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.None, out var localDate)) return null;
        return new DateTimeOffset(DateTime.SpecifyKind(localDate, DateTimeKind.Unspecified), TimeSpan.FromHours(7));
    }

    private async Task FulfillOrderAsync(VietQrPaymentOrder order, string transactionId, DateTimeOffset? bankTransactionAt, CancellationToken token)
    {
        var now = DateTime.UtcNow;
        var paidBeforeExpiry = order.ExpiresAt.HasValue && bankTransactionAt.HasValue && bankTransactionAt.Value.UtcDateTime <= order.ExpiresAt.Value;
        if (order.Status == "CANCELLED" || order.Status is not ("PENDING" or "EXPIRED") || order.ExpiresAt is { } expiry && expiry <= now && !paidBeforeExpiry)
        {
            order.Status = "REFUND_REQUIRED"; order.AdminNote = "Matched transfer arrived after order expiry/cancellation; manual reconciliation required."; return;
        }
        if (order.TargetType == "VIP_PLAN")
        {
            var plans = await subscriptions.GetPlansAsync(includeInactive: true, token);
            var plan = plans.FirstOrDefault(x => string.Equals(x.Code, order.TargetId, StringComparison.OrdinalIgnoreCase));
            if (plan is null || plan.MonthlyPriceVnd * order.DurationMonths != order.AmountVnd) { order.Status = "REFUND_REQUIRED"; order.AdminNote = "Plan/amount changed after order creation; manual refund review required."; return; }
            await PaidSubscriptionFulfillment.ApplyAsync(db, order.UserId, order.TargetId, order.DurationMonths, now, token);
        }
        else if (order.TargetType == "TEACHING_PACKAGE" && Guid.TryParse(order.TargetId, out var packageId))
        {
            var package = await db.TeachingPackages.FirstOrDefaultAsync(x => x.Id == packageId, token);
            if (package is null || package.Status is not ("OPEN" or "PUBLISHED" or "APPROVED") || package.FeeVnd != order.AmountVnd || package.StartDate.HasValue && package.StartDate.Value.Date < now.Date || package.EndDate.HasValue && package.EndDate.Value.Date < now.Date)
            { order.Status = "REFUND_REQUIRED"; order.AdminNote = "Package closed or changed before payment was confirmed; manual refund review required."; return; }
            if (db.Database.IsSqlServer()) await db.Database.ExecuteSqlInterpolatedAsync($"SELECT [Id] FROM [teaching_packages] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {packageId}", token);
            var enrolled = await db.TeachingPackageEnrollments.CountAsync(x => x.PackageId == packageId && (x.Status == "PENDING" || x.Status == "APPROVED"), token);
            if (package.Capacity > 0 && enrolled >= package.Capacity || await db.TeachingPackageEnrollments.AnyAsync(x => x.PackageId == packageId && x.StudentId == order.UserId && (x.Status == "PENDING" || x.Status == "APPROVED"), token))
            { order.Status = "REFUND_REQUIRED"; order.AdminNote = "Package full or enrollment already exists; manual refund review required."; return; }
            var enrollment = new TeachingPackageEnrollment { PackageId = packageId, StudentId = order.UserId, TargetClassId = package.LinkedClassId, Status = "APPROVED", StudentNote = $"Paid SePay order {order.OrderCode}", ReviewedAt = now };
            try { await new TeachingPackageService(db).AddStudentToLinkedClassAsync(package, enrollment, token); }
            catch (InvalidOperationException ex) { order.Status = "REFUND_REQUIRED"; order.AdminNote = ex.Message; return; }
            db.TeachingPackageEnrollments.Add(enrollment); order.EnrollmentId = enrollment.Id;
        }
        else { order.Status = "REFUND_REQUIRED"; order.AdminNote = "Unsupported payment order target; manual reconciliation required."; return; }

        var wallet = await db.UserWallets.FirstOrDefaultAsync(x => x.UserId == order.UserId, token);
        if (wallet is null) { wallet = new UserWallet { UserId = order.UserId, Currency = "VND" }; db.UserWallets.Add(wallet); await db.SaveChangesAsync(token); }
        var ledger = new WalletTransaction { WalletId = wallet.Id, UserId = order.UserId, Amount = 0m, BalanceBefore = wallet.Balance, BalanceAfter = wallet.Balance, TransactionType = order.TargetType == "VIP_PLAN" ? "VIETQR_VIP_PAYMENT" : "VIETQR_PACKAGE_PAYMENT", Status = "COMPLETED", PaymentProvider = "SePay", ProviderTransactionId = transactionId, ReferenceCode = order.OrderCode, CompletedAt = now, Reason = $"SePay payment confirmed for {order.TargetTitle}" };
        db.WalletTransactions.Add(ledger); order.WalletTransactionId = ledger.Id; order.BankTransactionReference = transactionId; order.Status = "CONFIRMED"; order.ReviewedAt = now; order.UpdatedAt = now;
    }


    private async Task FulfillWalletTopupAsync(VietQrPaymentOrder order, string providerTransactionId, CancellationToken cancellationToken)
    {
        if (order.WalletTransactionId.HasValue) return;
        var wallet = await db.UserWallets.FirstOrDefaultAsync(x => x.UserId == order.UserId, cancellationToken);
        if (wallet is null) { wallet = new UserWallet { UserId = order.UserId, Balance = 0m, Currency = "VND" }; db.UserWallets.Add(wallet); await db.SaveChangesAsync(cancellationToken); }
        var before = wallet.Balance; wallet.Balance += order.AmountVnd; wallet.UpdatedAt = DateTime.UtcNow;
        var ledger = new WalletTransaction { WalletId = wallet.Id, UserId = order.UserId, Amount = order.AmountVnd, BalanceBefore = before, BalanceAfter = wallet.Balance, TransactionType = "VIETQR_TOPUP", Status = "COMPLETED", PaymentProvider = "SePay", ProviderTransactionId = providerTransactionId, ReferenceCode = order.OrderCode, CompletedAt = DateTime.UtcNow, Reason = $"SePay confirmed {order.OrderCode}" };
        db.WalletTransactions.Add(ledger); order.WalletTransactionId = ledger.Id;
    }

    private SePayOptions Unprotect(SePayOptions config)
    {
        if (!string.IsNullOrWhiteSpace(config.ApiTokenProtected))
        {
            try { config.ApiToken = secretProtector.Unprotect(config.ApiTokenProtected); }
            catch (System.Security.Cryptography.CryptographicException) { config.ApiToken = null; config.PollingEnabled = false; }
        }
        return config;
    }

    private async Task<SePayAdminConfigDto> MapConfigAsync(SePayOptions c, CancellationToken token)
    {
        var status = await db.SystemSettings.AsNoTracking().FirstOrDefaultAsync(x => x.Key == StatusKey, token);
        DateTimeOffset? last = null; string? state = null; string? message = null;
        if (status is not null) try { using var doc = JsonDocument.Parse(status.Value); var root = doc.RootElement; last = root.GetProperty("at").GetDateTimeOffset(); state = root.GetProperty("status").GetString(); message = root.TryGetProperty("message", out var m) ? m.GetString() : null; } catch { }
        return new SePayAdminConfigDto { BaseUrl = "https://my.sepay.vn", BankCode = c.BankCode, BankName = c.BankName, AccountNumber = c.AccountNumber, AccountHolder = c.AccountHolder, QrTemplate = "compact2", PollingEnabled = c.PollingEnabled, LivePollingAuthorized = c.LivePollingAuthorized, PollIntervalSeconds = 30, PageSize = c.PageSize, HasApiToken = !string.IsNullOrEmpty(c.ApiToken), MaskedApiToken = Mask(c.ApiToken), IsReady = c.IsReady, LastSyncAt = last, LastSyncStatus = state, LastSyncMessage = message };
    }

    private async Task SetSettingAsync(string key, string value, CancellationToken token)
    {
        var row = await db.SystemSettings.FirstOrDefaultAsync(x => x.Key == key, token);
        if (row is null) db.SystemSettings.Add(new SystemSetting { Key = key, Value = value, Description = "SePay polling state" });
        else { row.Value = value; row.UpdatedAt = DateTime.UtcNow; }
        await db.SaveChangesAsync(token);
    }
    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    private static bool ContainsOrderToken(string content, string transferContent)
    {
        var code = transferContent.Trim().ToUpperInvariant();
        var offset = 0;
        while ((offset = content.IndexOf(code, offset, StringComparison.Ordinal)) >= 0)
        {
            var beforeIsBoundary = offset == 0 || !char.IsLetterOrDigit(content[offset - 1]);
            var end = offset + code.Length;
            var afterIsBoundary = end == content.Length || !char.IsLetterOrDigit(content[end]);
            if (beforeIsBoundary && afterIsBoundary) return true;
            offset = end;
        }
        return false;
    }
    private static string? Mask(string? value) => string.IsNullOrEmpty(value) ? null : value.Length <= 8 ? new string('*', value.Length) : value[..4] + new string('*', value.Length - 8) + value[^4..];
}
