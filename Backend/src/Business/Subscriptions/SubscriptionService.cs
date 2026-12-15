using System.Data;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Subscriptions;

public sealed class SubscriptionService : ISubscriptionService
{
    public const string PlansSettingKey = "vip_subscription_plans_json";

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private static readonly IReadOnlyDictionary<string, bool> FreeDefaultEntitlements = new Dictionary<string, bool>
    {
        ["flashcard"] = true,
        ["saved_vocabulary"] = true,
        ["grammar"] = true,
        ["video_learning"] = true,
        ["basic_exercises"] = true,
        ["ai_personalized_exercises"] = false,
        ["ai_conversation"] = false,
        ["ai_tutor"] = true,
        ["ai_error_analysis"] = false,
    };

    private static readonly IReadOnlyDictionary<string, bool> BasicDefaultEntitlements = new Dictionary<string, bool>
    {
        ["flashcard"] = true,
        ["saved_vocabulary"] = true,
        ["grammar"] = true,
        ["video_learning"] = true,
        ["basic_exercises"] = true,
        ["ai_personalized_exercises"] = true,
        ["ai_conversation"] = true,
        ["ai_tutor"] = true,
        ["ai_error_analysis"] = false,
    };

    private static readonly IReadOnlyDictionary<string, bool> PremiumDefaultEntitlements = new Dictionary<string, bool>
    {
        ["flashcard"] = true,
        ["saved_vocabulary"] = true,
        ["grammar"] = true,
        ["video_learning"] = true,
        ["basic_exercises"] = true,
        ["ai_personalized_exercises"] = true,
        ["ai_conversation"] = true,
        ["ai_tutor"] = true,
        ["ai_error_analysis"] = true,
    };

    private static readonly IReadOnlyDictionary<string, int> FreeDefaultFeatureDailyLimits = new Dictionary<string, int>
    {
        ["ai_tutor"] = 10, ["ai_personalized_exercises"] = 0, ["ai_conversation"] = 0, ["ai_error_analysis"] = 0
    };
    private static readonly IReadOnlyDictionary<string, int> BasicDefaultFeatureDailyLimits = new Dictionary<string, int>
    {
        ["ai_tutor"] = 50, ["ai_personalized_exercises"] = 20, ["ai_conversation"] = 30, ["ai_error_analysis"] = 0
    };
    private static readonly IReadOnlyDictionary<string, int> PremiumDefaultFeatureDailyLimits = new Dictionary<string, int>
    {
        ["ai_tutor"] = -1, ["ai_personalized_exercises"] = -1, ["ai_conversation"] = -1, ["ai_error_analysis"] = 20
    };

    private static IReadOnlyDictionary<string, int> ResolveFeatureDailyLimits(string code, IReadOnlyDictionary<string, int>? custom)
    {
        var defaults = code.Equals("Premium", StringComparison.OrdinalIgnoreCase)
            ? PremiumDefaultFeatureDailyLimits
            : code.Equals("Basic", StringComparison.OrdinalIgnoreCase)
                ? BasicDefaultFeatureDailyLimits
                : FreeDefaultFeatureDailyLimits;
        var result = new Dictionary<string, int>(defaults);
        if (custom is not null)
            foreach (var kv in custom)
                if (defaults.ContainsKey(kv.Key))
                    result[kv.Key] = Math.Clamp(kv.Value, -1, 10000);
        return result;
    }

    private static IReadOnlyDictionary<string, bool> ResolveFeatureEntitlements(string code, IReadOnlyDictionary<string, bool>? custom)
    {
        var defaults = code.Equals("Premium", StringComparison.OrdinalIgnoreCase)
            ? PremiumDefaultEntitlements
            : code.Equals("Basic", StringComparison.OrdinalIgnoreCase)
                ? BasicDefaultEntitlements
                : FreeDefaultEntitlements;

        if (custom == null || custom.Count == 0)
            return new Dictionary<string, bool>(defaults);

        var merged = new Dictionary<string, bool>(defaults);
        foreach (var kv in custom)
        {
            if (defaults.ContainsKey(kv.Key))
                merged[kv.Key] = kv.Value;
        }
        return merged;
    }

