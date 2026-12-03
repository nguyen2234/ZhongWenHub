using System.Data;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Wallet;

public sealed class WalletService : IWalletService
{
    public const decimal MinDepositVnd = 10_000m;
    public const decimal MaxDepositVnd = 50_000_000m;

    private readonly ApplicationDbContext _dbContext;
    private readonly IConfiguration _configuration;

    public WalletService(ApplicationDbContext dbContext, IConfiguration configuration)
    {
        _dbContext = dbContext;
        _configuration = configuration;
    }

    private string? GetConfiguredPaymentProvider()
    {
        var provider = _configuration["PaymentProvider:Name"] ?? _configuration["PaymentProvider__Name"];
        return string.IsNullOrWhiteSpace(provider) ? null : provider.Trim();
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

        var completedTxs = await _dbContext.WalletTransactions
            .AsNoTracking()
            .Where(t => t.UserId == userId && t.Status == "COMPLETED")
            .Select(t => new { t.TransactionType, t.Amount })
            .ToListAsync(cancellationToken);

        var totalDeposited = completedTxs
            .Where(t => (t.TransactionType == "DEPOSIT" || t.TransactionType == "TOP_UP") && t.Amount > 0)
            .Sum(t => t.Amount);

        var totalSpent = completedTxs
            .Where(t => t.Amount < 0)
            .Sum(t => Math.Abs(t.Amount));

        var pendingDepositsCount = await _dbContext.WalletTransactions
            .AsNoTracking()
            .CountAsync(t => t.UserId == userId && t.TransactionType == "DEPOSIT" && t.Status == "PENDING", cancellationToken);

        var provider = GetConfiguredPaymentProvider();
        return new StudentWalletSummaryDto(
            wallet.Id,
            wallet.Balance,
            wallet.Currency,
            totalDeposited,
            totalSpent,
            pendingDepositsCount,
            provider != null,
            provider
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

        var normIdem = string.IsNullOrWhiteSpace(dto.IdempotencyKey) ? null : dto.IdempotencyKey.Trim();
        if (normIdem != null)
        {
            var existing = await _dbContext.WalletTransactions
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.UserId == userId && t.IdempotencyKey == normIdem, cancellationToken);
            if (existing != null)
            {
                return BuildDepositResult(existing, GetConfiguredPaymentProvider());
            }
        }

        var wallet = await GetOrCreateWalletAsync(userId, cancellationToken);
        var now = DateTime.UtcNow;
        var provider = GetConfiguredPaymentProvider();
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
            PaymentProvider = provider,
            ExpiresAt = now.AddMinutes(15),
            Reason = string.IsNullOrWhiteSpace(dto.Note) ? $"Yêu cầu nạp {dto.AmountVnd:N0} VND" : dto.Note.Trim(),
            CreatedAt = now
        };

        _dbContext.WalletTransactions.Add(tx);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return BuildDepositResult(tx, provider);
    }

    public async Task<WalletTransactionDetailDto> ConfirmDepositPaymentAsync(
        PaymentWebhookConfirmationDto dto,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.ReferenceCode) || string.IsNullOrWhiteSpace(dto.ProviderTransactionId))
        {
            throw new ArgumentException("ReferenceCode và ProviderTransactionId là bắt buộc.");
        }

        var refCode = dto.ReferenceCode.Trim();
        var providerTxId = dto.ProviderTransactionId.Trim();

        async Task<WalletTransactionDetailDto> ExecuteCoreAsync()
        {
            var existingByProviderTx = await _dbContext.WalletTransactions
                .FirstOrDefaultAsync(t => t.ProviderTransactionId == providerTxId, cancellationToken);
            if (existingByProviderTx != null)
            {
                return MapDetail(existingByProviderTx);
            }

            var tx = await _dbContext.WalletTransactions
                .FirstOrDefaultAsync(t => t.ReferenceCode == refCode && t.TransactionType == "DEPOSIT", cancellationToken)
                ?? throw new KeyNotFoundException($"Không tìm thấy yêu cầu nạp tiền '{refCode}'.");

            if (tx.Status == "COMPLETED")
            {
                return MapDetail(tx);
            }

            if (tx.Status != "PENDING")
            {
                throw new InvalidOperationException($"Giao dịch '{refCode}' đang ở trạng thái '{tx.Status}', không thể xác nhận.");
            }

            if (dto.AmountVnd != tx.Amount)
            {
                throw new InvalidOperationException("Số tiền xác nhận không khớp với yêu cầu nạp tiền.");
            }

            var now = DateTime.UtcNow;
            if (!string.Equals(dto.Status, "COMPLETED", StringComparison.OrdinalIgnoreCase))
            {
                tx.Status = "FAILED";
                tx.ProviderTransactionId = providerTxId;
                tx.PaymentProvider = dto.PaymentProvider;
                tx.MetadataJson = dto.RawPayloadJson;
                tx.UpdatedAt = now;
                await _dbContext.SaveChangesAsync(cancellationToken);
                return MapDetail(tx);
            }

            var wallet = await _dbContext.UserWallets
                .FirstAsync(w => w.Id == tx.WalletId, cancellationToken);

            tx.BalanceBefore = wallet.Balance;
            wallet.Balance += tx.Amount;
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
                IpAddress = "webhook",
                UserAgent = dto.PaymentProvider,
                Details = $"Confirmed deposit {refCode} (+{tx.Amount:N0} VND, providerTx={providerTxId})",
                CreatedAt = now
            });

            await _dbContext.SaveChangesAsync(cancellationToken);
            return MapDetail(tx);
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

        if (userId.HasValue)
        {
            q = q.Where(x => x.t.UserId == userId.Value);
        }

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

    public async Task<WalletReconciliationReportDto> GetReconciliationReportAsync(
        Guid? userId = null,
        CancellationToken cancellationToken = default)
    {
        var walletsQ = from w in _dbContext.UserWallets.AsNoTracking()
                       join u in _dbContext.Users.AsNoTracking() on w.UserId equals u.Id
                       select new { w.Id, w.UserId, Email = u.Email ?? string.Empty, w.Balance };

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

        var items = wallets.Select(w =>
        {
            var sum = ledgerSums.GetValueOrDefault(w.Id, 0m);
            var diff = w.Balance - sum;
            return new WalletReconciliationItemDto(w.Id, w.UserId, w.Email, w.Balance, sum, diff, diff == 0m);
        }).ToList();

        return new WalletReconciliationReportDto(
            items.Count,
            items.Count(i => i.IsBalanced),
            items.Count(i => !i.IsBalanced),
            DateTime.UtcNow,
            items
        );
    }

    private static DepositRequestResultDto BuildDepositResult(WalletTransaction tx, string? provider)
    {
        var configured = provider != null;
        return new DepositRequestResultDto(
            tx.Id,
            tx.ReferenceCode ?? string.Empty,
            tx.Amount,
            "VND",
            tx.Status,
            DateTime.SpecifyKind(tx.CreatedAt, DateTimeKind.Utc),
            DateTime.SpecifyKind(tx.ExpiresAt ?? tx.CreatedAt.AddMinutes(15), DateTimeKind.Utc),
            configured,
            provider,
            null,
            null,
            configured ? "AWAITING_PAYMENT" : "PAYMENT_PROVIDER_NOT_CONFIGURED",
            configured
                ? "Đã tạo yêu cầu nạp tiền. Vui lòng hoàn tất thanh toán trước thời hạn."
                : "Đã ghi nhận yêu cầu nạp tiền ở trạng thái PENDING. Cổng thanh toán trực tuyến chưa được cấu hình."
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
