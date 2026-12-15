using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business.Subscriptions;

public static class PaidSubscriptionFulfillment
{
    // A user has one subscription row. Payment orders and ledger entries retain
    // the history when the current plan changes.
    public static async Task ApplyAsync(ApplicationDbContext db, Guid userId, string planCode,
        int durationMonths, DateTime now, CancellationToken cancellationToken)
    {
        var subscription = await db.UserSubscriptions.SingleOrDefaultAsync(s => s.UserId == userId, cancellationToken);
        if (subscription is null)
        {
            db.UserSubscriptions.Add(new UserSubscription
            {
                UserId = userId, Plan = planCode, Status = "Active", StartDate = now,
                EndDate = now.AddMonths(durationMonths), CreatedAt = now, UpdatedAt = now
            });
            return;
        }

        var samePlan = string.Equals(subscription.Plan, planCode, StringComparison.OrdinalIgnoreCase);
        var hasRemainingTerm = subscription.EndDate > now &&
            (string.Equals(subscription.Status, "Active", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(subscription.Status, "Cancelled", StringComparison.OrdinalIgnoreCase));
        if (samePlan && hasRemainingTerm)
            subscription.EndDate = subscription.EndDate!.Value.AddMonths(durationMonths);
        else
        {
            subscription.StartDate = now;
            subscription.EndDate = now.AddMonths(durationMonths);
        }
        subscription.Plan = planCode;
        subscription.Status = "Active";
        subscription.UpdatedAt = now;
    }
}