    private static readonly IReadOnlyList<SubscriptionPlanDto> DefaultPlanCatalog =
    [
        new SubscriptionPlanDto(
            Code: "Free",
            Name: "Miễn phí",
            Description: "Khởi đầu học tiếng Trung HSK với giáo trình chuẩn và công cụ cơ bản.",
            MonthlyPriceVnd: 0m,
            AiTutorDailyLimit: 10,
            MockExamMonthlyLimit: 2,
            HasAdvancedAiPath: false,
            HasPriorityAiGrading: false,
            IsAdFree: false,
            Features:
            [
                "Giáo trình HSK 1–6 & Flashcard từ vựng",
                "10 lượt hỏi AI Tutor mỗi ngày",
                "2 đề thi thử HSK mỗi tháng"
            ],
            DefaultDurationMonths: 1,
            IsActive: true,
            FeatureEntitlements: FreeDefaultEntitlements,
            FeatureDailyLimits: FreeDefaultFeatureDailyLimits),
        new SubscriptionPlanDto(
            Code: "Basic",
            Name: "VIP Basic",
            Description: "Tăng tốc luyện thi HSK với AI lộ trình cá nhân và giới hạn mở rộng.",
            MonthlyPriceVnd: 99000m,
            AiTutorDailyLimit: 50,
            MockExamMonthlyLimit: 10,
            HasAdvancedAiPath: true,
            HasPriorityAiGrading: false,
            IsAdFree: false,
            Features:
            [
                "50 lượt hỏi AI Tutor mỗi ngày",
                "10 đề thi thử HSK mỗi tháng",
                "Lộ trình học tập AI cá nhân hóa",
                "Giới hạn AI rộng hơn gói miễn phí"
            ],
            DefaultDurationMonths: 1,
            IsActive: true,
            FeatureEntitlements: BasicDefaultEntitlements,
            FeatureDailyLimits: BasicDefaultFeatureDailyLimits),
        new SubscriptionPlanDto(
            Code: "Premium",
            Name: "VIP Premium",
            Description: "Toàn quyền không giới hạn mọi tính năng AI, thi thử và chấm bài ưu tiên.",
            MonthlyPriceVnd: 199000m,
            AiTutorDailyLimit: -1,
            MockExamMonthlyLimit: -1,
            HasAdvancedAiPath: true,
            HasPriorityAiGrading: true,
            IsAdFree: false,
            Features:
            [
                "AI Tutor không giới hạn lượt mỗi ngày",
                "Đề thi thử HSK không giới hạn",
                "Chấm điểm AI Speaking & Writing ưu tiên",
                "Lộ trình học tập AI nâng cao"
            ],
            DefaultDurationMonths: 1,
            IsActive: true,
            FeatureEntitlements: PremiumDefaultEntitlements,
            FeatureDailyLimits: PremiumDefaultFeatureDailyLimits)
    ];

    private readonly ApplicationDbContext _dbContext;
    private readonly ILogger<SubscriptionService> _logger;

    public SubscriptionService(ApplicationDbContext dbContext, ILogger<SubscriptionService> logger)
    {
        _dbContext = dbContext;
        _logger = logger;
    }

    public IReadOnlyList<SubscriptionPlanDto> GetPlans() => DefaultPlanCatalog;

    public async Task<IReadOnlyList<SubscriptionPlanDto>> GetPlansAsync(
        bool includeInactive = false,
        CancellationToken cancellationToken = default)
    {
        var catalog = await LoadCatalogAsync(cancellationToken);
        return includeInactive
            ? catalog
            : catalog.Where(p => p.IsActive).ToList();
    }

