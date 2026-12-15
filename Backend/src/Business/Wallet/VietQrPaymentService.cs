using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Subscriptions;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;
using ZhongWenHub.Business.Wallet.SePay;

namespace ZhongWenHub.Business.Wallet;

internal sealed class DisabledSePayPollingService : ISePayPollingService
{
    public Task PollOnceAsync(CancellationToken cancellationToken = default) => Task.CompletedTask;
    public Task ImportWebhookAsync(SePayBankTransaction transaction, CancellationToken cancellationToken = default) => Task.FromException(new InvalidOperationException("SePay connector is unavailable."));
    public Task<ZhongWenHub.Business.Common.DTOs.PagedResponse<ZhongWenHub.Business.Wallet.SePay.SePayTransactionAdminDto>> GetAdminTransactionsAsync(int page = 1, int pageSize = 50, string? matchStatus = null, string? search = null, CancellationToken cancellationToken = default) => Task.FromException<ZhongWenHub.Business.Common.DTOs.PagedResponse<ZhongWenHub.Business.Wallet.SePay.SePayTransactionAdminDto>>(new InvalidOperationException("SePay connector is unavailable."));
    public Task<ZhongWenHub.Business.Wallet.SePay.SePayAdminConfigDto> GetAdminConfigAsync(CancellationToken cancellationToken = default) => Task.FromResult(new ZhongWenHub.Business.Wallet.SePay.SePayAdminConfigDto { BaseUrl = "https://my.sepay.vn", PollIntervalSeconds = 30, PageSize = 100, IsReady = true });
    public Task<IReadOnlyList<SePayBankAccountOptionDto>> ValidateApiTokenAsync(string apiToken, CancellationToken cancellationToken = default) => Task.FromException<IReadOnlyList<SePayBankAccountOptionDto>>(new InvalidOperationException("SePay connector is unavailable."));
    public Task<ZhongWenHub.Business.Wallet.SePay.SePayAdminConfigDto> UpdateAdminConfigAsync(Guid adminId, ZhongWenHub.Business.Wallet.SePay.UpdateSePayAdminConfigDto dto, CancellationToken cancellationToken = default) => Task.FromException<ZhongWenHub.Business.Wallet.SePay.SePayAdminConfigDto>(new InvalidOperationException("SePay connector is unavailable."));
}

public class VietQrPaymentService : IVietQrPaymentService
{
    private readonly ApplicationDbContext _context;
    private readonly ISubscriptionService _subscriptionService;
    private readonly ISePayPollingService _sePay;

    public VietQrPaymentService(ApplicationDbContext context, ISubscriptionService subscriptionService, ISePayPollingService? sePay = null)
    {
        _context = context;
        _subscriptionService = subscriptionService;
        _sePay = sePay ?? new DisabledSePayPollingService();
    }

    public async Task<VietQrBankConfigDto> GetBankConfigAsync(CancellationToken cancellationToken = default)
    {
        var sepay = await _sePay.GetAdminConfigAsync(cancellationToken);
        if (sepay.IsReady)
            return new VietQrBankConfigDto { BankCode = sepay.BankCode ?? string.Empty, BankName = sepay.BankName ?? string.Empty, AccountNumber = sepay.AccountNumber ?? string.Empty, AccountHolder = sepay.AccountHolder ?? string.Empty, QrTemplate = sepay.QrTemplate, IsConfigured = true };
        return new VietQrBankConfigDto { IsConfigured = false };
    }

    public async Task<VietQrBankConfigDto> UpdateBankConfigAsync(
        Guid adminId,
        UpdateVietQrBankConfigDto dto,
        CancellationToken cancellationToken = default)
    {
        throw new InvalidOperationException("Thông tin tài khoản nhận được lấy tự động từ SePay. Hãy cấu hình bằng API Token SePay.");
    }

