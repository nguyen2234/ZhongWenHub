using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Wallet;

public sealed class WalletService : IWalletService
{
    public const decimal MinDepositVnd = 10_000m;
    public const decimal MaxDepositVnd = 50_000_000m;

    private readonly ApplicationDbContext _dbContext;
    private readonly IReadOnlyList<IPaymentProviderAdapter> _adapters;

    public WalletService(
        ApplicationDbContext dbContext,
        IEnumerable<IPaymentProviderAdapter>? adapters = null)
    {
        _dbContext = dbContext;
        _adapters = adapters?.ToList() ?? [];
    }

    private IPaymentProviderAdapter? GetReadyAdapter() =>
        _adapters.FirstOrDefault(a => a.IsReady());

    private static string ComputeIdempotencyHash(Guid userId, string operation, decimal amount, string currency)
    {
        var raw = $"{operation}:{userId:N}:{amount:F2}:{currency.ToUpperInvariant()}";
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
    }

    private async Task<UserWallet> GetOrCreateWalletAsync(Guid userId, CancellationToken cancellationToken)
    {
        var wallet = await _dbContext.UserWallets
            .FirstOrDefaultAsync(w => w.UserId == userId, cancellationToken);
        if (wallet != null)
        {
            return wallet;
        }

        wallet = new UserWallet
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Balance = 0m,
            Currency = "VND",
            CreatedAt = DateTime.UtcNow
        };
        _dbContext.UserWallets.Add(wallet);
        try
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            return wallet;
        }
        catch (DbUpdateException)
        {
            _dbContext.Entry(wallet).State = EntityState.Detached;
            return await _dbContext.UserWallets.FirstAsync(w => w.UserId == userId, cancellationToken);
        }
    }

    public async Task<StudentWalletSummaryDto> GetMyWalletSummaryAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var wallet = await GetOrCreateWalletAsync(userId, cancellationToken);

        var txs = await _dbContext.WalletTransactions
            .AsNoTracking()
            .Where(t => t.UserId == userId)
            .Select(t => new { t.TransactionType, t.Status, t.Amount })
            .ToListAsync(cancellationToken);

        var completed = txs.Where(t => t.Status == "COMPLETED").ToList();
        var totalDeposited = completed.Where(t => (t.TransactionType == "DEPOSIT" || t.TransactionType == "TOP_UP" || t.TransactionType == "VIETQR_TOPUP") && t.Amount > 0).Sum(t => t.Amount);
        var totalSpent = completed.Where(t => t.TransactionType != "ADMIN_ADJUST" && t.Amount < 0).Sum(t => Math.Abs(t.Amount));
        var totalRefunded = completed.Where(t => t.TransactionType == "REFUND" && t.Amount > 0).Sum(t => t.Amount);
        var totalAdjustedUp = completed.Where(t => t.TransactionType == "ADMIN_ADJUST" && t.Amount > 0).Sum(t => t.Amount);
        var totalAdjustedDown = completed.Where(t => t.TransactionType == "ADMIN_ADJUST" && t.Amount < 0).Sum(t => Math.Abs(t.Amount));

        var pendingCount = txs.Count(t => t.TransactionType == "DEPOSIT" && t.Status == "PENDING");
        var failedCount = txs.Count(t => t.TransactionType == "DEPOSIT" && t.Status == "FAILED");
        var expiredCount = txs.Count(t => t.TransactionType == "DEPOSIT" && t.Status == "EXPIRED");

        var readyAdapter = GetReadyAdapter();
        return new StudentWalletSummaryDto(
            wallet.Id,
            wallet.Balance,
            wallet.ReservedBalance,
            wallet.Currency,
            totalDeposited,
            totalSpent,
            totalRefunded,
            totalAdjustedUp,
            totalAdjustedDown,
            pendingCount,
            failedCount,
            expiredCount,
            readyAdapter != null,
            readyAdapter?.ProviderName
        );
    }

    public async Task<PagedResponse<WalletTransactionItemDto>> GetMyTransactionsAsync(
        Guid userId,
        int page = 1,
        int pageSize = 20,
        string? transactionType = null,
        string? status = null,
        DateTime? from = null,
        DateTime? to = null,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var q = _dbContext.WalletTransactions
            .AsNoTracking()
            .Where(t => t.UserId == userId);

        if (!string.IsNullOrWhiteSpace(transactionType))
        {
            var normType = transactionType.Trim().ToUpperInvariant();
            q = q.Where(t => t.TransactionType == normType);
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            var normStatus = status.Trim().ToUpperInvariant();
            q = q.Where(t => t.Status == normStatus);
        }

        if (from.HasValue)
        {
            var f = from.Value.ToUniversalTime();
            q = q.Where(t => t.CreatedAt >= f);
        }

        if (to.HasValue)
        {
            var tUtc = to.Value.ToUniversalTime();
            q = q.Where(t => t.CreatedAt <= tUtc);
        }

        var total = await q.CountAsync(cancellationToken);
        var items = await q
            .OrderByDescending(t => t.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(t => new WalletTransactionItemDto(
                t.Id,
                t.WalletId,
                t.TransactionType,
                t.Status,
                t.Amount,
                t.BalanceBefore,
                t.BalanceAfter,
                t.ReferenceCode,
                t.PaymentProvider,
                t.Reason,
                DateTime.SpecifyKind(t.CreatedAt, DateTimeKind.Utc),
                t.ExpiresAt.HasValue ? DateTime.SpecifyKind(t.ExpiresAt.Value, DateTimeKind.Utc) : null,
                t.CompletedAt.HasValue ? DateTime.SpecifyKind(t.CompletedAt.Value, DateTimeKind.Utc) : null
            ))
            .ToListAsync(cancellationToken);

        return new PagedResponse<WalletTransactionItemDto>
        {
            Items = items,
            TotalItems = total,
            PageNumber = page,
            PageSize = pageSize
        };
    }

    public async Task<WalletTransactionDetailDto?> GetMyTransactionByIdAsync(
        Guid userId,
        Guid transactionId,
        CancellationToken cancellationToken = default)
    {
        var tx = await _dbContext.WalletTransactions
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == transactionId && t.UserId == userId, cancellationToken);

        return tx == null ? null : MapDetail(tx);
    }

    public async Task<IReadOnlyList<WithdrawalRequestDto>> GetMyWithdrawalsAsync(Guid userId, CancellationToken cancellationToken = default) =>
        await _dbContext.WalletWithdrawalRequests.AsNoTracking().Where(x => x.UserId == userId).OrderByDescending(x => x.CreatedAt).Take(100).Select(x => MapWithdrawal(x)).ToListAsync(cancellationToken);

    public async Task<WithdrawalRequestDto> CreateWithdrawalAsync(Guid userId, CreateWithdrawalRequestDto dto, CancellationToken cancellationToken = default)
    {
        if (dto.AmountVnd < 50000m || dto.AmountVnd > 50000000m || decimal.Truncate(dto.AmountVnd) != dto.AmountVnd) throw new ArgumentException("Số tiền rút phải là số nguyên từ 50.000 đến 50.000.000 VND.");
        if (!dto.IsOwnAccount) throw new ArgumentException("Bạn phải xác nhận tài khoản nhận tiền thuộc chính chủ.");
        var bankCode = dto.BankCode?.Trim().ToUpperInvariant() ?? string.Empty; var bankName = dto.BankName?.Trim() ?? string.Empty;
        var account = dto.AccountNumber?.Trim() ?? string.Empty; var holder = dto.AccountHolder?.Trim() ?? string.Empty;
        if (bankCode.Length is < 2 or > 30 || bankName.Length is < 2 or > 120 || account.Length is < 5 or > 64 || holder.Length is < 2 or > 150) throw new ArgumentException("Thông tin tài khoản ngân hàng không hợp lệ.");
        async Task<WithdrawalRequestDto> Core()
        {
            var idem = string.IsNullOrWhiteSpace(dto.IdempotencyKey) ? null : dto.IdempotencyKey.Trim();
            if (idem is { Length: > 128 }) throw new ArgumentException("Mã idempotency không hợp lệ.");
            if (idem is not null)
            {
                var prior = await _dbContext.WalletWithdrawalRequests.FirstOrDefaultAsync(x => x.UserId == userId && x.IdempotencyKey == idem, cancellationToken);
                if (prior is not null)
                {
                    if (prior.AmountVnd != dto.AmountVnd || prior.AccountNumber != account || prior.BankCode != bankCode || prior.BankName != bankName || prior.AccountHolder != holder) throw new IdempotencyConflictException("Idempotency key đã dùng cho yêu cầu rút khác.");
                    return MapWithdrawal(prior);
                }
            }
            var wallet = await GetOrCreateWalletAsync(userId, cancellationToken);
            if (wallet.Balance < dto.AmountVnd) throw new InvalidOperationException("Số dư khả dụng không đủ để tạo yêu cầu rút.");
            var before = wallet.Balance; var reservedBefore = wallet.ReservedBalance; var now = DateTime.UtcNow;
            wallet.Balance -= dto.AmountVnd; wallet.ReservedBalance += dto.AmountVnd; wallet.UpdatedAt = now;
            var request = new WalletWithdrawalRequest { UserId = userId, WalletId = wallet.Id, IdempotencyKey = idem, AmountVnd = dto.AmountVnd, Status = "PENDING", BankCode = bankCode, BankName = bankName, AccountNumber = account, AccountHolder = holder, CreatedAt = now };
            _dbContext.WalletWithdrawalRequests.Add(request);
            _dbContext.WalletTransactions.Add(new WalletTransaction { WalletId = wallet.Id, UserId = userId, Amount = -dto.AmountVnd, BalanceBefore = before, BalanceAfter = wallet.Balance, ReservedBalanceBefore = reservedBefore, ReservedBalanceAfter = wallet.ReservedBalance, TransactionType = "WITHDRAWAL_HOLD", Status = "COMPLETED", ReferenceCode = $"ZWH-WD-{request.Id:N}"[..32], Reason = "Withdrawal amount reserved pending admin review", CreatedAt = now, CompletedAt = now });
            _dbContext.AuthAuditRecords.Add(new AuthAuditRecord { UserId = userId, Action = "WALLET_WITHDRAWAL_CREATED", Details = JsonSerializer.Serialize(new { withdrawalId = request.Id, request.AmountVnd, request.BankCode, accountLastFour = account.Length > 4 ? account[^4..] : account }) });
            await _dbContext.SaveChangesAsync(cancellationToken); return MapWithdrawal(request);
        }
        if (!_dbContext.Database.IsRelational()) return await Core();
        var strategy = _dbContext.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () => { await using var tx = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken); var result = await Core(); await tx.CommitAsync(cancellationToken); return result; });
    }

    public async Task<PagedResponse<WithdrawalRequestDto>> GetAdminWithdrawalsAsync(int page = 1, int pageSize = 50, string? status = null, CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page); pageSize = Math.Clamp(pageSize, 1, 100); var query = _dbContext.WalletWithdrawalRequests.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(x => x.Status == status.Trim().ToUpperInvariant());
        var count = await query.CountAsync(cancellationToken); var items = await query.OrderByDescending(x => x.CreatedAt).Skip((page - 1) * pageSize).Take(pageSize).Select(x => MapWithdrawal(x)).ToListAsync(cancellationToken);
        return new PagedResponse<WithdrawalRequestDto>(items, count, page, pageSize);
    }

    public async Task<WithdrawalRequestDto> ReviewWithdrawalAsync(Guid adminId, Guid withdrawalId, bool approve, ReviewWithdrawalRequestDto dto, CancellationToken cancellationToken = default)
    {
        async Task<WithdrawalRequestDto> Core()
        {
            var request = await _dbContext.WalletWithdrawalRequests.FirstOrDefaultAsync(x => x.Id == withdrawalId, cancellationToken) ?? throw new KeyNotFoundException("Không tìm thấy yêu cầu rút tiền.");
            if (request.Status != "PENDING") throw new InvalidOperationException("Yêu cầu rút tiền đã được xử lý.");
            var wallet = await _dbContext.UserWallets.FirstAsync(x => x.Id == request.WalletId, cancellationToken); var now = DateTime.UtcNow;
            request.ReviewedByAdminId = adminId; request.ReviewedAt = now;
            if (approve) { request.Status = "APPROVED"; request.AdminNote = string.IsNullOrWhiteSpace(dto.Reason) ? null : dto.Reason.Trim(); }
            else
            {
                if (string.IsNullOrWhiteSpace(dto.Reason)) throw new ArgumentException("Cần nêu lý do từ chối.");
                var before = wallet.Balance; var reservedBefore = wallet.ReservedBalance; wallet.Balance += request.AmountVnd; wallet.ReservedBalance -= request.AmountVnd; wallet.UpdatedAt = now;
                request.Status = "REJECTED"; request.AdminNote = dto.Reason.Trim();
                _dbContext.WalletTransactions.Add(new WalletTransaction { WalletId = wallet.Id, UserId = request.UserId, Amount = request.AmountVnd, BalanceBefore = before, BalanceAfter = wallet.Balance, ReservedBalanceBefore = reservedBefore, ReservedBalanceAfter = wallet.ReservedBalance, TransactionType = "WITHDRAWAL_RELEASE", Status = "COMPLETED", ReferenceCode = $"ZWH-WDR-{request.Id:N}"[..32], PerformedByAdminId = adminId, Reason = $"Withdrawal rejected: {request.AdminNote}", CompletedAt = now });
            }
            _dbContext.AuthAuditRecords.Add(new AuthAuditRecord { UserId = adminId, Action = approve ? "WALLET_WITHDRAWAL_APPROVED" : "WALLET_WITHDRAWAL_REJECTED", Details = JsonSerializer.Serialize(new { withdrawalId, request.UserId, request.AmountVnd, request.AdminNote }) });
            await _dbContext.SaveChangesAsync(cancellationToken); return MapWithdrawal(request);
        }
        if (!_dbContext.Database.IsRelational()) return await Core();
        var strategy = _dbContext.Database.CreateExecutionStrategy(); return await strategy.ExecuteAsync(async () => { await using var tx = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken); var result = await Core(); await tx.CommitAsync(cancellationToken); return result; });
    }

    public async Task<WithdrawalRequestDto> CompleteWithdrawalAsync(Guid adminId, Guid withdrawalId, string payoutReference, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(payoutReference) || payoutReference.Trim().Length > 128) throw new ArgumentException("Mã giao dịch chuyển khoản thực tế là bắt buộc.");
        async Task<WithdrawalRequestDto> Core()
        {
            var request = await _dbContext.WalletWithdrawalRequests.FirstOrDefaultAsync(x => x.Id == withdrawalId, cancellationToken) ?? throw new KeyNotFoundException("Không tìm thấy yêu cầu rút tiền.");
            if (request.Status != "APPROVED") throw new InvalidOperationException("Chỉ có thể hoàn tất yêu cầu đã duyệt.");
            var wallet = await _dbContext.UserWallets.FirstAsync(x => x.Id == request.WalletId, cancellationToken); if (wallet.ReservedBalance < request.AmountVnd) throw new InvalidOperationException("Số dư giữ chỗ không nhất quán.");
            var now = DateTime.UtcNow; var reservedBefore = wallet.ReservedBalance; wallet.ReservedBalance -= request.AmountVnd; wallet.UpdatedAt = now;
            request.Status = "COMPLETED"; request.PayoutTransactionReference = payoutReference.Trim(); request.PaidAt = now;
            _dbContext.WalletTransactions.Add(new WalletTransaction { WalletId = wallet.Id, UserId = request.UserId, Amount = 0m, BalanceBefore = wallet.Balance, BalanceAfter = wallet.Balance, ReservedBalanceBefore = reservedBefore, ReservedBalanceAfter = wallet.ReservedBalance, TransactionType = "WITHDRAWAL_PAID", Status = "COMPLETED", PaymentProvider = "MANUAL_BANK_TRANSFER", ProviderTransactionId = payoutReference.Trim(), ReferenceCode = $"ZWH-WDP-{request.Id:N}"[..32], PerformedByAdminId = adminId, Reason = $"Manual bank payout completed: {payoutReference.Trim()}", CompletedAt = now });
            _dbContext.AuthAuditRecords.Add(new AuthAuditRecord { UserId = adminId, Action = "WALLET_WITHDRAWAL_COMPLETED", Details = JsonSerializer.Serialize(new { withdrawalId, request.UserId, request.AmountVnd, PayoutReference = payoutReference.Trim() }) });
            await _dbContext.SaveChangesAsync(cancellationToken); return MapWithdrawal(request);
        }
        if (!_dbContext.Database.IsRelational()) return await Core();
        var strategy = _dbContext.Database.CreateExecutionStrategy(); return await strategy.ExecuteAsync(async () => { await using var tx = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken); var result = await Core(); await tx.CommitAsync(cancellationToken); return result; });
    }

    private static WithdrawalRequestDto MapWithdrawal(WalletWithdrawalRequest x) => new(x.Id, x.AmountVnd, x.Status, x.BankCode, x.BankName, x.AccountNumber, x.AccountHolder, x.AdminNote, x.ReviewedByAdminId, x.ReviewedAt, x.PayoutTransactionReference, x.PaidAt, x.CreatedAt);

    public async Task<StudentVipHistoryDto> GetMyVipHistoryAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var sub = await _dbContext.UserSubscriptions
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);

        var paymentTxs = await _dbContext.WalletTransactions
            .AsNoTracking()
            .Where(t => t.UserId == userId && (t.TransactionType == "VIP_UPGRADE" || t.TransactionType == "SUBSCRIPTION" || t.TransactionType == "DEPOSIT"))
            .OrderByDescending(t => t.CreatedAt)
            .Take(50)
            .Select(t => new WalletTransactionItemDto(
                t.Id,
                t.WalletId,
                t.TransactionType,
                t.Status,
                t.Amount,
                t.BalanceBefore,
                t.BalanceAfter,
                t.ReferenceCode,
                t.PaymentProvider,
                t.Reason,
                DateTime.SpecifyKind(t.CreatedAt, DateTimeKind.Utc),
                t.ExpiresAt.HasValue ? DateTime.SpecifyKind(t.ExpiresAt.Value, DateTimeKind.Utc) : null,
                t.CompletedAt.HasValue ? DateTime.SpecifyKind(t.CompletedAt.Value, DateTimeKind.Utc) : null
            ))
            .ToListAsync(cancellationToken);

        return new StudentVipHistoryDto(
            sub?.Plan ?? "Free",
            sub?.Status ?? "ACTIVE",
            sub != null ? DateTime.SpecifyKind(sub.StartDate, DateTimeKind.Utc) : null,
            sub?.EndDate != null ? DateTime.SpecifyKind(sub.EndDate.Value, DateTimeKind.Utc) : null,
            paymentTxs
        );
    }

    public async Task<DepositRequestResultDto> CreateDepositRequestAsync(
        Guid userId,
        CreateDepositRequestDto dto,
        CancellationToken cancellationToken = default)
    {
        if (dto.AmountVnd < MinDepositVnd || dto.AmountVnd > MaxDepositVnd || decimal.Truncate(dto.AmountVnd) != dto.AmountVnd)
        {
            throw new ArgumentException($"Số tiền nạp phải là số nguyên từ {MinDepositVnd:N0} đến {MaxDepositVnd:N0} VND.");
        }

        // WAL-FIX-03: Fail closed when no payment provider adapter is ready — do not create PENDING row
        var readyAdapter = GetReadyAdapter();
        if (readyAdapter == null)
        {
            throw new PaymentProviderUnavailableException(
                "Cổng thanh toán trực tuyến chưa được cấu hình. Không thể tạo yêu cầu nạp tiền.");
        }

        var payloadHash = ComputeIdempotencyHash(userId, "DEPOSIT", dto.AmountVnd, "VND");
        var normIdem = string.IsNullOrWhiteSpace(dto.IdempotencyKey) ? null : dto.IdempotencyKey.Trim();
        if (normIdem != null)
        {
            var existing = await _dbContext.WalletTransactions
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.UserId == userId && t.IdempotencyKey == normIdem, cancellationToken);
            if (existing != null)
            {
                // WAL-FIX-04: Verify idempotency key payload matches
                var existingHash = ComputeIdempotencyHash(existing.UserId, existing.TransactionType, existing.Amount, "VND");
                if (!string.Equals(existingHash, payloadHash, StringComparison.Ordinal))
                {
                    throw new IdempotencyConflictException(
                        "IdempotencyKey đã được sử dụng cho một giao dịch có thông tin khác.");
                }

                return BuildDepositResult(existing, readyAdapter.ProviderName);
            }
        }

        var wallet = await GetOrCreateWalletAsync(userId, cancellationToken);
        var now = DateTime.UtcNow;
        var refCode = $"ZWH-DEP-{now:yyyyMMdd}-{Convert.ToHexString(RandomNumberGenerator.GetBytes(4))}";

        var tx = new WalletTransaction
        {
            Id = Guid.NewGuid(),
            WalletId = wallet.Id,
            UserId = userId,
            Amount = dto.AmountVnd,
            BalanceBefore = wallet.Balance,
            BalanceAfter = wallet.Balance,
            TransactionType = "DEPOSIT",
            Status = "PENDING",
            ReferenceCode = refCode,
            IdempotencyKey = normIdem,
            PaymentProvider = readyAdapter.ProviderName,
            ExpiresAt = now.AddMinutes(15),
            MetadataJson = JsonSerializer.Serialize(new { idempotencyHash = payloadHash, currency = "VND" }),
            Reason = string.IsNullOrWhiteSpace(dto.Note) ? $"Yêu cầu nạp {dto.AmountVnd:N0} VND" : dto.Note.Trim(),
            CreatedAt = now
        };

        _dbContext.WalletTransactions.Add(tx);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return BuildDepositResult(tx, readyAdapter.ProviderName);
    }

    public async Task<WalletTransactionDetailDto> ConfirmDepositPaymentAsync(
        PaymentWebhookConfirmationDto dto,
        string? correlationId = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.ReferenceCode) || string.IsNullOrWhiteSpace(dto.ProviderTransactionId))
        {
            throw new ArgumentException("ReferenceCode và ProviderTransactionId là bắt buộc.");
        }

        if (!string.Equals(dto.Currency, "VND", StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("Đơn vị tiền tệ không hợp lệ (chỉ hỗ trợ VND).");
        }

        var refCode = dto.ReferenceCode.Trim();
        var providerTxId = dto.ProviderTransactionId.Trim();
        var corr = string.IsNullOrWhiteSpace(correlationId) ? Guid.NewGuid().ToString("N") : correlationId.Trim();

        async Task<(WalletTransactionDetailDto? Detail, string? ExpiredError)> ExecuteCoreAsync()
        {
            var existingByProviderTx = await _dbContext.WalletTransactions
                .FirstOrDefaultAsync(t => t.ProviderTransactionId == providerTxId, cancellationToken);
            if (existingByProviderTx != null)
            {
                return (MapDetail(existingByProviderTx), null);
            }

            var tx = await _dbContext.WalletTransactions
                .FirstOrDefaultAsync(t => t.ReferenceCode == refCode && t.TransactionType == "DEPOSIT", cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy yêu cầu nạp tiền '{refCode}'.");

            if (tx.Status == "COMPLETED")
            {
                return (MapDetail(tx), null);
            }

            // WAL-FIX-02: State machine enforcement
            if (tx.Status is "CANCELLED" or "EXPIRED" or "FAILED")
            {
                throw new InvalidOperationException($"Giao dịch '{refCode}' đang ở trạng thái '{tx.Status}', không thể tự động cộng tiền.");
            }

            if (tx.Status != "PENDING")
            {
                throw new InvalidOperationException($"Giao dịch '{refCode}' có trạng thái không hợp lệ '{tx.Status}'.");
            }

            var now = DateTime.UtcNow;
            if (tx.ExpiresAt.HasValue && tx.ExpiresAt.Value <= now)
            {
                tx.Status = "EXPIRED";
                tx.UpdatedAt = now;
                tx.MetadataJson = JsonSerializer.Serialize(new
                {
                    latePaymentReconciliationRequired = true,
                    providerTxId,
                    dto.PaymentProvider,
                    receivedAmount = dto.AmountVnd
                });

                _dbContext.AuthAuditRecords.Add(new AuthAuditRecord
                {
                    Id = Guid.NewGuid(),
                    UserId = tx.UserId,
                    Action = "WALLET_LATE_PAYMENT_RECONCILIATION_REQUIRED",
                    Success = false,
                    IpAddress = corr,
                    UserAgent = dto.PaymentProvider,
                    Details = JsonSerializer.Serialize(new
                    {
                        actorId = (Guid?)null,
                        targetUserId = tx.UserId,
                        transactionId = tx.Id,
                        reason = $"Late payment received after expiry for {refCode}",
                        beforeBalance = tx.BalanceBefore,
                        afterBalance = tx.BalanceBefore,
                        correlationId = corr
                    }),
                    CreatedAt = now
                });

                await _dbContext.SaveChangesAsync(cancellationToken);
                return (null, $"Giao dịch '{refCode}' đã hết hạn thanh toán, cần đối soát thủ công.");
            }

            if (dto.AmountVnd != tx.Amount)
            {
                throw new InvalidOperationException("Số tiền xác nhận không khớp với yêu cầu nạp tiền.");
            }

            if (!string.Equals(dto.Status, "COMPLETED", StringComparison.OrdinalIgnoreCase))
            {
                tx.Status = "FAILED";
                tx.ProviderTransactionId = providerTxId;
                tx.PaymentProvider = dto.PaymentProvider;
                tx.MetadataJson = dto.RawPayloadJson;
                tx.UpdatedAt = now;
                await _dbContext.SaveChangesAsync(cancellationToken);
                return (MapDetail(tx), null);
            }

            var wallet = await _dbContext.UserWallets
                .FirstAsync(w => w.Id == tx.WalletId, cancellationToken);

            var before = wallet.Balance;
            tx.BalanceBefore = before;
            wallet.Balance = before + tx.Amount;
            wallet.UpdatedAt = now;

            tx.BalanceAfter = wallet.Balance;
            tx.Status = "COMPLETED";
            tx.PaymentProvider = dto.PaymentProvider;
            tx.ProviderTransactionId = providerTxId;
            tx.CompletedAt = now;
            tx.UpdatedAt = now;
            tx.MetadataJson = dto.RawPayloadJson;

            _dbContext.AuthAuditRecords.Add(new AuthAuditRecord
            {
                Id = Guid.NewGuid(),
                UserId = tx.UserId,
                Action = "WALLET_DEPOSIT_CONFIRMED",
                Success = true,
                IpAddress = corr,
                UserAgent = dto.PaymentProvider,
                Details = JsonSerializer.Serialize(new
                {
                    actorId = (Guid?)null,
                    targetUserId = tx.UserId,
                    transactionId = tx.Id,
                    reason = $"Confirmed deposit {refCode} (+{tx.Amount:N0} VND, providerTx={providerTxId})",
                    beforeBalance = before,
                    afterBalance = wallet.Balance,
                    correlationId = corr
                }),
                CreatedAt = now
            });

            await _dbContext.SaveChangesAsync(cancellationToken);
            return (MapDetail(tx), null);
        }

        (WalletTransactionDetailDto? Detail, string? ExpiredError) outcome;
        if (!_dbContext.Database.IsRelational())
        {
            outcome = await ExecuteCoreAsync();
        }
        else
        {
            var strategy = _dbContext.Database.CreateExecutionStrategy();
            outcome = await strategy.ExecuteAsync(async () =>
            {
                await using var transaction = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
                try
                {
                    var result = await ExecuteCoreAsync();
                    await transaction.CommitAsync(cancellationToken);
                    return result;
                }
                catch
                {
                    await transaction.RollbackAsync(cancellationToken);
                    throw;
                }
            });
        }

        if (outcome.ExpiredError != null)
        {
            throw new InvalidOperationException(outcome.ExpiredError);
        }

        return outcome.Detail!;
    }

    public async Task<PagedResponse<AdminWalletTransactionListItemDto>> GetAdminTransactionsAsync(
        int page = 1,
        int pageSize = 20,
        string? search = null,
        string? transactionType = null,
        string? status = null,
        Guid? userId = null,
        DateTime? from = null,
        DateTime? to = null,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var q = from t in _dbContext.WalletTransactions.AsNoTracking()
                join u in _dbContext.Users.AsNoTracking() on t.UserId equals u.Id
                select new { t, u };

        if (userId.HasValue) q = q.Where(x => x.t.UserId == userId.Value);
        if (!string.IsNullOrWhiteSpace(transactionType))
        {
            var normType = transactionType.Trim().ToUpperInvariant();
            q = q.Where(x => x.t.TransactionType == normType);
        }
        if (!string.IsNullOrWhiteSpace(status))
        {
            var normStatus = status.Trim().ToUpperInvariant();
            q = q.Where(x => x.t.Status == normStatus);
        }
        if (from.HasValue)
        {
            var f = from.Value.ToUniversalTime();
            q = q.Where(x => x.t.CreatedAt >= f);
        }
        if (to.HasValue)
        {
            var tUtc = to.Value.ToUniversalTime();
            q = q.Where(x => x.t.CreatedAt <= tUtc);
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLowerInvariant();
            q = q.Where(x =>
                (x.u.Email != null && x.u.Email.ToLower().Contains(s)) ||
                x.u.DisplayName.ToLower().Contains(s) ||
                (x.t.ReferenceCode != null && x.t.ReferenceCode.ToLower().Contains(s)) ||
                x.t.Reason.ToLower().Contains(s));
        }

        var total = await q.CountAsync(cancellationToken);
        var items = await q
            .OrderByDescending(x => x.t.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new AdminWalletTransactionListItemDto(
                x.t.Id,
                x.t.WalletId,
                x.t.UserId,
                x.u.Email ?? string.Empty,
                x.u.DisplayName,
                x.t.TransactionType,
                x.t.Status,
                x.t.Amount,
                x.t.BalanceBefore,
                x.t.BalanceAfter,
                x.t.ReferenceCode,
                x.t.PaymentProvider,
                x.t.ProviderTransactionId,
                x.t.Reason,
                x.t.PerformedByAdminId,
                DateTime.SpecifyKind(x.t.CreatedAt, DateTimeKind.Utc),
                x.t.CompletedAt.HasValue ? DateTime.SpecifyKind(x.t.CompletedAt.Value, DateTimeKind.Utc) : null
            ))
            .ToListAsync(cancellationToken);

        return new PagedResponse<AdminWalletTransactionListItemDto>
        {
            Items = items,
            TotalItems = total,
            PageNumber = page,
            PageSize = pageSize
        };
    }

    public async Task<AdminWalletTransactionListItemDto?> GetAdminTransactionByIdAsync(
        Guid transactionId,
        CancellationToken cancellationToken = default)
    {
        return await (
            from t in _dbContext.WalletTransactions.AsNoTracking()
            join u in _dbContext.Users.AsNoTracking() on t.UserId equals u.Id
            where t.Id == transactionId
            select new AdminWalletTransactionListItemDto(
                t.Id,
                t.WalletId,
                t.UserId,
                u.Email ?? string.Empty,
                u.DisplayName,
                t.TransactionType,
                t.Status,
                t.Amount,
                t.BalanceBefore,
                t.BalanceAfter,
                t.ReferenceCode,
                t.PaymentProvider,
                t.ProviderTransactionId,
                t.Reason,
                t.PerformedByAdminId,
                DateTime.SpecifyKind(t.CreatedAt, DateTimeKind.Utc),
                t.CompletedAt.HasValue ? DateTime.SpecifyKind(t.CompletedAt.Value, DateTimeKind.Utc) : null
            )).FirstOrDefaultAsync(cancellationToken);
    }

    public async Task<PagedResponse<AdminWalletAuditLogDto>> GetAdminAuditLogsAsync(
        int page = 1,
        int pageSize = 20,
        string? search = null,
        string? action = null,
        Guid? targetUserId = null,
        DateTime? from = null,
        DateTime? to = null,
        CancellationToken cancellationToken = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var q = from a in _dbContext.AuthAuditRecords.AsNoTracking()
                join u in _dbContext.Users.AsNoTracking() on a.UserId equals u.Id into uj
                from u in uj.DefaultIfEmpty()
                where a.Action.StartsWith("WALLET_")
                select new { a, Email = u != null ? (u.Email ?? string.Empty) : string.Empty };

        if (targetUserId.HasValue) q = q.Where(x => x.a.UserId == targetUserId.Value);
        if (!string.IsNullOrWhiteSpace(action))
        {
            var normAction = action.Trim().ToUpperInvariant();
            q = q.Where(x => x.a.Action == normAction);
        }
        if (from.HasValue) q = q.Where(x => x.a.CreatedAt >= from.Value.ToUniversalTime());
        if (to.HasValue) q = q.Where(x => x.a.CreatedAt <= to.Value.ToUniversalTime());
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLowerInvariant();
            q = q.Where(x =>
                x.Email.ToLower().Contains(s) ||
                x.a.Action.ToLower().Contains(s) ||
                (x.a.Details != null && x.a.Details.ToLower().Contains(s)));
        }

        var total = await q.CountAsync(cancellationToken);
        var rawItems = await q
            .OrderByDescending(x => x.a.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var items = rawItems.Select(x => ParseAuditLog(x.a, x.Email)).ToList();

        return new PagedResponse<AdminWalletAuditLogDto>
        {
            Items = items,
            TotalItems = total,
            PageNumber = page,
            PageSize = pageSize
        };
    }

    public async Task<AdminWalletTransactionListItemDto> AdminAdjustBalanceAsync(
        Guid actorAdminId,
        AdminWalletAdjustRequestDto dto,
        string? correlationId = null,
        CancellationToken cancellationToken = default)
    {
        if (dto.AmountVnd == 0m || decimal.Truncate(dto.AmountVnd) != dto.AmountVnd)
        {
            throw new ArgumentException("Số tiền điều chỉnh phải là số nguyên khác 0.");
        }

        if (string.IsNullOrWhiteSpace(dto.Reason) || dto.Reason.Trim().Length < 3)
        {
            throw new ArgumentException("Lý do điều chỉnh số dư là bắt buộc (tối thiểu 3 ký tự).");
        }

        var reason = dto.Reason.Trim();
        var corr = string.IsNullOrWhiteSpace(correlationId) ? Guid.NewGuid().ToString("N") : correlationId.Trim();

        async Task<AdminWalletTransactionListItemDto> ExecuteCoreAsync()
        {
            var targetUser = await _dbContext.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == dto.UserId, cancellationToken)
                ?? throw new KeyNotFoundException("Không tìm thấy người dùng.");

            var wallet = await GetOrCreateWalletAsync(dto.UserId, cancellationToken);
            var before = wallet.Balance;
            var after = before + dto.AmountVnd;
            if (after < 0m)
            {
                throw new InvalidOperationException($"Số dư không thể âm sau điều chỉnh (hiện tại: {before:N0} VND).");
            }

            var now = DateTime.UtcNow;
            wallet.Balance = after;
            wallet.UpdatedAt = now;

            var tx = new WalletTransaction
            {
                Id = Guid.NewGuid(),
                WalletId = wallet.Id,
                UserId = dto.UserId,
                Amount = dto.AmountVnd,
                BalanceBefore = before,
                BalanceAfter = after,
                TransactionType = "ADMIN_ADJUST",
                Status = "COMPLETED",
                ReferenceCode = $"ZWH-ADJ-{now:yyyyMMdd}-{Convert.ToHexString(RandomNumberGenerator.GetBytes(4))}",
                Reason = reason,
                PerformedByAdminId = actorAdminId,
                CompletedAt = now,
                CreatedAt = now
            };
            _dbContext.WalletTransactions.Add(tx);

            _dbContext.AuthAuditRecords.Add(new AuthAuditRecord
            {
                Id = Guid.NewGuid(),
                UserId = dto.UserId,
                Action = "WALLET_ADMIN_ADJUST",
                Success = true,
                IpAddress = corr,
                Details = JsonSerializer.Serialize(new
                {
                    actorId = actorAdminId,
                    targetUserId = dto.UserId,
                    transactionId = tx.Id,
                    reason,
                    beforeBalance = before,
                    afterBalance = after,
                    correlationId = corr
                }),
                CreatedAt = now
            });

            await _dbContext.SaveChangesAsync(cancellationToken);

            return new AdminWalletTransactionListItemDto(
                tx.Id,
                tx.WalletId,
                tx.UserId,
                targetUser.Email ?? string.Empty,
                targetUser.DisplayName,
                tx.TransactionType,
                tx.Status,
                tx.Amount,
                tx.BalanceBefore,
                tx.BalanceAfter,
                tx.ReferenceCode,
                tx.PaymentProvider,
                tx.ProviderTransactionId,
                tx.Reason,
                tx.PerformedByAdminId,
                DateTime.SpecifyKind(tx.CreatedAt, DateTimeKind.Utc),
                DateTime.SpecifyKind(now, DateTimeKind.Utc)
            );
        }

        if (!_dbContext.Database.IsRelational())
        {
            return await ExecuteCoreAsync();
        }

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
            try
            {
                var result = await ExecuteCoreAsync();
                await transaction.CommitAsync(cancellationToken);
                return result;
            }
            catch
            {
                await transaction.RollbackAsync(cancellationToken);
                throw;
            }
        });
    }

    public async Task<WalletReconciliationReportDto> GetReconciliationReportAsync(
        Guid? userId = null,
        CancellationToken cancellationToken = default)
    {
        var walletsQ = from w in _dbContext.UserWallets.AsNoTracking()
                       join u in _dbContext.Users.AsNoTracking() on w.UserId equals u.Id
                       select new { w.Id, w.UserId, Email = u.Email ?? string.Empty, w.Balance, w.ReservedBalance };

        if (userId.HasValue)
        {
            walletsQ = walletsQ.Where(x => x.UserId == userId.Value);
        }

        var wallets = await walletsQ.OrderBy(x => x.Email).ToListAsync(cancellationToken);
        var walletIds = wallets.Select(w => w.Id).ToList();

        var ledgerSums = await _dbContext.WalletTransactions
            .AsNoTracking()
            .Where(t => walletIds.Contains(t.WalletId) && t.Status == "COMPLETED")
            .GroupBy(t => t.WalletId)
            .Select(g => new { WalletId = g.Key, Sum = g.Sum(t => t.Amount) })
            .ToDictionaryAsync(x => x.WalletId, x => x.Sum, cancellationToken);
        var reservedSums = await _dbContext.WalletTransactions
            .AsNoTracking()
            .Where(t => walletIds.Contains(t.WalletId) && t.Status == "COMPLETED")
            .GroupBy(t => t.WalletId)
            .Select(g => new { WalletId = g.Key, Sum = g.Sum(t => t.ReservedBalanceAfter - t.ReservedBalanceBefore) })
            .ToDictionaryAsync(x => x.WalletId, x => x.Sum, cancellationToken);

        var items = wallets.Select(w =>
        {
            var sum = ledgerSums.GetValueOrDefault(w.Id, 0m);
            var diff = w.Balance - sum;
            var reservedSum = reservedSums.GetValueOrDefault(w.Id, 0m);
            var reservedDiff = w.ReservedBalance - reservedSum;
            return new WalletReconciliationItemDto(w.Id, w.UserId, w.Email, w.Balance, sum, diff, w.ReservedBalance, reservedSum, reservedDiff, diff == 0m && reservedDiff == 0m);
        }).ToList();

        return new WalletReconciliationReportDto(
            items.Count,
            items.Count(i => i.IsBalanced),
            items.Count(i => !i.IsBalanced),
            DateTime.UtcNow,
            items
        );
    }

    private static AdminWalletAuditLogDto ParseAuditLog(AuthAuditRecord a, string email)
    {
        Guid? actorId = null;
        Guid? txId = null;
        string reason = a.Details ?? string.Empty;
        decimal? before = null;
        decimal? after = null;
        string corr = a.IpAddress ?? string.Empty;

        if (!string.IsNullOrWhiteSpace(a.Details) && a.Details.TrimStart().StartsWith('{'))
        {
            try
            {
                using var doc = JsonDocument.Parse(a.Details);
                var root = doc.RootElement;
                if (root.TryGetProperty("actorId", out var pActor) && pActor.ValueKind == JsonValueKind.String && Guid.TryParse(pActor.GetString(), out var gActor))
                    actorId = gActor;
                if (root.TryGetProperty("transactionId", out var pTx) && pTx.ValueKind == JsonValueKind.String && Guid.TryParse(pTx.GetString(), out var gTx))
                    txId = gTx;
                if (root.TryGetProperty("reason", out var pReason) && pReason.ValueKind == JsonValueKind.String)
                    reason = pReason.GetString() ?? reason;
                if (root.TryGetProperty("beforeBalance", out var pBefore) && pBefore.ValueKind == JsonValueKind.Number)
                    before = pBefore.GetDecimal();
                if (root.TryGetProperty("afterBalance", out var pAfter) && pAfter.ValueKind == JsonValueKind.Number)
                    after = pAfter.GetDecimal();
                if (root.TryGetProperty("correlationId", out var pCorr) && pCorr.ValueKind == JsonValueKind.String)
                    corr = pCorr.GetString() ?? corr;
            }
            catch
            {
                // Keep raw details fallback for legacy audit rows
            }
        }

        return new AdminWalletAuditLogDto(
            a.Id,
            actorId,
            a.UserId,
            email,
            txId,
            a.Action,
            reason,
            before,
            after,
            DateTime.SpecifyKind(a.CreatedAt, DateTimeKind.Utc),
            corr
        );
    }

    private static DepositRequestResultDto BuildDepositResult(WalletTransaction tx, string provider)
    {
        return new DepositRequestResultDto(
            tx.Id,
            tx.ReferenceCode ?? string.Empty,
            tx.Amount,
            "VND",
            tx.Status,
            DateTime.SpecifyKind(tx.CreatedAt, DateTimeKind.Utc),
            DateTime.SpecifyKind(tx.ExpiresAt ?? tx.CreatedAt.AddMinutes(15), DateTimeKind.Utc),
            true,
            provider,
            null,
            null,
            "AWAITING_PAYMENT",
            "Đã tạo yêu cầu nạp tiền. Vui lòng hoàn tất thanh toán trước thời hạn."
        );
    }

    private static WalletTransactionDetailDto MapDetail(WalletTransaction tx)
    {
        return new WalletTransactionDetailDto(
            tx.Id,
            tx.WalletId,
            tx.UserId,
            tx.TransactionType,
            tx.Status,
            tx.Amount,
            tx.BalanceBefore,
            tx.BalanceAfter,
            tx.ReservedBalanceBefore,
            tx.ReservedBalanceAfter,
            tx.ReferenceCode,
            tx.IdempotencyKey,
            tx.PaymentProvider,
            tx.ProviderTransactionId,
            tx.Reason,
            tx.PerformedByAdminId,
            tx.MetadataJson,
            DateTime.SpecifyKind(tx.CreatedAt, DateTimeKind.Utc),
            tx.ExpiresAt.HasValue ? DateTime.SpecifyKind(tx.ExpiresAt.Value, DateTimeKind.Utc) : null,
            tx.CompletedAt.HasValue ? DateTime.SpecifyKind(tx.CompletedAt.Value, DateTimeKind.Utc) : null
        );
    }
}