    public async Task<SubscriptionPlanDto> UpdateAdminPlanAsync(
        string planCode,
        UpdateAdminSubscriptionPlanDto dto,
        CancellationToken cancellationToken = default)
    {
        var catalog = (await LoadCatalogAsync(cancellationToken)).ToList();
        var index = catalog.FindIndex(p => string.Equals(p.Code, planCode?.Trim(), StringComparison.OrdinalIgnoreCase));
        if (index < 0)
        {
            throw new KeyNotFoundException($"Không tìm thấy gói VIP '{planCode}'. Chỉ hỗ trợ 3 gói: Free, Basic, Premium.");
        }

        if (string.IsNullOrWhiteSpace(dto.Name) || dto.Name.Trim().Length > 100)
        {
            throw new ArgumentException("Tên gói phải từ 1 đến 100 ký tự.", nameof(dto.Name));
        }

        if (dto.MonthlyPriceVnd < 0)
        {
            throw new ArgumentException("Giá gói không được âm.", nameof(dto.MonthlyPriceVnd));
        }

        if (dto.DefaultDurationMonths is < 1 or > 24)
        {
            throw new ArgumentException("Thời hạn mặc định phải từ 1 đến 24 tháng.", nameof(dto.DefaultDurationMonths));
        }

        var existing = catalog[index];
        var isFreePlan = string.Equals(existing.Code, "Free", StringComparison.OrdinalIgnoreCase);

        var updated = existing with
        {
            Name = dto.Name.Trim(),
            Description = dto.Description?.Trim() ?? string.Empty,
            MonthlyPriceVnd = isFreePlan ? 0m : dto.MonthlyPriceVnd,
            DefaultDurationMonths = dto.DefaultDurationMonths,
            IsActive = isFreePlan || dto.IsActive,
            AiTutorDailyLimit = dto.AiTutorDailyLimit,
            MockExamMonthlyLimit = dto.MockExamMonthlyLimit,
            HasAdvancedAiPath = dto.HasAdvancedAiPath,
            HasPriorityAiGrading = dto.HasPriorityAiGrading,
            IsAdFree = false,
            Features = dto.Features is { Count: > 0 }
                ? dto.Features.Where(f => !string.IsNullOrWhiteSpace(f)).Select(f => f.Trim()).ToList()
                : existing.Features,
            FeatureEntitlements = ResolveFeatureEntitlements(existing.Code, dto.FeatureEntitlements ?? existing.FeatureEntitlements),
            FeatureDailyLimits = ResolveFeatureDailyLimits(existing.Code, dto.FeatureDailyLimits ?? existing.FeatureDailyLimits)
        };

        catalog[index] = updated;

        var serialized = JsonSerializer.Serialize(catalog, JsonOptions);
        var setting = await _dbContext.SystemSettings
            .FirstOrDefaultAsync(s => s.Key == PlansSettingKey, cancellationToken);

        if (setting == null)
        {
            _dbContext.SystemSettings.Add(new SystemSetting
            {
                Key = PlansSettingKey,
                Value = serialized,
                Description = "Cấu hình 3 gói VIP (Free, Basic, Premium)",
                UpdatedAt = DateTime.UtcNow
            });
        }
        else
        {
            setting.Value = serialized;
            setting.UpdatedAt = DateTime.UtcNow;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        return updated;
    }

    public async Task<UserSubscriptionSummaryDto> GetMySubscriptionAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var catalog = await LoadCatalogAsync(cancellationToken);
        var subscription = await _dbContext.UserSubscriptions
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);

        var wallet = await _dbContext.UserWallets
            .AsNoTracking()
            .FirstOrDefaultAsync(w => w.UserId == userId, cancellationToken);

        var summary = BuildSummary(subscription, wallet, catalog);
        var requestsUsedToday = await _dbContext.AiUsageLogs
            .AsNoTracking()
            .CountAsync(x => x.UserId == userId && x.CreatedAt >= DateTime.UtcNow.Date && x.Success && x.Feature == "AI_TUTOR", cancellationToken);
        var featureUsage = await _dbContext.AiUsageLogs
            .AsNoTracking()
            .Where(x => x.UserId == userId && x.CreatedAt >= DateTime.UtcNow.Date && x.Success)
            .GroupBy(x => x.Feature)
            .Select(g => new { Feature = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Feature, x => x.Count, cancellationToken);
        var featureRequestsUsedToday = new Dictionary<string, int>
        {
            ["ai_tutor"] = featureUsage.GetValueOrDefault("AI_TUTOR"),
            ["ai_personalized_exercises"] = featureUsage.GetValueOrDefault("AI_EXERCISE_GEN"),
            // A voice turn can generate separate STT/TTS usage rows. Count those
            // against the same conversation allowance so the audio endpoints
            // cannot bypass the configured daily quota.
            ["ai_conversation"] = featureUsage.GetValueOrDefault("AI_CONVERSATION")
                + featureUsage.GetValueOrDefault("AI_CONVERSATION_STT")
                + featureUsage.GetValueOrDefault("AI_CONVERSATION_TTS"),
            ["ai_error_analysis"] = featureUsage.GetValueOrDefault("AI_ERROR_ANALYSIS")
        };
        var monthStartUtc = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var mockExamAttemptsUsedThisMonth = await _dbContext.StudentExamAttempts
            .AsNoTracking()
            .CountAsync(x => x.UserId == userId && x.StartedAt >= monthStartUtc && x.Exam != null && x.Exam.ExamType == "MOCK", cancellationToken);
        return summary with
        {
            Entitlements = summary.Entitlements with
            {
                AiTutorRequestsUsedToday = requestsUsedToday,
                FeatureRequestsUsedToday = featureRequestsUsedToday,
                MockExamAttemptsUsedThisMonth = mockExamAttemptsUsedThisMonth
            }
        };
    }