    public async Task<VietQrOrderDto> CreateOrderAsync(
        Guid studentId,
        CreateVietQrOrderRequestDto dto,
        CancellationToken cancellationToken = default)
    {
        if (!_context.Database.IsRelational())
        {
            return await CreateOrderCoreAsync(studentId, dto, cancellationToken);
        }

        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            using var tx = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
            var result = await CreateOrderCoreAsync(studentId, dto, cancellationToken);
            await tx.CommitAsync(cancellationToken);
            return result;
        });
    }

    private async Task<VietQrOrderDto> CreateOrderCoreAsync(
        Guid studentId,
        CreateVietQrOrderRequestDto dto,
        CancellationToken cancellationToken)
    {
        var bank = await GetBankConfigAsync(cancellationToken);
        var paymentMethod = string.Equals(dto.PaymentMethod, "WALLET", StringComparison.OrdinalIgnoreCase) ? "WALLET" : "QR";
        var sepayState = await _sePay.GetAdminConfigAsync(cancellationToken);
        if (paymentMethod == "QR" && !sepayState.IsReady && sepayState.HasApiToken)
            throw new InvalidOperationException("SePay chưa sẵn sàng. Bật polling và hoàn thiện tài khoản nhận trước khi tạo đơn.");
        if (paymentMethod == "QR" && !bank.IsConfigured)
        {
            throw new InvalidOperationException("SePay chưa được cấu hình đầy đủ hoặc polling đang tắt.");
        }

        var targetType = dto.TargetType.Trim().ToUpperInvariant();
        var targetId = dto.TargetId.Trim();
        decimal amountVnd;
        string targetTitle;
        Guid? teacherId = null;

        if (targetType == "WALLET_TOPUP")
        {
            if (!Guid.TryParse(targetId, out var requestId) || requestId == Guid.Empty)
                throw new ArgumentException("Mã yêu cầu nạp ví không hợp lệ.");
            if (!dto.AmountVnd.HasValue || dto.AmountVnd < 10000 || dto.AmountVnd > 100000000 || decimal.Truncate(dto.AmountVnd.Value) != dto.AmountVnd.Value)
                throw new ArgumentException("Số tiền nạp phải là số nguyên từ 10.000 đến 100.000.000 đồng.");
            targetId = requestId.ToString();
            amountVnd = dto.AmountVnd.Value;
            targetTitle = "Nạp tiền vào ví";
            var prior = await _context.VietQrPaymentOrders.FirstOrDefaultAsync(o => o.UserId == studentId && o.TargetType == targetType && o.TargetId == targetId, cancellationToken);
            if (prior != null)
            {
                if (prior.AmountVnd != amountVnd) throw new InvalidOperationException("Mã yêu cầu đã được sử dụng với số tiền khác.");
                return await MapOrderAsync(prior, cancellationToken);
            }
        }
        else if (targetType == "VIP_PLAN")
        {
            if (dto.DurationMonths is < 1 or > 24) throw new ArgumentException("Thời hạn VIP phải từ 1 đến 24 tháng.");
            var plans = await _subscriptionService.GetPlansAsync(includeInactive: false, cancellationToken);
            var plan = plans.FirstOrDefault(p => string.Equals(p.Code, targetId, StringComparison.OrdinalIgnoreCase) && p.IsActive);

            if (plan == null || plan.MonthlyPriceVnd <= 0)
            {
                throw new InvalidOperationException("Gói VIP không tồn tại hoặc không hợp lệ để thanh toán.");
            }

            amountVnd = plan.MonthlyPriceVnd * dto.DurationMonths;
            targetTitle = plan.Name;
            targetId = plan.Code;
        }
        else if (targetType == "TEACHING_PACKAGE")
        {
            if (!Guid.TryParse(targetId, out var packageGuid))
            {
                throw new ArgumentException("Mã gói giảng dạy không hợp lệ.");
            }

            var pkg = await _context.TeachingPackages
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.Id == packageGuid && (p.Status == "OPEN" || p.Status == "PUBLISHED" || p.Status == "APPROVED"), cancellationToken);

            if (pkg == null || pkg.FeeVnd <= 0)
            {
                throw new InvalidOperationException("Gói giảng dạy không tồn tại hoặc chưa mở đăng ký.");
            }

            amountVnd = pkg.FeeVnd;
            targetTitle = pkg.Title;
            teacherId = pkg.TeacherId;
            targetId = pkg.Id.ToString();

        }
        else
        {
            throw new ArgumentException("Loại thanh toán không hợp lệ.");
        }

        var idempotencyKey = string.IsNullOrWhiteSpace(dto.IdempotencyKey) ? null : dto.IdempotencyKey.Trim();
        if (idempotencyKey is { Length: > 128 }) throw new ArgumentException("IdempotencyKey tối đa 128 ký tự.");
        if (idempotencyKey is not null)
        {
            var priorRequest = await _context.VietQrPaymentOrders.FirstOrDefaultAsync(x => x.UserId == studentId && x.IdempotencyKey == idempotencyKey, cancellationToken);
            if (priorRequest is not null)
            {
                if (priorRequest.TargetType != targetType || priorRequest.TargetId != targetId || priorRequest.AmountVnd != amountVnd || priorRequest.PaymentMethod != paymentMethod || priorRequest.DurationMonths != (targetType == "VIP_PLAN" ? dto.DurationMonths : 1))
                    throw new InvalidOperationException("IdempotencyKey đã được dùng cho đơn thanh toán khác.");
                return await MapOrderAsync(priorRequest, cancellationToken);
            }
        }

        if (targetType == "TEACHING_PACKAGE")
        {
            var packageId = Guid.Parse(targetId);
            if (await _context.TeachingPackageEnrollments.AsNoTracking().AnyAsync(e =>
                e.PackageId == packageId && e.StudentId == studentId && (e.Status == "PENDING" || e.Status == "APPROVED"), cancellationToken)
                || await _context.VietQrPaymentOrders.AsNoTracking().AnyAsync(o =>
                    o.UserId == studentId && o.TargetType == "TEACHING_PACKAGE" && o.TargetId == targetId && o.Status == "CONFIRMED", cancellationToken))
                throw new InvalidOperationException("Bạn đã đăng ký hoặc thanh toán cho khóa học này.");

            var package = await _context.TeachingPackages.AsNoTracking().SingleAsync(p => p.Id == packageId, cancellationToken);
            if (!package.LinkedClassId.HasValue || package.StartDate.HasValue && package.StartDate.Value.Date < DateTime.UtcNow.Date
                || package.EndDate.HasValue && package.EndDate.Value.Date < DateTime.UtcNow.Date
                || package.Capacity > 0 && await _context.TeachingPackageEnrollments.CountAsync(e =>
                    e.PackageId == packageId && (e.Status == "PENDING" || e.Status == "APPROVED"), cancellationToken) >= package.Capacity)
                throw new InvalidOperationException("Khóa học chưa sẵn sàng hoặc đã đóng đăng ký.");
        }

        // Reuse a same-method open QR order; wallet checkout supersedes the pending QR order atomically.
        var existingOpenOrder = await _context.VietQrPaymentOrders
            .FirstOrDefaultAsync(o =>
                o.UserId == studentId &&
                o.TargetType == targetType &&
                o.TargetId == targetId &&
                (o.Status == "PENDING" || o.Status == "AWAITING_VERIFICATION"),
                cancellationToken);
        if (existingOpenOrder != null)
        {
            if (existingOpenOrder.Status == "PENDING" && existingOpenOrder.ExpiresAt is { } openExpiry && openExpiry <= DateTime.UtcNow)
            {
                existingOpenOrder.Status = "EXPIRED";
                existingOpenOrder.AdminNote = "Đơn tự hết hạn sau 30 phút.";
                existingOpenOrder.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync(cancellationToken);
            }
            else if (existingOpenOrder.PaymentMethod == paymentMethod && existingOpenOrder.AmountVnd == amountVnd && existingOpenOrder.DurationMonths == (targetType == "VIP_PLAN" ? dto.DurationMonths : 1))
            {
                return await MapOrderAsync(existingOpenOrder, cancellationToken);
            }
            else if (existingOpenOrder.Status == "PENDING")
            {
                existingOpenOrder.Status = existingOpenOrder.ExpiresAt is { } currentExpiry && currentExpiry <= DateTime.UtcNow ? "EXPIRED" : "CANCELLED";
                existingOpenOrder.AdminNote = paymentMethod == "WALLET" ? "Người học chuyển sang thanh toán bằng ví." : "Người học thay đổi thời hạn hoặc phương thức thanh toán.";
                existingOpenOrder.UpdatedAt = DateTime.UtcNow;
                await _context.SaveChangesAsync(cancellationToken);
            }
            else return await MapOrderAsync(existingOpenOrder, cancellationToken);
        }

        var orderCode = $"ZWHQR{DateTime.UtcNow:yyyyMMdd}{Guid.NewGuid().ToString("N")[..8].ToUpperInvariant()}";
        // SePay requires this prefix to receive VietinBank personal account
        // balance notifications. Keep the order code separate for matching.
        var isVietinBank = bank.BankCode.Equals("ICB", StringComparison.OrdinalIgnoreCase)
            || bank.BankCode.Equals("VietinBank", StringComparison.OrdinalIgnoreCase)
            || bank.BankCode == "970415";
        var transferContent = isVietinBank ? $"SEVQR {orderCode}" : orderCode;
        var qrImageUrl =
            $"https://img.vietqr.io/image/{Uri.EscapeDataString(bank.BankCode)}-{Uri.EscapeDataString(bank.AccountNumber)}-{Uri.EscapeDataString(bank.QrTemplate)}.png" +
            $"?amount={(long)Math.Round(amountVnd, MidpointRounding.AwayFromZero)}&addInfo={Uri.EscapeDataString(transferContent)}&accountName={Uri.EscapeDataString(bank.AccountHolder)}";

        var order = new VietQrPaymentOrder
        {
            OrderCode = orderCode,
            IdempotencyKey = idempotencyKey,
            UserId = studentId,
            TargetType = targetType,
            TargetId = targetId,
            TargetTitle = targetTitle,
            TeacherId = teacherId,
            AmountVnd = amountVnd,
            Status = "PENDING",
            PaymentMethod = paymentMethod,
            DurationMonths = targetType == "VIP_PLAN" ? dto.DurationMonths : 1,
            BankCode = bank.BankCode,
            BankName = bank.BankName,
            AccountNumber = bank.AccountNumber,
            AccountHolder = bank.AccountHolder,
            TransferContent = transferContent,
            QrImageUrl = qrImageUrl,
            StudentNote = string.IsNullOrWhiteSpace(dto.StudentNote) ? null : dto.StudentNote.Trim(),
            ExpiresAt = DateTime.UtcNow.AddMinutes(30),
        };

        _context.VietQrPaymentOrders.Add(order);
        await _context.SaveChangesAsync(cancellationToken);

        if (paymentMethod == "WALLET")
        {
            var walletRef = $"WALLET-{order.OrderCode}";
            return await ConfirmOrderCoreAsync(Guid.Empty, order.Id, walletRef, "Paid from wallet", amountVnd, cancellationToken);
        }

        return await MapOrderAsync(order, cancellationToken);
    }

    public async Task<VietQrOrderDto> MarkTransferredAsync(Guid studentId, Guid orderId, SubmitVietQrTransferProofDto dto, CancellationToken cancellationToken = default)
    {
        throw new InvalidOperationException("Báo đã chuyển khoản không còn là bước xác minh. SePay sẽ tự động đối chiếu giao dịch.");
    }

    public async Task<VietQrOrderDto> CancelOrderAsync(Guid studentId, Guid orderId, CancellationToken cancellationToken = default)
    {
        var strategy = _context.Database.IsRelational() ? _context.Database.CreateExecutionStrategy() : null;
        async Task<VietQrOrderDto> CancelCoreAsync()
        {
            await using var tx = _context.Database.IsRelational()
                ? await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken)
                : null;
            var order = await _context.VietQrPaymentOrders.FirstOrDefaultAsync(o => o.Id == orderId && o.UserId == studentId, cancellationToken)
                ?? throw new KeyNotFoundException("Không tìm thấy đơn thanh toán.");
            if (order.Status is "CANCELLED" or "EXPIRED") return await MapOrderAsync(order, cancellationToken);
            if (order.Status != "PENDING") throw new InvalidOperationException($"Đơn thanh toán đang ở trạng thái {order.Status}, không thể hủy.");
            order.Status = order.ExpiresAt is { } expires && expires <= DateTime.UtcNow ? "EXPIRED" : "CANCELLED";
            order.AdminNote = order.Status == "EXPIRED" ? "Đơn tự hết hạn sau 30 phút." : "Người học đã hủy đơn trước khi chuyển khoản.";
            order.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync(cancellationToken);
            if (tx != null) await tx.CommitAsync(cancellationToken);
            return await MapOrderAsync(order, cancellationToken);
        }
        return strategy == null ? await CancelCoreAsync() : await strategy.ExecuteAsync(CancelCoreAsync);
    }

    public async Task<PagedResponse<VietQrOrderDto>> GetMyOrdersAsync(
        Guid studentId,
        int page = 1,
        int pageSize = 20,
        string? status = null,
        CancellationToken cancellationToken = default)
    {
        var query = _context.VietQrPaymentOrders
            .AsNoTracking()
            .Include(o => o.User)
            .Where(o => o.UserId == studentId);

        if (!string.IsNullOrWhiteSpace(status))
        {
            var normalized = status.Trim().ToUpperInvariant();
            query = query.Where(o => o.Status == normalized);
        }

        return await ToPagedAsync(query, page, pageSize, cancellationToken);
    }

    public async Task<VietQrOrderDto?> GetMyOrderByIdAsync(
        Guid studentId,
        Guid orderId,
        CancellationToken cancellationToken = default)
    {
        var order = await _context.VietQrPaymentOrders
            .AsNoTracking()
            .Include(o => o.User)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.UserId == studentId, cancellationToken);

        return order == null ? null : MapToDto(order);
    }

    public async Task<PagedResponse<VietQrOrderDto>> GetAdminOrdersAsync(
        int page = 1,
        int pageSize = 20,
        string? status = null,
        string? targetType = null,
        string? search = null,
        CancellationToken cancellationToken = default)
    {
        var query = _context.VietQrPaymentOrders
            .AsNoTracking()
            .Include(o => o.User)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(status))
        {
            var normalized = status.Trim().ToUpperInvariant();
            query = query.Where(o => o.Status == normalized);
        }

        if (!string.IsNullOrWhiteSpace(targetType))
        {
            var normalizedType = targetType.Trim().ToUpperInvariant();
            query = query.Where(o => o.TargetType == normalizedType);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            query = query.Where(o =>
                o.OrderCode.ToLower().Contains(term) ||
                o.TargetTitle.ToLower().Contains(term) ||
                (o.User.Email != null && o.User.Email.ToLower().Contains(term)) ||
                o.User.DisplayName.ToLower().Contains(term));
        }

        return await ToPagedAsync(query, page, pageSize, cancellationToken);
    }

    public async Task<VietQrOrderDto?> GetAdminOrderByIdAsync(Guid orderId, CancellationToken cancellationToken = default)
    {
        var order = await _context.VietQrPaymentOrders
            .AsNoTracking()
            .Include(o => o.User)
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken);

        return order == null ? null : MapToDto(order);
    }

    public async Task<VietQrOrderDto> ConfirmOrderAsync(
        Guid adminId,
        Guid orderId,
        ReviewVietQrOrderDto dto,
        CancellationToken cancellationToken = default)
    {
        var bankRef = dto.BankTransactionReference?.Trim();
        if (string.IsNullOrWhiteSpace(bankRef))
        {
            throw new ArgumentException("Vui lòng nhập mã giao dịch ngân hàng khi xác nhận thanh toán.");
        }

        if (!_context.Database.IsRelational())
        {
            return await ConfirmOrderCoreAsync(adminId, orderId, bankRef, dto.AdminNote, dto.ConfirmedAmountVnd, cancellationToken);
        }

        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            using var tx = await _context.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
            var result = await ConfirmOrderCoreAsync(adminId, orderId, bankRef, dto.AdminNote, dto.ConfirmedAmountVnd, cancellationToken);
            await tx.CommitAsync(cancellationToken);
            return result;
        });
    }

    private async Task<VietQrOrderDto> ConfirmOrderCoreAsync(
        Guid adminId,
        Guid orderId,
        string bankRef,
        string? adminNote,
        decimal? confirmedAmountVnd,
        CancellationToken cancellationToken)
    {

        var order = await _context.VietQrPaymentOrders
            .Include(o => o.User)
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy đơn thanh toán.");

        if (order.Status == "PENDING" && order.ExpiresAt is { } expiresAt && expiresAt <= DateTime.UtcNow && order.PaymentMethod == "QR")
        {
            order.Status = "CANCELLED";
            order.AdminNote = "Đơn tự hết hạn trước khi xác minh.";
            order.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync(cancellationToken);
            return MapToDto(order);
        }

        if (order.Status is not ("PENDING" or "AWAITING_VERIFICATION" or "RECONCILE_DUPLICATE"))
        {
            throw new InvalidOperationException($"Đơn thanh toán đã ở trạng thái {order.Status}, không thể xác nhận trùng.");
        }

        if (order.TargetType == "WALLET_TOPUP" && confirmedAmountVnd != order.AmountVnd)
            throw new InvalidOperationException("Số tiền đối soát không khớp với số tiền nạp.");
        var duplicateRef = await _context.VietQrPaymentOrders
            .AsNoTracking()
            .AnyAsync(o => o.Id != orderId && o.BankTransactionReference == bankRef, cancellationToken);
        if (duplicateRef)
        {
            throw new InvalidOperationException("Mã giao dịch ngân hàng này đã được sử dụng cho một đơn thanh toán khác.");
        }

        var now = DateTime.UtcNow;
        order.Status = "CONFIRMED";
        order.BankTransactionReference = bankRef;
        order.ReviewedByAdminId = adminId == Guid.Empty ? null : adminId;
        order.ReviewedAt = adminId == Guid.Empty ? null : now;
        order.AdminNote = string.IsNullOrWhiteSpace(adminNote) ? null : adminNote.Trim();
        order.UpdatedAt = now;

        // 1. Fulfill target business action (without double-charging UserWallet.Balance)
        if (order.TargetType == "VIP_PLAN")
        {
            var plans = await _subscriptionService.GetPlansAsync(includeInactive: true, cancellationToken);
            var plan = plans.FirstOrDefault(p => string.Equals(p.Code, order.TargetId, StringComparison.OrdinalIgnoreCase));

            var durationMonths = Math.Clamp(order.DurationMonths, 1, 24);
            var activeSub = await _context.UserSubscriptions
                .Where(s => s.UserId == order.UserId && s.Status == "Active")
                .OrderByDescending(s => s.EndDate)
                .FirstOrDefaultAsync(cancellationToken);

            // If a same-plan term was granted after this order was created, this order belongs
            // to an earlier open-order window (commonly a legacy duplicate). This temporal
            // check also catches terms that have since expired or been replaced. A fresh order
            // created after the prior term began remains a valid renewal.
            var laterSamePlanGrant = await _context.UserSubscriptions
                .AsNoTracking()
                .Where(s => s.UserId == order.UserId && s.Plan == order.TargetId && s.StartDate >= order.CreatedAt)
                .OrderByDescending(s => s.StartDate)
                .FirstOrDefaultAsync(cancellationToken);
            if (laterSamePlanGrant != null)
            {
                order.Status = "REFUND_REQUIRED";
                order.AdminNote = string.IsNullOrWhiteSpace(adminNote)
                    ? "Đơn VietQR trùng: gói VIP đã được kích hoạt từ một lệnh tạo trước đó; cần hoàn tiền thủ công."
                    : adminNote.Trim();
                _context.AuthAuditRecords.Add(new AuthAuditRecord
                {
                    UserId = order.UserId,
                    Action = "VIETQR_VIP_DUPLICATE_TO_REFUND_REQUIRED",
                    Details = JsonSerializer.Serialize(new
                    {
                        ActorId = adminId,
                        order.OrderCode,
                        order.AmountVnd,
                        BankTransactionReference = bankRef,
                        ExistingSubscriptionId = laterSamePlanGrant.Id,
                        order.AdminNote,
                    }),
                });
                await _context.SaveChangesAsync(cancellationToken);
                return MapToDto(order);
            }

            if (activeSub != null && activeSub.Plan == order.TargetId && activeSub.EndDate.HasValue && activeSub.EndDate.Value > now)
            {
                activeSub.EndDate = activeSub.EndDate.Value.AddMonths(durationMonths);
                activeSub.UpdatedAt = now;
            }
            else
            {
                if (activeSub != null)
                {
                    activeSub.Status = "Replaced";
                    activeSub.UpdatedAt = now;
                }

                _context.UserSubscriptions.Add(new UserSubscription
                {
                    UserId = order.UserId,
                    Plan = order.TargetId,
                    Status = "Active",
                    StartDate = now,
                    EndDate = now.AddMonths(durationMonths),
                });
            }
        }
        else if (order.TargetType == "TEACHING_PACKAGE" && Guid.TryParse(order.TargetId, out var packageId))
        {
            var package = await _context.TeachingPackages
                .FirstOrDefaultAsync(p => p.Id == packageId, cancellationToken);
            if (package == null || package.Status is not ("OPEN" or "APPROVED" or "PUBLISHED") || package.FeeVnd != order.AmountVnd ||
                (package.StartDate.HasValue && package.StartDate.Value.Date < now.Date) ||
                (package.EndDate.HasValue && package.EndDate.Value.Date < now.Date))
            {
                await MarkTeachingPackageRefundRequiredAsync(order, adminId, bankRef, adminNote,
                    "Khóa học đã đóng hoặc số tiền thanh toán không còn khớp; cần hoàn tiền thủ công.", cancellationToken);
                return MapToDto(order);
            }

            // Serialize paid course confirmations on the package row so two distinct
            // transfers cannot both claim the last seat in parallel.
            if (_context.Database.IsSqlServer())
            {
                await _context.Database.ExecuteSqlInterpolatedAsync(
                    $"SELECT [Id] FROM [teaching_packages] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {packageId}",
                    cancellationToken);
            }

            var activeEnrollmentCount = await _context.TeachingPackageEnrollments
                .AsNoTracking()
                .CountAsync(e => e.PackageId == packageId && (e.Status == "PENDING" || e.Status == "APPROVED"), cancellationToken);
            if (package.Capacity > 0 && activeEnrollmentCount >= package.Capacity)
            {
                await MarkTeachingPackageRefundRequiredAsync(order, adminId, bankRef, adminNote,
                    "Khóa học đã đủ sĩ số khi xác minh thanh toán; cần hoàn tiền thủ công.", cancellationToken);
                return MapToDto(order);
            }

            var existingEnrollment = await _context.TeachingPackageEnrollments
                .FirstOrDefaultAsync(e => e.PackageId == packageId && e.StudentId == order.UserId, cancellationToken);

            var hasOtherConfirmedOrder = await _context.VietQrPaymentOrders
                .AsNoTracking()
                .AnyAsync(o =>
                    o.Id != order.Id &&
                    o.UserId == order.UserId &&
                    o.TargetType == "TEACHING_PACKAGE" &&
                    o.TargetId == order.TargetId &&
                    o.Status == "CONFIRMED",
                    cancellationToken);

            if (existingEnrollment != null || hasOtherConfirmedOrder)
            {
                // Duplicate paid order: route to REFUND_REQUIRED, do NOT re-activate enrollment
                order.Status = "REFUND_REQUIRED";
                order.AdminNote = string.IsNullOrWhiteSpace(adminNote)
                    ? "Đơn trùng: học viên đã có đăng ký hoặc thanh toán hợp lệ trước đó, chuyển hoàn tiền."
                    : adminNote.Trim();
                _context.AuthAuditRecords.Add(new AuthAuditRecord
                {
                    UserId = order.UserId,
                    Action = "VIETQR_PAYMENT_DUPLICATE_TO_REFUND_REQUIRED",
                    Details = JsonSerializer.Serialize(new { ActorId = adminId, order.OrderCode, order.AmountVnd, BankTransactionReference = bankRef }),
                });
                await _context.SaveChangesAsync(cancellationToken);
                return MapToDto(order);
            }

            var registrar = new ZhongWenHub.Business.Teacher.Services.TeachingPackageService(_context);
            var enrollment = new TeachingPackageEnrollment
            {
                PackageId = packageId,
                StudentId = order.UserId,
                TargetClassId = package.LinkedClassId,
                Status = "APPROVED",
                StudentNote = $"Đã thanh toán VietQR ({order.OrderCode})",
                ReviewedAt = now,
            };
            _context.TeachingPackageEnrollments.Add(enrollment);
            _context.Entry(enrollment).State = EntityState.Detached;
            try
            {
                await registrar.AddStudentToLinkedClassAsync(package, enrollment, cancellationToken);
            }
            catch (InvalidOperationException ex)
            {
                _context.Entry(enrollment).State = EntityState.Detached;
                await MarkTeachingPackageRefundRequiredAsync(order, adminId, bankRef, adminNote, ex.Message, cancellationToken);
                return MapToDto(order);
            }
            _context.TeachingPackageEnrollments.Add(enrollment);
            order.EnrollmentId = enrollment.Id;
        }

        // 2. Reuse wallet_transactions ledger with Amount=0 so wallet balance is NOT debited twice
        var wallet = await _context.UserWallets.FirstOrDefaultAsync(w => w.UserId == order.UserId, cancellationToken);
        if (wallet == null)
        {
            wallet = new UserWallet { UserId = order.UserId, Balance = 0m, Currency = "VND" };
            _context.UserWallets.Add(wallet);
            await _context.SaveChangesAsync(cancellationToken);
        }

        var balanceBefore = wallet.Balance;
        if (order.TargetType == "WALLET_TOPUP") wallet.Balance += order.AmountVnd;
        else if (order.PaymentMethod == "WALLET")
        {
            if (wallet.Balance < order.AmountVnd) throw new InvalidOperationException("Số dư ví không đủ để thanh toán đơn hàng.");
            wallet.Balance -= order.AmountVnd;
        }
        var ledgerTx = new WalletTransaction
        {
            WalletId = wallet.Id,
            UserId = order.UserId,
            Amount = order.TargetType == "WALLET_TOPUP" ? order.AmountVnd : order.PaymentMethod == "WALLET" ? -order.AmountVnd : 0m,
            BalanceBefore = balanceBefore,
            BalanceAfter = wallet.Balance,
            TransactionType = order.TargetType == "WALLET_TOPUP" ? "VIETQR_TOPUP" : order.TargetType == "VIP_PLAN" ? "VIETQR_VIP_PAYMENT" : "VIETQR_PACKAGE_PAYMENT",
            Status = "COMPLETED",
            PaymentProvider = order.PaymentMethod == "WALLET" ? "WALLET" : "VIETQR",
            ReferenceCode = order.OrderCode,
            CompletedAt = now,
            PerformedByAdminId = adminId,
            Reason = $"Xác nhận VietQR {order.AmountVnd:N0} ₫ cho {order.TargetTitle}",
            MetadataJson = JsonSerializer.Serialize(new { order.OrderCode, order.TargetType, order.TargetId, order.AmountVnd }),
        };
        _context.WalletTransactions.Add(ledgerTx);
        order.WalletTransactionId = ledgerTx.Id;

        if (adminId != Guid.Empty) _context.AuthAuditRecords.Add(new AuthAuditRecord
        {
            UserId = order.UserId,
            Action = "VIETQR_PAYMENT_CONFIRMED",
            Details = JsonSerializer.Serialize(new { ActorId = adminId, order.OrderCode, order.AmountVnd, LedgerTxId = ledgerTx.Id, Note = order.AdminNote ?? "Đối chiếu sao kê hợp lệ" }),
        });

        try
        {
            await _context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new InvalidOperationException("Đơn thanh toán vừa được xử lý đồng thời bởi một yêu cầu khác.");
        }
        catch (DbUpdateException)
        {
            throw new InvalidOperationException("Mã giao dịch ngân hàng bị trùng hoặc không hợp lệ.");
        }

        return MapToDto(order);
    }

    private async Task MarkTeachingPackageRefundRequiredAsync(
        VietQrPaymentOrder order,
        Guid adminId,
        string bankRef,
        string? adminNote,
        string reason,
        CancellationToken cancellationToken)
    {
        order.Status = "REFUND_REQUIRED";
        order.BankTransactionReference = bankRef;
        order.ReviewedByAdminId = adminId;
        order.ReviewedAt = DateTime.UtcNow;
        order.AdminNote = string.IsNullOrWhiteSpace(adminNote) ? reason : $"{adminNote.Trim()} — {reason}";
        order.UpdatedAt = DateTime.UtcNow;
        if (adminId != Guid.Empty) _context.AuthAuditRecords.Add(new AuthAuditRecord
        {
            UserId = order.UserId,
            Action = "VIETQR_PACKAGE_INELIGIBLE_TO_REFUND_REQUIRED",
            Details = JsonSerializer.Serialize(new { ActorId = adminId, order.OrderCode, order.AmountVnd, BankTransactionReference = bankRef, order.AdminNote }),
        });
        await _context.SaveChangesAsync(cancellationToken);
    }

    public async Task<VietQrOrderDto> RejectOrderAsync(
        Guid adminId,
        Guid orderId,
        ReviewVietQrOrderDto dto,
        CancellationToken cancellationToken = default)
    {
        var order = await _context.VietQrPaymentOrders
            .Include(o => o.User)
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy đơn thanh toán.");

        if (order.Status is not ("PENDING" or "AWAITING_VERIFICATION"))
        {
            throw new InvalidOperationException($"Đơn thanh toán đã ở trạng thái {order.Status}, không thể từ chối.");
        }

        var now = DateTime.UtcNow;
        order.Status = "REJECTED";
        order.ReviewedByAdminId = adminId;
        order.ReviewedAt = now;
        order.AdminNote = string.IsNullOrWhiteSpace(dto.AdminNote) ? "Không khớp sao kê ngân hàng." : dto.AdminNote.Trim();
        order.UpdatedAt = now;

        _context.AuthAuditRecords.Add(new AuthAuditRecord
        {
            UserId = order.UserId,
            Action = "VIETQR_PAYMENT_REJECTED",
            Details = JsonSerializer.Serialize(new { ActorId = adminId, order.OrderCode, Reason = order.AdminNote }),
        });

        await _context.SaveChangesAsync(cancellationToken);
        return MapToDto(order);
    }

    public async Task<VietQrOrderDto> ReconcileDuplicateCancelAsync(
        Guid adminId,
        Guid orderId,
        ReviewVietQrOrderDto dto,
        CancellationToken cancellationToken = default)
    {
        var order = await _context.VietQrPaymentOrders
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy đơn thanh toán.");

        if (order.Status != "RECONCILE_DUPLICATE")
        {
            throw new InvalidOperationException($"Chỉ đơn ở trạng thái RECONCILE_DUPLICATE mới có thể hủy đối soát (hiện tại: {order.Status}).");
        }

        var now = DateTime.UtcNow;
        order.Status = "CANCELLED";
        order.ReviewedByAdminId = adminId;
        order.ReviewedAt = now;
        order.AdminNote = string.IsNullOrWhiteSpace(dto.AdminNote)
            ? "Admin đối soát: xác minh chưa nhận được tiền, đóng đơn trùng."
            : dto.AdminNote.Trim();
        order.UpdatedAt = now;

        _context.AuthAuditRecords.Add(new AuthAuditRecord
        {
            UserId = adminId,
            Action = "VIETQR_DUPLICATE_CANCELLED",
            Details = JsonSerializer.Serialize(new
            {
                orderId = order.Id,
                order.OrderCode,
                studentUserId = order.UserId,
                order.AmountVnd,
                order.AdminNote,
            }),
        });

        await _context.SaveChangesAsync(cancellationToken);
        return await MapOrderAsync(order, cancellationToken);
    }

    public async Task<VietQrOrderDto> ReconcileDuplicateToRefundRequiredAsync(
        Guid adminId,
        Guid orderId,
        ReviewVietQrOrderDto dto,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.BankTransactionReference))
        {
            throw new ArgumentException("Vui lòng nhập mã giao dịch ngân hàng khi ghi nhận đã nhận tiền trùng.");
        }

        var bankRef = dto.BankTransactionReference.Trim();
        var order = await _context.VietQrPaymentOrders
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy đơn thanh toán.");

        if (order.Status != "RECONCILE_DUPLICATE")
        {
            throw new InvalidOperationException($"Chỉ đơn ở trạng thái RECONCILE_DUPLICATE mới có thể chuyển chờ hoàn tiền (hiện tại: {order.Status}).");
        }

        var duplicateRef = await _context.VietQrPaymentOrders
            .AsNoTracking()
            .AnyAsync(o => o.Id != orderId && o.BankTransactionReference == bankRef, cancellationToken);
        if (duplicateRef)
        {
            throw new InvalidOperationException("Mã giao dịch ngân hàng này đã được sử dụng cho một đơn thanh toán khác.");
        }

        var now = DateTime.UtcNow;
        order.Status = "REFUND_REQUIRED";
        order.BankTransactionReference = bankRef;
        order.ReviewedByAdminId = adminId;
        order.ReviewedAt = now;
        order.AdminNote = string.IsNullOrWhiteSpace(dto.AdminNote)
            ? "Admin đối soát: đã nhận tiền trùng, chuyển quy trình hoàn tiền thủ công."
            : dto.AdminNote.Trim();
        order.UpdatedAt = now;

        _context.AuthAuditRecords.Add(new AuthAuditRecord
        {
            UserId = adminId,
            Action = "VIETQR_DUPLICATE_TO_REFUND_REQUIRED",
            Details = JsonSerializer.Serialize(new
            {
                orderId = order.Id,
                order.OrderCode,
                studentUserId = order.UserId,
                order.AmountVnd,
                bankTransactionReference = bankRef,
                order.AdminNote,
            }),
        });

        await _context.SaveChangesAsync(cancellationToken);
        return await MapOrderAsync(order, cancellationToken);
    }

    public async Task<VietQrOrderDto> MarkRefundedAsync(
        Guid adminId,
        Guid orderId,
        RefundVietQrOrderDto dto,
        CancellationToken cancellationToken = default)
    {
        var refundRef = dto.RefundReference?.Trim();
        if (string.IsNullOrWhiteSpace(refundRef))
        {
            throw new ArgumentException("Vui lòng nhập mã tham chiếu hoàn tiền.");
        }

        var order = await _context.VietQrPaymentOrders
            .Include(o => o.User)
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy đơn thanh toán.");

        if (!string.Equals(order.Status, "REFUND_REQUIRED", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException($"Chỉ có thể xác nhận hoàn tiền cho đơn ở trạng thái REFUND_REQUIRED (hiện tại: {order.Status}).");
        }

        var duplicateRefundRef = await _context.VietQrPaymentOrders
            .AsNoTracking()
            .AnyAsync(o => o.Id != orderId && o.RefundReference == refundRef, cancellationToken);
        if (duplicateRefundRef)
        {
            throw new InvalidOperationException("Mã tham chiếu hoàn tiền này đã được sử dụng cho một đơn khác.");
        }

        var now = DateTime.UtcNow;
        order.Status = "REFUNDED";
        order.RefundReference = refundRef;
        order.RefundedByAdminId = adminId;
        order.RefundedAt = now;
        order.RefundNote = string.IsNullOrWhiteSpace(dto.RefundNote) ? "Đã hoàn tiền thủ công cho học viên." : dto.RefundNote.Trim();
        order.UpdatedAt = now;

        _context.AuthAuditRecords.Add(new AuthAuditRecord
        {
            UserId = order.UserId,
            Action = "VIETQR_PAYMENT_REFUNDED",
            Details = JsonSerializer.Serialize(new { ActorId = adminId, order.OrderCode, order.AmountVnd, RefundReference = refundRef, Note = order.RefundNote }),
        });

        await _context.SaveChangesAsync(cancellationToken);
        return MapToDto(order);
    }

    public Task<VietQrRevenueSummaryDto> GetAdminRevenueSummaryAsync(CancellationToken cancellationToken = default)
    {
        return BuildRevenueSummaryAsync(_context.VietQrPaymentOrders.AsNoTracking(), cancellationToken);
    }

    public async Task<PagedResponse<VietQrOrderDto>> GetTeacherPackageOrdersAsync(
        Guid teacherId,
        int page = 1,
        int pageSize = 20,
        string? status = null,
        CancellationToken cancellationToken = default)
    {
        var query = _context.VietQrPaymentOrders
            .AsNoTracking()
            .Include(o => o.User)
            .Where(o => o.TargetType == "TEACHING_PACKAGE" && o.TeacherId == teacherId);

        if (!string.IsNullOrWhiteSpace(status))
        {
            var normalized = status.Trim().ToUpperInvariant();
            query = query.Where(o => o.Status == normalized);
        }

        return await ToPagedAsync(query, page, pageSize, cancellationToken);
    }

    public Task<VietQrRevenueSummaryDto> GetTeacherRevenueSummaryAsync(
        Guid teacherId,
        CancellationToken cancellationToken = default)
    {
        var query = _context.VietQrPaymentOrders
            .AsNoTracking()
            .Where(o => o.TargetType == "TEACHING_PACKAGE" && o.TeacherId == teacherId);

        return BuildRevenueSummaryAsync(query, cancellationToken);
    }

    private static async Task<VietQrRevenueSummaryDto> BuildRevenueSummaryAsync(
        IQueryable<VietQrPaymentOrder> query,
        CancellationToken cancellationToken)
    {
        var items = await query
            .Select(o => new { o.Status, o.TargetType, o.AmountVnd })
            .ToListAsync(cancellationToken);

        return new VietQrRevenueSummaryDto
        {
            TotalConfirmedRevenueVnd = items.Where(x => x.Status == "CONFIRMED" && x.TargetType != "WALLET_TOPUP").Sum(x => x.AmountVnd),
            ConfirmedOrdersCount = items.Count(x => x.Status == "CONFIRMED"),
            AwaitingVerificationCount = items.Count(x => x.Status == "AWAITING_VERIFICATION"),
            PendingCount = items.Count(x => x.Status == "PENDING"),
            RejectedCount = items.Count(x => x.Status == "REJECTED"),
            RefundRequiredCount = items.Count(x => x.Status == "REFUND_REQUIRED"),
            RefundRequiredAmountVnd = items.Where(x => x.Status == "REFUND_REQUIRED").Sum(x => x.AmountVnd),
            RefundedCount = items.Count(x => x.Status == "REFUNDED"),
            RefundedAmountVnd = items.Where(x => x.Status == "REFUNDED").Sum(x => x.AmountVnd),
            ReconcileDuplicateCount = items.Count(x => x.Status == "RECONCILE_DUPLICATE"),
            ReconcileDuplicateAmountVnd = items.Where(x => x.Status == "RECONCILE_DUPLICATE").Sum(x => x.AmountVnd),
            VipRevenueVnd = items.Where(x => x.Status == "CONFIRMED" && x.TargetType == "VIP_PLAN").Sum(x => x.AmountVnd),
            TeachingPackageRevenueVnd = items.Where(x => x.Status == "CONFIRMED" && x.TargetType == "TEACHING_PACKAGE").Sum(x => x.AmountVnd),
        };
    }

    private async Task<VietQrOrderDto> MapOrderAsync(VietQrPaymentOrder order, CancellationToken cancellationToken)
    {
        var user = await _context.Users
            .AsNoTracking()
            .Where(u => u.Id == order.UserId)
            .Select(u => new { u.Email, u.DisplayName })
            .FirstOrDefaultAsync(cancellationToken);

        var dto = MapToDto(order);
        if (user != null)
        {
            dto.UserEmail = user.Email ?? string.Empty;
            dto.UserDisplayName = user.DisplayName ?? string.Empty;
        }
        return dto;
    }

    private static async Task<PagedResponse<VietQrOrderDto>> ToPagedAsync(
        IQueryable<VietQrPaymentOrder> query,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var total = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderByDescending(o => o.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new PagedResponse<VietQrOrderDto>
        {
            Items = rows.Select(MapToDto).ToList(),
            PageNumber = page,
            PageSize = pageSize,
            TotalItems = total,
        };
    }

    // SQL Server does not preserve DateTime.Kind for UTC datetime2 columns.
    private static DateTime AsUtc(DateTime value) => DateTime.SpecifyKind(value, DateTimeKind.Utc);
    private static DateTime? AsUtc(DateTime? value) => value.HasValue ? AsUtc(value.Value) : null;

    private static VietQrOrderDto MapToDto(VietQrPaymentOrder o) => new()
    {
        Id = o.Id,
        OrderCode = o.OrderCode,
        UserId = o.UserId,
        UserEmail = o.User?.Email ?? string.Empty,
        UserDisplayName = o.User?.DisplayName ?? string.Empty,
        TargetType = o.TargetType,
        TargetId = o.TargetId,
        TargetTitle = o.TargetTitle,
        TeacherId = o.TeacherId,
        EnrollmentId = o.EnrollmentId,
        AmountVnd = o.AmountVnd,
        PaymentMethod = o.PaymentMethod,
        DurationMonths = o.DurationMonths,
        Status = o.Status,
        BankCode = o.BankCode,
        BankName = o.BankName,
        AccountNumber = o.AccountNumber,
        AccountHolder = o.AccountHolder,
        TransferContent = o.TransferContent,
        QrImageUrl = o.QrImageUrl,
        StudentTransferredAt = AsUtc(o.StudentTransferredAt),
        ExpiresAt = AsUtc(o.ExpiresAt),
        StudentNote = o.StudentNote,
        ReviewedByAdminId = o.ReviewedByAdminId,
        ReviewedAt = AsUtc(o.ReviewedAt),
        AdminNote = o.AdminNote,
        BankTransactionReference = o.BankTransactionReference,
        RefundReference = o.RefundReference,
        RefundedByAdminId = o.RefundedByAdminId,
        RefundedAt = AsUtc(o.RefundedAt),
        RefundNote = o.RefundNote,
        WalletTransactionId = o.WalletTransactionId,
        CreatedAt = AsUtc(o.CreatedAt),
        UpdatedAt = AsUtc(o.UpdatedAt),
    };
}