    public async Task<SubscriptionEntitlementsDto> GetEntitlementsAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var summary = await GetMySubscriptionAsync(userId, cancellationToken);
        return summary.Entitlements;
    }

    public async Task<SubscriptionActionResultDto> UpgradeAsync(
        Guid userId,
        UpgradeSubscriptionRequestDto request,
        CancellationToken cancellationToken = default)
    {
        var catalog = await LoadCatalogAsync(cancellationToken);
        var targetPlan = FindPaidPlan(request.Plan, catalog);
        if (targetPlan == null)
        {
            return SubscriptionActionResultDto.Failed(400, "Gói không hợp lệ", "Vui lòng chọn gói 'Basic' hoặc 'Premium'.");
        }

        if (!targetPlan.IsActive)
        {
            return SubscriptionActionResultDto.Failed(400, "Gói tạm ngừng mở bán", $"Gói {targetPlan.Name} hiện đang tạm khóa.");
        }

        if (request.DurationMonths is < 1 or > 24)
        {
            return SubscriptionActionResultDto.Failed(400, "Thời hạn không hợp lệ", "Thời hạn đăng ký phải từ 1 đến 24 tháng.");
        }

        return await ExecuteWalletPurchaseAsync(
            userId,
            targetPlan,
            catalog,
            request.DurationMonths,
            request.IdempotencyKey,
            isRenewal: false,
            cancellationToken);
    }

    public async Task<SubscriptionActionResultDto> RenewAsync(
        Guid userId,
        RenewSubscriptionRequestDto request,
        CancellationToken cancellationToken = default)
    {
        if (request.DurationMonths is < 1 or > 24)
        {
            return SubscriptionActionResultDto.Failed(400, "Thời hạn không hợp lệ", "Thời hạn gia hạn phải từ 1 đến 24 tháng.");
        }

        var catalog = await LoadCatalogAsync(cancellationToken);
        var existing = await _dbContext.UserSubscriptions
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);

        var currentPlan = existing != null ? FindPaidPlan(existing.Plan, catalog) : null;
        if (currentPlan == null)
        {
            return SubscriptionActionResultDto.Failed(400, "Không thể gia hạn", "Bạn đang sử dụng gói Miễn phí. Vui lòng chọn nâng cấp lên Basic hoặc Premium.");
        }

        if (!currentPlan.IsActive)
        {
            return SubscriptionActionResultDto.Failed(400, "Gói tạm ngừng gia hạn", $"Gói {currentPlan.Name} hiện đang tạm khóa.");
        }

        return await ExecuteWalletPurchaseAsync(
            userId,
            currentPlan,
            catalog,
            request.DurationMonths,
            request.IdempotencyKey,
            isRenewal: true,
            cancellationToken);
    }

    public async Task<SubscriptionActionResultDto> CancelAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var catalog = await LoadCatalogAsync(cancellationToken);
        var subscription = await _dbContext.UserSubscriptions
            .FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);

        if (subscription == null || string.Equals(subscription.Plan, "Free", StringComparison.OrdinalIgnoreCase))
        {
            return SubscriptionActionResultDto.Failed(400, "Không có gói trả phí", "Tài khoản hiện đang ở gói Miễn phí.");
        }

        var now = DateTime.UtcNow;
        if (subscription.EndDate.HasValue && subscription.EndDate.Value <= now)
        {
            subscription.Status = "EXPIRED";
            subscription.UpdatedAt = now;
            await _dbContext.SaveChangesAsync(cancellationToken);
            return SubscriptionActionResultDto.Failed(400, "Gói đã hết hạn", "Gói VIP của bạn đã hết hạn.");
        }

        if (string.Equals(subscription.Status, "CANCELLED", StringComparison.OrdinalIgnoreCase))
        {
            var walletExisting = await _dbContext.UserWallets.AsNoTracking().FirstOrDefaultAsync(w => w.UserId == userId, cancellationToken);
            return SubscriptionActionResultDto.Succeeded(BuildSummary(subscription, walletExisting, catalog));
        }

        subscription.Status = "CANCELLED";
        subscription.UpdatedAt = now;
        await _dbContext.SaveChangesAsync(cancellationToken);

        var wallet = await _dbContext.UserWallets.AsNoTracking().FirstOrDefaultAsync(w => w.UserId == userId, cancellationToken);
        return SubscriptionActionResultDto.Succeeded(BuildSummary(subscription, wallet, catalog));
    }

    private async Task<IReadOnlyList<SubscriptionPlanDto>> LoadCatalogAsync(CancellationToken cancellationToken)
    {
        var setting = await _dbContext.SystemSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == PlansSettingKey, cancellationToken);

        if (setting != null && !string.IsNullOrWhiteSpace(setting.Value))
        {
            try
            {
                var parsed = JsonSerializer.Deserialize<List<SubscriptionPlanDto>>(setting.Value, JsonOptions);
                if (parsed is { Count: 3 })
                {
                    return parsed.Select(plan => plan with
                    {
                        IsAdFree = false,
                        FeatureEntitlements = ResolveFeatureEntitlements(plan.Code, plan.FeatureEntitlements),
                        FeatureDailyLimits = ResolveFeatureDailyLimits(plan.Code, plan.FeatureDailyLimits)
                    }).ToList();
                }
            }
            catch
            {
                // Fallback to default catalog if stored JSON is malformed
            }
        }

        return DefaultPlanCatalog.Select(plan => plan with
        {
            IsAdFree = false,
            FeatureEntitlements = ResolveFeatureEntitlements(plan.Code, plan.FeatureEntitlements),
            FeatureDailyLimits = ResolveFeatureDailyLimits(plan.Code, plan.FeatureDailyLimits)
        }).ToList();
    }

    private async Task<SubscriptionActionResultDto> ExecuteWalletPurchaseAsync(
        Guid userId,
        SubscriptionPlanDto plan,
        IReadOnlyList<SubscriptionPlanDto> catalog,
        int durationMonths,
        string? idempotencyKey,
        bool isRenewal,
        CancellationToken cancellationToken)
    {
        var sanitizedKey = string.IsNullOrWhiteSpace(idempotencyKey) ? null : idempotencyKey.Trim();
        if (sanitizedKey is { Length: > 64 })
        {
            return SubscriptionActionResultDto.Failed(400, "IdempotencyKey không hợp lệ", "IdempotencyKey tối đa 64 ký tự.");
        }

        var totalCost = plan.MonthlyPriceVnd * durationMonths;

        async Task<SubscriptionActionResultDto> ExecuteCoreAsync()
        {
            var now = DateTime.UtcNow;

            if (sanitizedKey != null)
            {
                var idemMarker = $"[idem:{sanitizedKey}]";
                var alreadyProcessed = await _dbContext.WalletTransactions
                    .AsNoTracking()
                    .AnyAsync(t => t.UserId == userId && t.TransactionType == "SUBSCRIPTION_PURCHASE" && t.Reason.Contains(idemMarker), cancellationToken);

                if (alreadyProcessed)
                {
                    var currentSub = await _dbContext.UserSubscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);
                    var currentWallet = await _dbContext.UserWallets.AsNoTracking().FirstOrDefaultAsync(w => w.UserId == userId, cancellationToken);
                    return SubscriptionActionResultDto.Succeeded(BuildSummary(currentSub, currentWallet, catalog));
                }
            }

            var wallet = await _dbContext.UserWallets
                .FirstOrDefaultAsync(w => w.UserId == userId, cancellationToken);

            if (wallet == null || wallet.Balance < totalCost)
            {
                var available = wallet?.Balance ?? 0m;
                return SubscriptionActionResultDto.Failed(
                    400,
                    "Số dư ví không đủ",
                    $"Cần {totalCost:N0} VND để thanh toán gói {plan.Name} ({durationMonths} tháng), số dư hiện tại là {available:N0} VND.");
            }

            var balanceBefore = wallet.Balance;
            wallet.Balance = balanceBefore - totalCost;
            wallet.UpdatedAt = now;

            var reason = $"{(isRenewal ? "Gia hạn" : "Nâng cấp")} gói {plan.Name} ({durationMonths} tháng)";
            if (sanitizedKey != null)
            {
                reason = $"{reason} [idem:{sanitizedKey}]";
            }

            _dbContext.WalletTransactions.Add(new WalletTransaction
            {
                WalletId = wallet.Id,
                UserId = userId,
                Amount = -totalCost,
                BalanceBefore = balanceBefore,
                BalanceAfter = wallet.Balance,
                TransactionType = "SUBSCRIPTION_PURCHASE",
                Reason = reason,
                CreatedAt = now
            });

            var subscription = await _dbContext.UserSubscriptions
                .FirstOrDefaultAsync(s => s.UserId == userId, cancellationToken);

            if (subscription == null)
            {
                subscription = new UserSubscription
                {
                    UserId = userId,
                    Plan = plan.Code,
                    Status = "ACTIVE",
                    StartDate = now,
                    EndDate = now.AddMonths(durationMonths),
                    CreatedAt = now,
                    UpdatedAt = now
                };
                _dbContext.UserSubscriptions.Add(subscription);
            }
            else
            {
                var hasRemainingTime = subscription.EndDate.HasValue && subscription.EndDate.Value > now;
                var samePlan = string.Equals(subscription.Plan, plan.Code, StringComparison.OrdinalIgnoreCase);

                if (isRenewal && hasRemainingTime && samePlan)
                {
                    subscription.EndDate = subscription.EndDate!.Value.AddMonths(durationMonths);
                }
                else
                {
                    subscription.StartDate = now;
                    subscription.EndDate = (samePlan && hasRemainingTime ? subscription.EndDate!.Value : now).AddMonths(durationMonths);
                }

                subscription.Plan = plan.Code;
                subscription.Status = "ACTIVE";
                subscription.UpdatedAt = now;
            }

            await _dbContext.SaveChangesAsync(cancellationToken);
            _logger.LogInformation("User {UserId} {Action} subscription to {Plan} for {Months} months", userId, isRenewal ? "renewed" : "upgraded", plan.Code, durationMonths);

            return SubscriptionActionResultDto.Succeeded(BuildSummary(subscription, wallet, catalog));
        }

        if (_dbContext.Database.IsRelational())
        {
            var strategy = _dbContext.Database.CreateExecutionStrategy();
            return await strategy.ExecuteAsync(async () =>
            {
                await using var tx = await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
                var result = await ExecuteCoreAsync();
                if (result.Success)
                {
                    await tx.CommitAsync(cancellationToken);
                }
                else
                {
                    await tx.RollbackAsync(cancellationToken);
                }
                return result;
            });
        }

        return await ExecuteCoreAsync();
    }

    private static SubscriptionPlanDto? FindPaidPlan(string? planCode, IReadOnlyList<SubscriptionPlanDto> catalog)
    {
        if (string.IsNullOrWhiteSpace(planCode)) return null;
        return catalog.FirstOrDefault(p =>
            !string.Equals(p.Code, "Free", StringComparison.OrdinalIgnoreCase) &&
            string.Equals(p.Code, planCode.Trim(), StringComparison.OrdinalIgnoreCase));
    }

    public static UserSubscriptionSummaryDto BuildSummary(
        UserSubscription? subscription,
        UserWallet? wallet,
        IReadOnlyList<SubscriptionPlanDto>? catalogOverride = null)
    {
        var catalog = catalogOverride ?? DefaultPlanCatalog;
        var now = DateTime.UtcNow;
        var freePlan = catalog.FirstOrDefault(p => string.Equals(p.Code, "Free", StringComparison.OrdinalIgnoreCase)) ?? DefaultPlanCatalog[0];

        var rawPlan = subscription?.Plan ?? "Free";
        var rawStatus = subscription?.Status ?? "ACTIVE";
        var isExpiredByDate = subscription?.EndDate.HasValue == true && subscription.EndDate.Value <= now;
        var isRecognizedPaid = !string.Equals(rawPlan, "Free", StringComparison.OrdinalIgnoreCase) &&
                               catalog.Any(p => string.Equals(p.Code, rawPlan, StringComparison.OrdinalIgnoreCase));

        var isActive = isRecognizedPaid &&
                       !isExpiredByDate &&
                       (string.Equals(rawStatus, "ACTIVE", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(rawStatus, "CANCELLED", StringComparison.OrdinalIgnoreCase));

        var effectivePlanDto = isActive
            ? catalog.First(p => string.Equals(p.Code, rawPlan, StringComparison.OrdinalIgnoreCase))
            : freePlan;

        var effectiveStatus = !isRecognizedPaid
            ? "ACTIVE"
            : isExpiredByDate || string.Equals(rawStatus, "EXPIRED", StringComparison.OrdinalIgnoreCase)
                ? "EXPIRED"
                : string.Equals(rawStatus, "CANCELLED", StringComparison.OrdinalIgnoreCase)
                    ? "CANCELLED"
                    : "ACTIVE";

        return new UserSubscriptionSummaryDto(
            Plan: isRecognizedPaid ? effectivePlanDto.Code : "Free",
            EffectivePlan: effectivePlanDto.Code,
            Status: effectiveStatus,
            StartDate: subscription?.StartDate,
            EndDate: subscription?.EndDate,
            IsActive: isActive || !isRecognizedPaid,
            CancelAtPeriodEnd: isActive && string.Equals(effectiveStatus, "CANCELLED", StringComparison.OrdinalIgnoreCase),
            WalletBalanceVnd: wallet?.Balance ?? 0m,
            WalletCurrency: wallet?.Currency ?? "VND",
            Entitlements: new SubscriptionEntitlementsDto(
                EffectivePlan: effectivePlanDto.Code,
                AiTutorDailyLimit: effectivePlanDto.AiTutorDailyLimit,
                MockExamMonthlyLimit: effectivePlanDto.MockExamMonthlyLimit,
                HasAdvancedAiPath: effectivePlanDto.HasAdvancedAiPath,
                HasPriorityAiGrading: effectivePlanDto.HasPriorityAiGrading,
                IsAdFree: false,
                FeatureEntitlements: ResolveFeatureEntitlements(effectivePlanDto.Code, effectivePlanDto.FeatureEntitlements),
                FeatureDailyLimits: ResolveFeatureDailyLimits(effectivePlanDto.Code, effectivePlanDto.FeatureDailyLimits)));
    }

    public async Task<IReadOnlyList<AdminSubscriberItemDto>> GetAdminSubscribersAsync(CancellationToken cancellationToken = default)
    {
        return await (
            from s in _dbContext.UserSubscriptions.AsNoTracking()
            join u in _dbContext.Users.AsNoTracking() on s.UserId equals u.Id
            orderby s.StartDate descending
            select new AdminSubscriberItemDto(
                s.Id,
                s.UserId,
                u.DisplayName,
                u.Email ?? string.Empty,
                s.Plan,
                s.StartDate,
                s.EndDate,
                s.Status
            )
        ).Take(200).ToListAsync(cancellationToken);
    }

    public async Task<UserSubscriptionSummaryDto> GrantAdminSubscriptionAsync(
        AdminGrantSubscriptionDto dto,
        CancellationToken cancellationToken = default)
    {
        var catalog = await LoadCatalogAsync(cancellationToken);
        var plan = catalog.FirstOrDefault(p => string.Equals(p.Code, dto.Plan?.Trim(), StringComparison.OrdinalIgnoreCase))
            ?? throw new ArgumentException($"Gói VIP '{dto.Plan}' không hợp lệ.");

        var user = await _dbContext.Users.FirstOrDefaultAsync(u => u.Id == dto.UserId && !u.IsDeleted, cancellationToken)
            ?? throw new KeyNotFoundException("Không tìm thấy người dùng.");

        var duration = Math.Clamp(dto.DurationMonths, 1, 24);
        var now = DateTime.UtcNow;

        var existing = await _dbContext.UserSubscriptions.FirstOrDefaultAsync(s => s.UserId == user.Id, cancellationToken);
        if (existing == null)
        {
            existing = new UserSubscription
            {
                UserId = user.Id,
                Plan = plan.Code,
                StartDate = now,
                EndDate = plan.Code == "Free" ? null : now.AddMonths(duration),
                Status = "ACTIVE",
                CreatedAt = now,
                UpdatedAt = now
            };
            _dbContext.UserSubscriptions.Add(existing);
        }
        else
        {
            existing.Plan = plan.Code;
            existing.StartDate = now;
            existing.EndDate = plan.Code == "Free" ? null : now.AddMonths(duration);
            existing.Status = "ACTIVE";
            existing.UpdatedAt = now;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);
        return await GetMySubscriptionAsync(user.Id, cancellationToken);
    }
}
