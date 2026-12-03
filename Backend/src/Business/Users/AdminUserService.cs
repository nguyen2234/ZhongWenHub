using Microsoft.AspNetCore.Identity;
using System.Data;

using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

using Microsoft.Extensions.Logging;

using ZhongWenHub.Business.Common.DTOs;

using ZhongWenHub.Business.Users.DTOs;





using ZhongWenHub.Data.Constants;

using ZhongWenHub.Data.Entities;

using ZhongWenHub.Data.Persistence;



namespace ZhongWenHub.Business.Users;



public class AdminUserService : IAdminUserService

{

    private readonly UserManager<ApplicationUser> _userManager;

    private readonly RoleManager<ApplicationRole> _roleManager;

    private readonly ApplicationDbContext _dbContext;

    private readonly ILogger<AdminUserService> _logger;



    public AdminUserService(

        UserManager<ApplicationUser> userManager,

        RoleManager<ApplicationRole> roleManager,

        ApplicationDbContext dbContext,

        ILogger<AdminUserService> logger)

    {

        _userManager = userManager;

        _roleManager = roleManager;

        _dbContext = dbContext;

        _logger = logger;

    }



    public async Task<PagedResponse<AdminUserListItemDto>> GetUsersAsync(AdminUserFilterDto filter, CancellationToken cancellationToken = default)

    {

        var query = _userManager.Users.AsNoTracking().Where(u => !u.IsDeleted);



        // 1. Search (Name, Email, or Username)

        if (!string.IsNullOrWhiteSpace(filter.Search))

        {

            var search = filter.Search.Trim().ToLower();

            query = query.Where(u =>

                u.DisplayName.ToLower().Contains(search) ||

                (u.Email != null && u.Email.ToLower().Contains(search)) ||

                (u.UserName != null && u.UserName.ToLower().Contains(search)));

        }



        // 2. Status filter

        if (!string.IsNullOrWhiteSpace(filter.Status) && !filter.Status.Equals("ALL", StringComparison.OrdinalIgnoreCase))

        {

            if (Enum.TryParse<UserStatus>(filter.Status, true, out var parsedStatus))

            {

                query = query.Where(u => u.Status == parsedStatus);

            }

        }



        // 3. HSK Level filter

        if (!string.IsNullOrWhiteSpace(filter.HskLevel) && !filter.HskLevel.Equals("ALL", StringComparison.OrdinalIgnoreCase))

        {

            query = query.Where(u => u.CurrentHskLevel == filter.HskLevel);

        }



        // 4. Role filter
        if (!string.IsNullOrWhiteSpace(filter.Role) && !filter.Role.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var role = await _roleManager.FindByNameAsync(filter.Role);
            if (role != null)
            {
                var userIdsInRole = _dbContext.UserRoles
                    .Where(ur => ur.RoleId == role.Id)
                    .Select(ur => ur.UserId);
                query = query.Where(u => userIdsInRole.Contains(u.Id));
            }
        }

        // 4b. VIP Plan filter
        if (!string.IsNullOrWhiteSpace(filter.VipPlan) && !filter.VipPlan.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var vipTarget = filter.VipPlan.Trim().ToUpperInvariant();
            var nowUtc = DateTime.UtcNow;
            if (vipTarget == "FREE")
            {
                query = query.Where(u => !_dbContext.UserSubscriptions.Any(s =>
                    s.UserId == u.Id && s.Status == "ACTIVE" && (s.EndDate == null || s.EndDate >= nowUtc) && s.Plan.ToUpper() != "FREE"));
            }
            else
            {
                query = query.Where(u => _dbContext.UserSubscriptions.Any(s =>
                    s.UserId == u.Id && s.Status == "ACTIVE" && (s.EndDate == null || s.EndDate >= nowUtc) && s.Plan.ToUpper() == vipTarget));
            }
        }

        // 4c. Joined Date Range filter
        if (filter.JoinedFrom.HasValue)
        {
            var fromUtc = filter.JoinedFrom.Value.ToUniversalTime().Date;
            query = query.Where(u => u.CreatedAt >= fromUtc);
        }
        if (filter.JoinedTo.HasValue)
        {
            var toUtc = filter.JoinedTo.Value.ToUniversalTime().Date.AddDays(1).AddTicks(-1);
            query = query.Where(u => u.CreatedAt <= toUtc);
        }

        // 5. Sorting
        var isAsc = string.Equals(filter.SortDirection, "asc", StringComparison.OrdinalIgnoreCase);
        query = (filter.SortBy?.ToLower()) switch
        {
            "name" => isAsc ? query.OrderBy(u => u.DisplayName).ThenBy(u => u.Id) : query.OrderByDescending(u => u.DisplayName).ThenByDescending(u => u.Id),
            "email" => isAsc ? query.OrderBy(u => u.Email).ThenBy(u => u.Id) : query.OrderByDescending(u => u.Email).ThenByDescending(u => u.Id),
            "status" => isAsc ? query.OrderBy(u => u.Status).ThenBy(u => u.Id) : query.OrderByDescending(u => u.Status).ThenByDescending(u => u.Id),
            "lastactive" => isAsc ? query.OrderBy(u => u.LastLoginAt ?? u.CreatedAt).ThenBy(u => u.Id) : query.OrderByDescending(u => u.LastLoginAt ?? u.CreatedAt).ThenByDescending(u => u.Id),
            "hsklevel" => isAsc ? query.OrderBy(u => u.CurrentHskLevel).ThenBy(u => u.Id) : query.OrderByDescending(u => u.CurrentHskLevel).ThenByDescending(u => u.Id),
            _ => isAsc ? query.OrderBy(u => u.CreatedAt).ThenBy(u => u.Id) : query.OrderByDescending(u => u.CreatedAt).ThenByDescending(u => u.Id),
        };

        var totalItems = await query.CountAsync(cancellationToken);
        var page = Math.Max(1, filter.Page);
        var pageSize = Math.Clamp(filter.PageSize, 1, 200);

        var users = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var userIds = users.Select(u => u.Id).ToList();

        var userRolesMap = await (
            from ur in _dbContext.UserRoles.AsNoTracking()
            join r in _dbContext.Roles.AsNoTracking() on ur.RoleId equals r.Id
            where userIds.Contains(ur.UserId)
            select new { ur.UserId, RoleName = r.Name }
        ).ToListAsync(cancellationToken);

        var rolesGrouped = userRolesMap
            .GroupBy(x => x.UserId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.RoleName!).ToList());

        var userWallets = await _dbContext.UserWallets.AsNoTracking()
            .Where(w => userIds.Contains(w.UserId))
            .GroupBy(w => w.UserId)
            .ToDictionaryAsync(g => g.Key, g => g.First(), cancellationToken);

        var userSubsRaw = await _dbContext.UserSubscriptions.AsNoTracking()
            .Where(s => userIds.Contains(s.UserId))
            .OrderByDescending(s => s.Status == "ACTIVE")
            .ThenByDescending(s => s.StartDate)
            .ToListAsync(cancellationToken);
        var userSubscriptions = userSubsRaw
            .GroupBy(s => s.UserId)
            .ToDictionary(g => g.Key, g => g.First());

        // Teacher oversight bulk counts
        var teacherIds = rolesGrouped.Where(kv => kv.Value.Contains(RoleConstants.Teacher)).Select(kv => kv.Key).ToList();
        var teacherClasses = teacherIds.Count > 0
            ? await _dbContext.TeachingClasses.AsNoTracking()
                .Where(c => teacherIds.Contains(c.TeacherId))
                .Select(c => new { c.Id, c.TeacherId })
                .ToListAsync(cancellationToken)
            : new();
        var teacherClassIds = teacherClasses.Select(c => c.Id).ToList();
        var classMemberCounts = teacherClassIds.Count > 0
            ? await _dbContext.TeachingClassMembers.AsNoTracking()
                .Where(m => teacherClassIds.Contains(m.ClassId) && m.Status == "ACTIVE")
                .GroupBy(m => m.ClassId)
                .Select(g => new { ClassId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.ClassId, x => x.Count, cancellationToken)
            : new Dictionary<Guid, int>();
        var teacherPackages = teacherIds.Count > 0
            ? await _dbContext.TeachingPackages.AsNoTracking()
                .Where(p => teacherIds.Contains(p.TeacherId))
                .GroupBy(p => p.TeacherId)
                .Select(g => new { TeacherId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.TeacherId, x => x.Count, cancellationToken)
            : new Dictionary<Guid, int>();

        // Support staff oversight bulk counts
        var supportIds = new List<Guid>();
        var supportTicketCounts = supportIds.Count > 0
            ? await _dbContext.SupportTickets.AsNoTracking()
                .Where(t => t.AssigneeId.HasValue && supportIds.Contains(t.AssigneeId.Value))
                .Select(t => new { AssigneeId = t.AssigneeId!.Value, t.Status })
                .ToListAsync(cancellationToken)
            : new();

        var items = users.Select(u =>
        {
            var userRoles = rolesGrouped.TryGetValue(u.Id, out var rList) ? rList : new List<string>();
            userWallets.TryGetValue(u.Id, out var wallet);
            userSubscriptions.TryGetValue(u.Id, out var subscription);
            var dto = MapToListItem(u, userRoles, wallet, subscription);

            if (userRoles.Contains(RoleConstants.Teacher))
            {
                var tClasses = teacherClasses.Where(c => c.TeacherId == u.Id).ToList();
                dto.ClassCount = tClasses.Count;
                dto.StudentCount = tClasses.Sum(c => classMemberCounts.TryGetValue(c.Id, out var cnt) ? cnt : 0);
                dto.PackageCount = teacherPackages.TryGetValue(u.Id, out var pkgCnt) ? pkgCnt : 0;
            }
            return dto;
        }).ToList();

        return new PagedResponse<AdminUserListItemDto>(items, totalItems, page, pageSize);

    }



    public async Task<AdminUserKpisDto> GetKpisAsync(CancellationToken cancellationToken = default)

    {

        var now = DateTime.UtcNow;

        var thirtyDaysAgo = now.AddDays(-30);



        var query = _userManager.Users.AsNoTracking().Where(u => !u.IsDeleted);



        var total = await query.CountAsync(cancellationToken);

        var active = await query.CountAsync(u => u.Status == UserStatus.ACTIVE, cancellationToken);

        var locked = await query.CountAsync(u => u.Status == UserStatus.LOCKED || u.Status == UserStatus.SUSPENDED, cancellationToken);

        var new30d = await query.CountAsync(u => u.CreatedAt >= thirtyDaysAgo, cancellationToken);



        return new AdminUserKpisDto

        {

            TotalLearners = total,

            ActiveLearners = active,

            LockedLearners = locked,

            NewLearners30d = new30d

        };

    }



    public Task<AdminDashboardStatsDto> GetDashboardStatsAsync(CancellationToken cancellationToken = default)
        => GetDashboardStatsAsync(new AdminDashboardFilterDto(), cancellationToken);

    public async Task<AdminDashboardStatsDto> GetDashboardStatsAsync(AdminDashboardFilterDto filter, CancellationToken cancellationToken = default)
    {
        filter ??= new AdminDashboardFilterDto();
        var now = DateTime.UtcNow;
        var normalizedRange = (filter.Range ?? "30d").Trim().ToLowerInvariant();
        DateTime rangeStartUtc;
        DateTime rangeEndUtc = now;

        switch (normalizedRange)
        {
            case "today":
                rangeStartUtc = now.Date;
                break;
            case "7d":
                rangeStartUtc = now.Date.AddDays(-6);
                break;
            case "90d":
                rangeStartUtc = now.Date.AddDays(-89);
                break;
            case "custom":
                rangeStartUtc = (filter.StartDate ?? now.Date.AddDays(-29)).ToUniversalTime().Date;
                rangeEndUtc = filter.EndDate.HasValue
                    ? filter.EndDate.Value.ToUniversalTime().Date.AddDays(1).AddTicks(-1)
                    : now;
                if (rangeEndUtc < rangeStartUtc) rangeEndUtc = rangeStartUtc.AddDays(1).AddTicks(-1);
                if ((rangeEndUtc - rangeStartUtc).TotalDays > 365) rangeStartUtc = rangeEndUtc.Date.AddDays(-364);
                break;
            default:
                normalizedRange = "30d";
                rangeStartUtc = now.Date.AddDays(-29);
                break;
        }

        var thirtyDaysAgo = now.AddDays(-30);
        var roleFilter = string.IsNullOrWhiteSpace(filter.Role) || filter.Role.Equals("ALL", StringComparison.OrdinalIgnoreCase)
            ? null
            : filter.Role.Trim().ToUpperInvariant();
        var statusFilter = string.IsNullOrWhiteSpace(filter.Status) || filter.Status.Equals("ALL", StringComparison.OrdinalIgnoreCase)
            ? null
            : filter.Status.Trim().ToUpperInvariant();
        var vipFilter = string.IsNullOrWhiteSpace(filter.VipPlan) || filter.VipPlan.Equals("ALL", StringComparison.OrdinalIgnoreCase)
            ? null
            : filter.VipPlan.Trim().ToUpperInvariant();

        var rolesList = await _roleManager.Roles.AsNoTracking().ToListAsync(cancellationToken);
        var studentRoleId = rolesList.FirstOrDefault(r => r.Name == RoleConstants.Student)?.Id;
        var teacherRoleId = rolesList.FirstOrDefault(r => r.Name == RoleConstants.Teacher)?.Id;
        var staffRoleNames = new[] { RoleConstants.Admin, RoleConstants.ContentManager };
        var staffRoleIds = rolesList.Where(r => r.Name != null && staffRoleNames.Contains(r.Name)).Select(r => r.Id).ToList();

        // Base filtered users query
        var usersQuery = _dbContext.Users.AsNoTracking().Where(u => !u.IsDeleted);
        if (statusFilter != null && Enum.TryParse<UserStatus>(statusFilter, true, out var parsedStatus))
        {
            usersQuery = usersQuery.Where(u => u.Status == parsedStatus);
        }
        if (roleFilter != null)
        {
            var targetRoleId = rolesList.FirstOrDefault(r => string.Equals(r.Name, roleFilter, StringComparison.OrdinalIgnoreCase))?.Id;
            if (targetRoleId.HasValue)
            {
                usersQuery = from u in usersQuery
                             join ur in _dbContext.UserRoles.AsNoTracking() on u.Id equals ur.UserId
                             where ur.RoleId == targetRoleId.Value
                             select u;
            }
            else
            {
                usersQuery = usersQuery.Where(_ => false);
            }
        }
        if (vipFilter != null)
        {
            if (vipFilter == "FREE")
            {
                usersQuery = usersQuery.Where(u => !_dbContext.UserSubscriptions.Any(s =>
                    s.UserId == u.Id && s.Status == "ACTIVE" && (s.EndDate == null || s.EndDate >= now) && s.Plan.ToUpper() != "FREE"));
            }
            else
            {
                usersQuery = usersQuery.Where(u => _dbContext.UserSubscriptions.Any(s =>
                    s.UserId == u.Id && s.Status == "ACTIVE" && (s.EndDate == null || s.EndDate >= now) && s.Plan.ToUpper() == vipFilter));
            }
        }

        var totalStudents = studentRoleId.HasValue
            ? await (from ur in _dbContext.UserRoles.AsNoTracking()
                     join u in usersQuery on ur.UserId equals u.Id
                     where ur.RoleId == studentRoleId.Value
                     select ur.UserId).Distinct().CountAsync(cancellationToken)
            : 0;

        var activeStudentsInRange = studentRoleId.HasValue
            ? await (from ur in _dbContext.UserRoles.AsNoTracking()
                     join u in usersQuery on ur.UserId equals u.Id
                     where ur.RoleId == studentRoleId.Value &&
                           u.Status == UserStatus.ACTIVE &&
                           ((u.LastLoginAt >= rangeStartUtc && u.LastLoginAt <= rangeEndUtc) ||
                            (u.CreatedAt >= rangeStartUtc && u.CreatedAt <= rangeEndUtc))
                     select ur.UserId).Distinct().CountAsync(cancellationToken)
            : 0;

        var totalTeachers = teacherRoleId.HasValue
            ? await (from ur in _dbContext.UserRoles.AsNoTracking()
                     join u in usersQuery on ur.UserId equals u.Id
                     where ur.RoleId == teacherRoleId.Value
                     select ur.UserId).Distinct().CountAsync(cancellationToken)
            : 0;

        var activeTeachersInRange = teacherRoleId.HasValue
            ? await (from ur in _dbContext.UserRoles.AsNoTracking()
                     join u in usersQuery on ur.UserId equals u.Id
                     where ur.RoleId == teacherRoleId.Value && u.Status == UserStatus.ACTIVE
                     select ur.UserId).Distinct().CountAsync(cancellationToken)
            : 0;

        var totalStaff = await (from ur in _dbContext.UserRoles.AsNoTracking()
                                join u in usersQuery on ur.UserId equals u.Id
                                where staffRoleIds.Contains(ur.RoleId)
                                select ur.UserId).Distinct().CountAsync(cancellationToken);

        var totalActive = await usersQuery.CountAsync(u => u.Status == UserStatus.ACTIVE, cancellationToken);
        var totalLocked = await usersQuery.CountAsync(u => u.Status == UserStatus.LOCKED || u.Status == UserStatus.SUSPENDED, cancellationToken);
        var newUsers30d = await usersQuery.CountAsync(u => u.CreatedAt >= thirtyDaysAgo, cancellationToken);
        var newUsersInRange = await usersQuery.CountAsync(u => u.CreatedAt >= rangeStartUtc && u.CreatedAt <= rangeEndUtc, cancellationToken);

        // Classes & Assignments
        var classesQuery = _dbContext.TeachingClasses.AsNoTracking().AsQueryable();
        if (filter.TeacherId.HasValue) classesQuery = classesQuery.Where(c => c.TeacherId == filter.TeacherId.Value);
        if (filter.ClassId.HasValue) classesQuery = classesQuery.Where(c => c.Id == filter.ClassId.Value);

        var totalClasses = await classesQuery.CountAsync(cancellationToken);
        var activeClassesCount = await classesQuery.CountAsync(c => c.Status == "ACTIVE" || c.Status == "Active", cancellationToken);
        var newClassesInRange = await classesQuery.CountAsync(c => c.CreatedAt >= rangeStartUtc && c.CreatedAt <= rangeEndUtc, cancellationToken);

        var assignmentsQuery = _dbContext.TeachingAssignments.AsNoTracking().AsQueryable();
        if (filter.TeacherId.HasValue) assignmentsQuery = assignmentsQuery.Where(a => a.TeacherId == filter.TeacherId.Value);
        if (filter.ClassId.HasValue)
        {
            var cid = filter.ClassId.Value;
            assignmentsQuery = assignmentsQuery.Where(a => _dbContext.AssignmentTargets.Any(t => t.AssignmentId == a.Id && t.ClassId == cid));
        }
        var totalAssignmentsInRange = await assignmentsQuery.CountAsync(a => a.CreatedAt >= rangeStartUtc && a.CreatedAt <= rangeEndUtc, cancellationToken);

        var submissionsQuery = from s in _dbContext.StudentAssignmentSubmissions.AsNoTracking()
                               join a in _dbContext.TeachingAssignments.AsNoTracking() on s.AssignmentId equals a.Id
                               where s.CreatedAt >= rangeStartUtc && s.CreatedAt <= rangeEndUtc
                               select new { s, a };
        if (filter.TeacherId.HasValue) submissionsQuery = submissionsQuery.Where(x => x.a.TeacherId == filter.TeacherId.Value);
        if (filter.ClassId.HasValue)
        {
            var cid = filter.ClassId.Value;
            submissionsQuery = submissionsQuery.Where(x => _dbContext.AssignmentTargets.Any(t => t.AssignmentId == x.a.Id && t.ClassId == cid));
        }
        var totalAssignmentSubmissionsInRange = await submissionsQuery.CountAsync(cancellationToken);

        // VIP Subscriptions
        var subsQuery = _dbContext.UserSubscriptions.AsNoTracking().AsQueryable();
        if (vipFilter != null) subsQuery = subsQuery.Where(s => s.Plan.ToUpper() == vipFilter);

        var activeVipSubs = await subsQuery
            .Where(s => s.Status == "ACTIVE" && (s.EndDate == null || s.EndDate >= now))
            .ToListAsync(cancellationToken);
        var activeVipSubscriptions = activeVipSubs.Count;
        var newVipSubscriptionsInRange = await subsQuery
            .CountAsync(s => s.CreatedAt >= rangeStartUtc && s.CreatedAt <= rangeEndUtc, cancellationToken);

        var vipDistCounts = new[] { "Free", "Basic", "Premium" }.Select(plan => new
        {
            Key = plan.ToUpperInvariant(),
            Label = plan,
            Count = activeVipSubs.Count(s => string.Equals(s.Plan, plan, StringComparison.OrdinalIgnoreCase))
        }).ToList();
        var vipPlanDistribution = vipDistCounts.Select(v => new AdminDashboardDistributionItemDto
        {
            Key = v.Key,
            Label = v.Label,
            Count = v.Count,
            Percentage = activeVipSubscriptions > 0 ? Math.Round(v.Count * 100.0 / activeVipSubscriptions, 1) : 0.0
        }).ToList();

        // Teaching Package Enrollments
        var enrollmentsQuery = from e in _dbContext.TeachingPackageEnrollments.AsNoTracking()
                               join p in _dbContext.TeachingPackages.AsNoTracking() on e.PackageId equals p.Id
                               select new { e, p };
        if (filter.TeacherId.HasValue) enrollmentsQuery = enrollmentsQuery.Where(x => x.p.TeacherId == filter.TeacherId.Value);
        if (filter.ClassId.HasValue) enrollmentsQuery = enrollmentsQuery.Where(x => x.e.TargetClassId == filter.ClassId.Value);
        var totalPackageEnrollments = await enrollmentsQuery.CountAsync(cancellationToken);
        var newPackageEnrollmentsInRange = await enrollmentsQuery.CountAsync(x => x.e.CreatedAt >= rangeStartUtc && x.e.CreatedAt <= rangeEndUtc, cancellationToken);

        // Support Tickets
        var ticketsAll = await _dbContext.SupportTickets.AsNoTracking().ToListAsync(cancellationToken);
        var openTickets = ticketsAll.Count(t => t.Status == "NEW");
        var inProgressTickets = ticketsAll.Count(t => t.Status == "IN_PROGRESS" || t.Status == "WAITING_STUDENT");
        var resolvedTickets = ticketsAll.Count(t => t.Status == "RESOLVED" || t.Status == "CLOSED");
        var pendingSupportTickets = openTickets + inProgressTickets;
        var newSupportTicketsInRange = ticketsAll.Count(t => t.CreatedAt >= rangeStartUtc && t.CreatedAt <= rangeEndUtc);
        var totalTicketsCount = ticketsAll.Count;
        var supportByStatus = new List<AdminDashboardDistributionItemDto>
        {
            new() { Key = "NEW", Label = "Mới tiếp nhận", Count = openTickets, Percentage = totalTicketsCount > 0 ? Math.Round(openTickets * 100.0 / totalTicketsCount, 1) : 0.0 },
            new() { Key = "IN_PROGRESS", Label = "Đang xử lý", Count = inProgressTickets, Percentage = totalTicketsCount > 0 ? Math.Round(inProgressTickets * 100.0 / totalTicketsCount, 1) : 0.0 },
            new() { Key = "RESOLVED", Label = "Đã giải quyết", Count = resolvedTickets, Percentage = totalTicketsCount > 0 ? Math.Round(resolvedTickets * 100.0 / totalTicketsCount, 1) : 0.0 },
        };

        // Learning activity in range
        var rangeStartStr = rangeStartUtc.ToString("yyyy-MM-dd");
        var rangeEndStr = rangeEndUtc.ToString("yyyy-MM-dd");
        var dailyActivitiesInRange = await _dbContext.StudentDailyActivities.AsNoTracking()
            .Where(a => (!string.IsNullOrEmpty(a.ActivityDate) && string.Compare(a.ActivityDate, rangeStartStr) >= 0 && string.Compare(a.ActivityDate, rangeEndStr) <= 0) ||
                        (string.IsNullOrEmpty(a.ActivityDate) && a.CreatedAt >= rangeStartUtc && a.CreatedAt <= rangeEndUtc))
            .ToListAsync(cancellationToken);

        var completedLessonsInRange = await _dbContext.StudentLessonProgresses.AsNoTracking()
            .Where(p => p.Status == "COMPLETED" && p.CompletedAt >= rangeStartUtc && p.CompletedAt <= rangeEndUtc)
            .Select(p => p.CompletedAt!.Value)
            .ToListAsync(cancellationToken);

        var practiceAttemptsInRange = await _dbContext.StudentPracticeAttempts.AsNoTracking()
            .Where(pa => pa.AttemptedAt >= rangeStartUtc && pa.AttemptedAt <= rangeEndUtc)
            .Select(pa => pa.AttemptedAt)
            .ToListAsync(cancellationToken);

        // AI Usage Logs in range
        var aiLogsInRange = await _dbContext.AiUsageLogs.AsNoTracking()
            .Where(l => l.CreatedAt >= rangeStartUtc && l.CreatedAt <= rangeEndUtc)
            .ToListAsync(cancellationToken);
        var totalAiRequests = aiLogsInRange.Count;
        var aiSuccessRequests = aiLogsInRange.Count(l => l.Success);
        var aiFailedRequests = aiLogsInRange.Count(l => !l.Success);
        var recentAiFailuresCount = await _dbContext.AiUsageLogs.AsNoTracking()
            .CountAsync(l => !l.Success && l.CreatedAt >= now.AddHours(-24), cancellationToken);

        var aiByFeature = aiLogsInRange
            .GroupBy(l => string.IsNullOrWhiteSpace(l.Feature) ? "UNKNOWN" : l.Feature)
            .Select(g => new AdminDashboardAiFeatureItemDto
            {
                Feature = g.Key,
                TotalRequests = g.Count(),
                SuccessRequests = g.Count(x => x.Success),
                FailedRequests = g.Count(x => !x.Success),
                AvgLatencyMs = g.Any() ? (int)Math.Round(g.Average(x => x.LatencyMs)) : 0,
                TotalTokens = g.Sum(x => x.TotalTokens)
            })
            .OrderByDescending(x => x.TotalRequests)
            .ToList();

        // Confirmed Revenue (strictly confirmed payments, never ADMIN_ADJUST)
        var confirmedTypes = new[] { "SUBSCRIPTION_PURCHASE", "VIP_PURCHASE", "PACKAGE_PURCHASE", "SUBSCRIPTION_PAYMENT", "PAYMENT_CONFIRMED" };
        var confirmedTxInRange = await _dbContext.WalletTransactions.AsNoTracking()
            .Where(t => t.CreatedAt >= rangeStartUtc && t.CreatedAt <= rangeEndUtc &&
                        confirmedTypes.Contains(t.TransactionType) && t.Amount != 0)
            .ToListAsync(cancellationToken);
        var confirmedTransactionsInRange = confirmedTxInRange.Count;
        var confirmedRevenueVndInRange = confirmedTxInRange.Sum(t => Math.Abs(t.Amount));

        // Daily time series
        var userRegsDates = await usersQuery
            .Where(u => u.CreatedAt >= rangeStartUtc && u.CreatedAt <= rangeEndUtc)
            .Select(u => u.CreatedAt)
            .ToListAsync(cancellationToken);
        var vipSubDates = await subsQuery
            .Where(s => s.CreatedAt >= rangeStartUtc && s.CreatedAt <= rangeEndUtc)
            .Select(s => s.CreatedAt)
            .ToListAsync(cancellationToken);
        var enrollmentDates = await enrollmentsQuery
            .Where(x => x.e.CreatedAt >= rangeStartUtc && x.e.CreatedAt <= rangeEndUtc)
            .Select(x => x.e.CreatedAt)
            .ToListAsync(cancellationToken);
        var submissionDates = await submissionsQuery
            .Select(x => x.s.CreatedAt)
            .ToListAsync(cancellationToken);

        var dailySeries = new List<AdminDashboardDailyPointDto>();
        for (var d = rangeStartUtc.Date; d <= rangeEndUtc.Date; d = d.AddDays(1))
        {
            var dateStr = d.ToString("yyyy-MM-dd");
            dailySeries.Add(new AdminDashboardDailyPointDto
            {
                Date = dateStr,
                Label = d.ToString("dd/MM"),
                UserRegistrations = userRegsDates.Count(x => x.Date == d),
                LearningSessions = dailyActivitiesInRange.Count(a => (!string.IsNullOrEmpty(a.ActivityDate) && a.ActivityDate == dateStr) || (string.IsNullOrEmpty(a.ActivityDate) && a.CreatedAt.Date == d)),
                CompletedLessons = completedLessonsInRange.Count(x => x.Date == d),
                PracticeSubmissions = practiceAttemptsInRange.Count(x => x.Date == d),
                VipSubscriptions = vipSubDates.Count(x => x.Date == d),
                PackageEnrollments = enrollmentDates.Count(x => x.Date == d),
                AssignmentSubmissions = submissionDates.Count(x => x.Date == d),
                AiRequests = aiLogsInRange.Count(x => x.CreatedAt.Date == d),
                ConfirmedRevenueVnd = confirmedTxInRange.Where(x => x.CreatedAt.Date == d).Sum(x => Math.Abs(x.Amount))
            });
        }

        // Role Distribution
        var totalRoleUsers = totalStudents + totalTeachers + totalStaff;
        var roleDistribution = new List<AdminDashboardDistributionItemDto>
        {
            new() { Key = "STUDENT", Label = "Học viên", Count = totalStudents, Percentage = totalRoleUsers > 0 ? Math.Round(totalStudents * 100.0 / totalRoleUsers, 1) : 0.0 },
            new() { Key = "TEACHER", Label = "Giáo viên", Count = totalTeachers, Percentage = totalRoleUsers > 0 ? Math.Round(totalTeachers * 100.0 / totalRoleUsers, 1) : 0.0 },
            new() { Key = "STAFF", Label = "Nhân sự vận hành", Count = totalStaff, Percentage = totalRoleUsers > 0 ? Math.Round(totalStaff * 100.0 / totalRoleUsers, 1) : 0.0 },
        };

        // Filter Dropdown Options (Teachers & Classes)
        var teacherOptions = teacherRoleId.HasValue
            ? await (from ur in _dbContext.UserRoles.AsNoTracking()
                     join u in _dbContext.Users.AsNoTracking() on ur.UserId equals u.Id
                     where ur.RoleId == teacherRoleId.Value && !u.IsDeleted
                     orderby u.DisplayName
                     select new AdminDashboardOptionDto { Id = u.Id, Name = u.DisplayName ?? u.Email ?? "Giáo viên" })
                    .ToListAsync(cancellationToken)
            : new List<AdminDashboardOptionDto>();

        var classOptions = await _dbContext.TeachingClasses.AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new AdminDashboardClassOptionDto { Id = c.Id, Name = c.Name, TeacherId = c.TeacherId })
            .ToListAsync(cancellationToken);

        // Content Scale
        var totalVocab = await _dbContext.Vocabularies.CountAsync(cancellationToken);
        var totalGrammar = await _dbContext.GrammarPoints.CountAsync(cancellationToken);
        var totalChars = await _dbContext.HanziCharacters.CountAsync(cancellationToken);
        var totalLessons = await _dbContext.Lessons.CountAsync(cancellationToken);
        var totalExercises = await _dbContext.Exercises.CountAsync(cancellationToken);
        var totalVideos = await _dbContext.LearningVideos.CountAsync(cancellationToken);
        var totalExams = await _dbContext.Exams.CountAsync(cancellationToken);
        var pendingDraftVideos = await _dbContext.LearningVideos.CountAsync(v => v.Status == "Draft", cancellationToken);

        // Recent Activities from multiple real sources
        var recentUserActs = await _userManager.Users.AsNoTracking()
            .Where(u => !u.IsDeleted)
            .OrderByDescending(u => u.CreatedAt)
            .Take(4)
            .Select(u => new AdminActivityDto
            {
                Id = "act-u-" + u.Id,
                ActionText = "Tài khoản mới đăng ký",
                TargetName = u.DisplayName ?? u.Email ?? "Người dùng",
                ActorName = "Hệ thống",
                TimeAgo = "Gần đây",
                Timestamp = u.CreatedAt.ToString("o"),
                Category = "users"
            })
            .ToListAsync(cancellationToken);

        var recentTicketActs = ticketsAll
            .OrderByDescending(t => t.CreatedAt)
            .Take(4)
            .Select(t => new AdminActivityDto
            {
                Id = "act-t-" + t.Id,
                ActionText = $"Yêu cầu hỗ trợ ({t.Status})",
                TargetName = t.Subject,
                ActorName = t.StudentName,
                TimeAgo = "Gần đây",
                Timestamp = t.CreatedAt.ToString("o"),
                Category = "support"
            })
            .ToList();

        var recentActivities = recentUserActs
            .Concat(recentTicketActs)
            .OrderByDescending(a => a.Timestamp)
            .Take(8)
            .ToList();

        return new AdminDashboardStatsDto
        {
            AppliedRange = normalizedRange,
            AppliedStartDateUtc = rangeStartUtc,
            AppliedEndDateUtc = rangeEndUtc,
            TotalStudents = totalStudents,
            ActiveStudentsInRange = activeStudentsInRange,
            NewUsersInRange = newUsersInRange,
            TotalTeachers = totalTeachers,
            ActiveTeachersInRange = activeTeachersInRange,
            TotalStaff = totalStaff,
            TotalCourses = await _dbContext.Courses.CountAsync(cancellationToken),
            TotalClasses = totalClasses,
            ActiveClassesCount = activeClassesCount,
            NewClassesInRange = newClassesInRange,
            ActiveVipSubscriptions = activeVipSubscriptions,
            NewVipSubscriptionsInRange = newVipSubscriptionsInRange,
            TotalPackageEnrollments = totalPackageEnrollments,
            NewPackageEnrollmentsInRange = newPackageEnrollmentsInRange,
            PendingSupportTickets = pendingSupportTickets,
            NewSupportTicketsInRange = newSupportTicketsInRange,
            OpenSupportTickets = openTickets,
            InProgressSupportTickets = inProgressTickets,
            ResolvedSupportTickets = resolvedTickets,
            ActiveUsers = totalActive,
            LockedUsers = totalLocked,
            NewUsers30d = newUsers30d,
            TotalLearningSessionsInRange = dailyActivitiesInRange.Count,
            TotalCompletedLessonsInRange = completedLessonsInRange.Count,
            TotalAssignmentsInRange = totalAssignmentsInRange,
            TotalAssignmentSubmissionsInRange = totalAssignmentSubmissionsInRange,
            TotalAiRequestsInRange = totalAiRequests,
            AiSuccessRequestsInRange = aiSuccessRequests,
            AiFailedRequestsInRange = aiFailedRequests,
            RecentAiFailuresCount = recentAiFailuresCount,
            ConfirmedTransactionsInRange = confirmedTransactionsInRange,
            ConfirmedRevenueVndInRange = confirmedRevenueVndInRange,
            TotalVocabularies = totalVocab,
            TotalGrammarPoints = totalGrammar,
            TotalCharacters = totalChars,
            TotalLessons = totalLessons,
            TotalExercises = totalExercises,
            TotalVideos = totalVideos,
            TotalExams = totalExams,
            PendingModerationCount = pendingDraftVideos,
            DailySeries = dailySeries,
            VipPlanDistribution = vipPlanDistribution,
            RoleDistribution = roleDistribution,
            SupportByStatus = supportByStatus,
            AiByFeature = aiByFeature,
            TeacherOptions = teacherOptions,
            ClassOptions = classOptions,
            RecentActivities = recentActivities
        };
    }



    public async Task<AdminUserDetailDto?> GetUserByIdAsync(Guid id, CancellationToken cancellationToken = default)

    {

        var user = await _userManager.FindByIdAsync(id.ToString());

        if (user == null || user.IsDeleted)

        {

            return null;

        }



        var roles = await _userManager.GetRolesAsync(user);

        var wallet = await _dbContext.UserWallets.AsNoTracking().FirstOrDefaultAsync(w => w.UserId == user.Id, cancellationToken);
        var subscriptions = await _dbContext.UserSubscriptions.AsNoTracking()
            .Where(s => s.UserId == user.Id)
            .OrderByDescending(s => s.StartDate)
            .ToListAsync(cancellationToken);
        var subscription = subscriptions.FirstOrDefault(s => s.Status == "ACTIVE") ?? subscriptions.FirstOrDefault();
        var transactions = await _dbContext.WalletTransactions.AsNoTracking()
            .Where(t => t.UserId == user.Id)
            .OrderByDescending(t => t.CreatedAt)
            .ToListAsync(cancellationToken);

        var detail = MapToDetail(user, roles, wallet, subscription, transactions);
        detail.SubscriptionHistory = subscriptions.Select(s => new AdminUserSubscriptionHistoryDto
        {
            Id = s.Id,
            Plan = s.Plan,
            StartDate = s.StartDate,
            EndDate = s.EndDate,
            Status = s.Status
        }).ToList();

        if (roles.Contains(RoleConstants.Teacher))
        {
            var tClasses = await _dbContext.TeachingClasses.AsNoTracking()
                .Where(c => c.TeacherId == user.Id)
                .OrderByDescending(c => c.CreatedAt)
                .ToListAsync(cancellationToken);
            var tClassIds = tClasses.Select(c => c.Id).ToList();
            var memberCounts = tClassIds.Count > 0
                ? await _dbContext.TeachingClassMembers.AsNoTracking()
                    .Where(m => tClassIds.Contains(m.ClassId) && m.Status == "ACTIVE")
                    .GroupBy(m => m.ClassId)
                    .ToDictionaryAsync(g => g.Key, g => g.Count(), cancellationToken)
                : new Dictionary<Guid, int>();
            detail.RelatedClasses = tClasses.Select(c => new AdminUserClassSummaryDto
            {
                Id = c.Id,
                Name = c.Name,
                Status = c.Status,
                StudentCount = memberCounts.TryGetValue(c.Id, out var cnt) ? cnt : 0
            }).ToList();
            detail.ClassCount = detail.RelatedClasses.Count;
            detail.StudentCount = detail.RelatedClasses.Sum(c => c.StudentCount);

            var tPackages = await _dbContext.TeachingPackages.AsNoTracking()
                .Where(p => p.TeacherId == user.Id)
                .OrderByDescending(p => p.CreatedAt)
                .ToListAsync(cancellationToken);
            var pkgIds = tPackages.Select(p => p.Id).ToList();
            var enrollCounts = pkgIds.Count > 0
                ? await _dbContext.TeachingPackageEnrollments.AsNoTracking()
                    .Where(e => pkgIds.Contains(e.PackageId))
                    .GroupBy(e => e.PackageId)
                    .ToDictionaryAsync(g => g.Key, g => g.Count(), cancellationToken)
                : new Dictionary<Guid, int>();
            detail.TeachingPackages = tPackages.Select(p => new AdminUserPackageSummaryDto
            {
                Id = p.Id,
                Title = p.Title,
                PriceVnd = p.FeeVnd,
                TotalSessions = p.TotalSessions,
                EnrollmentCount = enrollCounts.TryGetValue(p.Id, out var cnt) ? cnt : 0,
                Status = p.Status
            }).ToList();
            detail.PackageCount = detail.TeachingPackages.Count;
        }
        else if (roles.Contains(RoleConstants.Student))
        {
            var studentClassIds = await _dbContext.TeachingClassMembers.AsNoTracking()
                .Where(m => m.StudentId == user.Id && m.Status == "ACTIVE")
                .Select(m => m.ClassId)
                .ToListAsync(cancellationToken);
            if (studentClassIds.Count > 0)
            {
                detail.RelatedClasses = await _dbContext.TeachingClasses.AsNoTracking()
                    .Where(c => studentClassIds.Contains(c.Id))
                    .Select(c => new AdminUserClassSummaryDto { Id = c.Id, Name = c.Name, Status = c.Status, StudentCount = 0 })
                    .ToListAsync(cancellationToken);
            }
        }

        var relatedTickets = await _dbContext.SupportTickets.AsNoTracking()
            .Where(t => t.StudentId == user.Id || t.AssigneeId == user.Id)
            .OrderByDescending(t => t.CreatedAt)
            .Take(10)
            .Select(t => new AdminUserTicketSummaryDto
            {
                Id = t.Id,
                TicketCode = t.TicketCode,
                Subject = t.Subject,
                Status = t.Status,
                Priority = t.Priority,
                CreatedAt = t.CreatedAt
            })
            .ToListAsync(cancellationToken);
        detail.SupportTickets = relatedTickets;


        return detail;

    }

    public async Task<PagedResponse<AuthAuditRecordDto>> GetAuthAuditAsync(AuthAuditFilterDto filter, CancellationToken cancellationToken = default)
    {
        var page = Math.Max(1, filter.Page);
        var size = Math.Clamp(filter.PageSize, 1, 100);
        var query = _dbContext.AuthAuditRecords.AsNoTracking().AsQueryable();
        if (filter.UserId.HasValue) query = query.Where(x => x.UserId == filter.UserId);
        if (!string.IsNullOrWhiteSpace(filter.Action)) query = query.Where(x => x.Action == filter.Action);
        if (filter.Success.HasValue) query = query.Where(x => x.Success == filter.Success);
        var total = await query.CountAsync(cancellationToken);
        var items = await query.OrderByDescending(x => x.CreatedAt).Skip((page - 1) * size).Take(size)
            .Select(x => new AuthAuditRecordDto(x.Id, x.UserId, x.Username, x.Action, x.IpAddress, x.Success, x.Details, x.CreatedAt))
            .ToListAsync(cancellationToken);
        return new PagedResponse<AuthAuditRecordDto>(items, total, page, size);
    }



    public async Task<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)> CreateUserAsync(

        CreateAdminUserDto dto,

        Guid currentUserId,

        string? ipAddress,

        CancellationToken cancellationToken = default)

    {
        return await ExecuteInSerializableTransactionAsync<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)>(async () =>
        {
        await using var transaction = await BeginAdminMutationTransactionAsync(cancellationToken);
        var email = dto.Email.Trim().ToLowerInvariant();

        var existing = await _userManager.FindByEmailAsync(email);

        if (existing != null && !existing.IsDeleted)

        {

            return (false, null, "Email này đã được sử dụng bởi người dùng khác.", 409);

        }



        var isActorAdmin = await IsActorAdminAsync(currentUserId);

        if (!isActorAdmin)

        {

            return (false, null, "Bạn không có quyền tạo tài khoản.", 403);

        }



        var targetRoles = dto.Roles != null && dto.Roles.Count > 0

            ? dto.Roles

            : new List<string> { RoleConstants.Student };
        targetRoles = targetRoles.Where(r => !string.IsNullOrWhiteSpace(r)).Select(r => r.Trim().ToUpperInvariant()).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (targetRoles.Count != 1 || !RoleConstants.AllRoles.Contains(targetRoles[0], StringComparer.OrdinalIgnoreCase))
            return (false, null, "Mỗi tài khoản phải có đúng một vai trò hợp lệ.", 400);

        if (targetRoles.Contains(RoleConstants.Support, StringComparer.OrdinalIgnoreCase))
        {
            return (false, null, "Vai trò SUPPORT đã bị loại bỏ. Chức năng hỗ trợ được quản lý trong Admin.", 400);
        }



        if (targetRoles.Contains("SUPER_ADMIN", StringComparer.OrdinalIgnoreCase))

        {

            return (false, null, "Vai trò SUPER_ADMIN không còn tồn tại trên hệ thống.", 400);

        }

        foreach (var role in targetRoles)
        {
            if (!await _roleManager.RoleExistsAsync(role))
                return (false, null, $"Vai trò '{role}' không tồn tại trong hệ thống.", 400);
        }



        var parsedStatus = UserStatus.ACTIVE;
        if (!string.IsNullOrWhiteSpace(dto.Status) &&
            (!Enum.TryParse(dto.Status, true, out parsedStatus) || !Enum.IsDefined(typeof(UserStatus), parsedStatus)))
            return (false, null, $"Trạng thái {dto.Status} không hợp lệ.", 400);



        var user = new ApplicationUser

        {

            Id = Guid.NewGuid(),

            UserName = email.Split('@')[0] + "_" + Guid.NewGuid().ToString("N")[..4],

            Email = email,

            EmailConfirmed = true,

            DisplayName = dto.Name.Trim(),

            CurrentHskLevel = dto.InitialHsk ?? "HSK 1",

            Status = parsedStatus,

            Notes = dto.Notes,

            PhoneNumber = dto.Phone,

            CreatedAt = DateTime.UtcNow

        };



        if (string.IsNullOrWhiteSpace(dto.Password))
        {
            return (false, null, "Mật khẩu ban đầu là bắt buộc.", 400);
        }

        var password = dto.Password;

        var createResult = await _userManager.CreateAsync(user, password);

        if (!createResult.Succeeded)

        {

            var errors = string.Join("; ", createResult.Errors.Select(e => e.Description));

            return (false, null, $"Không thể tạo tài khoản: {errors}", 400);

        }



        foreach (var role in targetRoles)

        {

            var roleResult = await _userManager.AddToRoleAsync(user, role);
            if (!roleResult.Succeeded)
                return (false, null, string.Join("; ", roleResult.Errors.Select(e => e.Description)), 400);

        }



        await RecordAuditAsync(currentUserId, null, "USER_CREATED", ipAddress, null, true,

            $"Tạo tài khoản {user.Email} với vai trò: {string.Join(", ", targetRoles)}", cancellationToken);

        await _dbContext.SaveChangesAsync(cancellationToken);

        if (transaction != null) await transaction.CommitAsync(cancellationToken);



        var roles = await _userManager.GetRolesAsync(user);

        return (true, MapToDetail(user, roles), null, 201);
        }, cancellationToken);

    }



    public async Task<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)> UpdateUserAsync(

        Guid id,

        UpdateAdminUserDto dto,

        Guid currentUserId,

        string? ipAddress,

        CancellationToken cancellationToken = default)

    {
        return await ExecuteInSerializableTransactionAsync<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)>(async () =>
        {
        await using var transaction = await BeginAdminMutationTransactionAsync(cancellationToken);
        var user = await _userManager.FindByIdAsync(id.ToString());
        if (user == null || user.IsDeleted)
            return (false, null, "Không tìm thấy người dùng.", 404);
        if (!await IsActorAdminAsync(currentUserId))
            return (false, null, "Bạn không có quyền chỉnh sửa người dùng.", 403);

        var newEmail = dto.Email.Trim().ToLowerInvariant();
        if (!string.Equals(user.Email, newEmail, StringComparison.OrdinalIgnoreCase))
        {
            var existing = await _userManager.FindByEmailAsync(newEmail);
            if (existing != null && existing.Id != user.Id && !existing.IsDeleted)
                return (false, null, "Email này đã được sử dụng bởi người dùng khác.", 409);
        }

        var currentRoles = (await _userManager.GetRolesAsync(user)).ToList();
        List<string>? requestedRoles = null;
        if (dto.Roles is { Count: > 0 })
        {
            requestedRoles = NormalizeRoleNames(dto.Roles);
            if (requestedRoles.Count != 1 || !RoleConstants.AllRoles.Contains(requestedRoles[0], StringComparer.OrdinalIgnoreCase))
                return (false, null, "Mỗi tài khoản phải có đúng một vai trò hợp lệ.", 400);
            foreach (var role in requestedRoles)
                if (!await _roleManager.RoleExistsAsync(role))
                    return (false, null, $"Vai trò '{role}' không tồn tại trong hệ thống.", 400);
        }

        var newStatus = user.Status;
        if (!string.IsNullOrWhiteSpace(dto.Status) &&
            (!Enum.TryParse(dto.Status, true, out newStatus) || !Enum.IsDefined(typeof(UserStatus), newStatus)))
            return (false, null, $"Trạng thái {dto.Status} không hợp lệ.", 400);
        var effectiveRoles = requestedRoles ?? currentRoles;
        if (await WouldRemoveLastActiveAdminAsync(user, newStatus, effectiveRoles, cancellationToken))
            return (false, null, "Không thể thay đổi ADMIN cuối cùng đang hoạt động thành tài khoản không còn quyền ADMIN hoạt động.", 400);

        var statusChanged = user.Status != newStatus;
        if (!string.Equals(user.Email, newEmail, StringComparison.OrdinalIgnoreCase))
        {
            user.EmailConfirmed = false;
        }
        user.Email = newEmail;
        user.DisplayName = dto.Name.Trim();
        if (!string.IsNullOrWhiteSpace(dto.HskLevel)) user.CurrentHskLevel = dto.HskLevel;
        user.Status = newStatus;
        if (dto.Notes != null) user.Notes = dto.Notes;
        if (dto.Phone != null) user.PhoneNumber = dto.Phone;
        user.UpdatedAt = DateTime.UtcNow;

        var updateResult = await _userManager.UpdateAsync(user);
        if (!updateResult.Succeeded)
            return (false, null, $"Cập nhật thất bại: {FormatIdentityErrors(updateResult)}", 400);

        var rolesChanged = false;
        if (requestedRoles != null)
        {
            var roleResult = await ApplyRolesAsync(user, requestedRoles, cancellationToken);
            if (!roleResult.Success) return (false, null, roleResult.ErrorMessage, roleResult.StatusCode);
            rolesChanged = roleResult.RolesChanged;
        }

        if (statusChanged || rolesChanged)
        {
            var revokeResult = await RevokeUserSessionsAsync(user, ipAddress, "Trạng thái hoặc quyền tài khoản đã được quản trị viên cập nhật.", cancellationToken);
            if (!revokeResult.Succeeded)
                return (false, null, $"Không thể thu hồi phiên đăng nhập: {FormatIdentityErrors(revokeResult)}", 400);
        }

        await RecordAuditAsync(currentUserId, null, "USER_UPDATED", ipAddress, null, true,
            $"Cập nhật thông tin người dùng {user.Email}", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction != null) await transaction.CommitAsync(cancellationToken);

        var roles = await _userManager.GetRolesAsync(user);
        return (true, MapToDetail(user, roles), null, 200);
        }, cancellationToken);

    }



    public async Task<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)> LockUserAsync(

        Guid id,

        string? reason,

        Guid currentUserId,

        string? ipAddress,

        CancellationToken cancellationToken = default)

    {
        return await ExecuteInSerializableTransactionAsync<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)>(async () =>
        {
        await using var transaction = await BeginAdminMutationTransactionAsync(cancellationToken);
        var user = await _userManager.FindByIdAsync(id.ToString());
        if (user == null || user.IsDeleted) return (false, null, "Không tìm thấy người dùng.", 404);
        if (user.Id == currentUserId) return (false, null, "Không thể tự khóa tài khoản quản trị của chính mình.", 400);
        if (!await IsActorAdminAsync(currentUserId)) return (false, null, "Bạn không có quyền khóa tài khoản.", 403);
        if (await WouldRemoveLastActiveAdminAsync(user, UserStatus.LOCKED, null, cancellationToken))
            return (false, null, "Không thể khóa ADMIN cuối cùng đang hoạt động.", 400);

        user.Status = UserStatus.LOCKED;
        user.LockReason = string.IsNullOrWhiteSpace(reason) ? "Tài khoản bị khóa bởi Quản trị viên." : reason;
        user.LockedAt = DateTime.UtcNow;
        user.UpdatedAt = DateTime.UtcNow;
        var updateResult = await _userManager.UpdateAsync(user);
        if (!updateResult.Succeeded) return (false, null, $"Khóa tài khoản thất bại: {FormatIdentityErrors(updateResult)}", 400);
        var revokeResult = await RevokeUserSessionsAsync(user, ipAddress, $"Tài khoản bị khóa: {user.LockReason}", cancellationToken);
        if (!revokeResult.Succeeded) return (false, null, $"Không thể thu hồi phiên đăng nhập: {FormatIdentityErrors(revokeResult)}", 400);

        await RecordAuditAsync(currentUserId, null, "USER_LOCKED", ipAddress, null, true,
            $"Khóa tài khoản {user.Email}. Lý do: {user.LockReason}", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction != null) await transaction.CommitAsync(cancellationToken);

        var roles = await _userManager.GetRolesAsync(user);
        return (true, MapToDetail(user, roles), null, 200);
        }, cancellationToken);

    }



    public async Task<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)> UnlockUserAsync(

        Guid id,

        Guid currentUserId,

        string? ipAddress,

        CancellationToken cancellationToken = default)

    {
        return await ExecuteInSerializableTransactionAsync<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)>(async () =>
        {
        await using var transaction = await BeginAdminMutationTransactionAsync(cancellationToken);
        var user = await _userManager.FindByIdAsync(id.ToString());
        if (user == null || user.IsDeleted) return (false, null, "Không tìm thấy người dùng.", 404);
        if (!await IsActorAdminAsync(currentUserId)) return (false, null, "Bạn không có quyền mở khóa tài khoản.", 403);

        var wasActive = user.Status == UserStatus.ACTIVE;
        user.Status = UserStatus.ACTIVE;
        user.LockReason = null;
        user.LockedAt = null;
        user.UpdatedAt = DateTime.UtcNow;
        var updateResult = await _userManager.UpdateAsync(user);
        if (!updateResult.Succeeded) return (false, null, $"Mở khóa tài khoản thất bại: {FormatIdentityErrors(updateResult)}", 400);
        if (!wasActive)
        {
            var revokeResult = await RevokeUserSessionsAsync(user, ipAddress, "Trạng thái tài khoản đã được quản trị viên cập nhật.", cancellationToken);
            if (!revokeResult.Succeeded) return (false, null, $"Không thể thu hồi phiên đăng nhập: {FormatIdentityErrors(revokeResult)}", 400);
        }

        await RecordAuditAsync(currentUserId, null, "USER_UNLOCKED", ipAddress, null, true,
            $"Mở khóa tài khoản {user.Email}", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction != null) await transaction.CommitAsync(cancellationToken);

        var roles = await _userManager.GetRolesAsync(user);
        return (true, MapToDetail(user, roles), null, 200);
        }, cancellationToken);

    }



    public async Task<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)> UpdateStatusAsync(

        Guid id,

        string status,

        string? reason,

        Guid currentUserId,

        string? ipAddress,

        CancellationToken cancellationToken = default)

    {
        if (string.Equals(status, "LOCKED", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(status, "SUSPENDED", StringComparison.OrdinalIgnoreCase))
            return await LockUserAsync(id, reason, currentUserId, ipAddress, cancellationToken);
        if (string.Equals(status, "ACTIVE", StringComparison.OrdinalIgnoreCase))
            return await UnlockUserAsync(id, currentUserId, ipAddress, cancellationToken);

        if (!Enum.TryParse<UserStatus>(status, true, out var newStatus) || !Enum.IsDefined(typeof(UserStatus), newStatus))
            return (false, null, $"Trạng thái {status} không hợp lệ.", 400);

        return await ExecuteInSerializableTransactionAsync<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)>(async () =>
        {
        await using var transaction = await BeginAdminMutationTransactionAsync(cancellationToken);
        var user = await _userManager.FindByIdAsync(id.ToString());
        if (user == null || user.IsDeleted) return (false, null, "Không tìm thấy người dùng.", 404);
        if (!await IsActorAdminAsync(currentUserId)) return (false, null, "Bạn không có quyền thay đổi trạng thái tài khoản.", 403);
        if (await WouldRemoveLastActiveAdminAsync(user, newStatus, null, cancellationToken))
            return (false, null, "Không thể vô hiệu hóa ADMIN cuối cùng đang hoạt động.", 400);

        var statusChanged = user.Status != newStatus;
        user.Status = newStatus;
        if (newStatus == UserStatus.ACTIVE)
        {
            user.LockReason = null;
            user.LockedAt = null;
        }
        else if (!string.IsNullOrWhiteSpace(reason))
        {
            user.LockReason = reason;
            user.LockedAt ??= DateTime.UtcNow;
        }
        user.UpdatedAt = DateTime.UtcNow;
        var updateResult = await _userManager.UpdateAsync(user);
        if (!updateResult.Succeeded) return (false, null, $"Cập nhật trạng thái thất bại: {FormatIdentityErrors(updateResult)}", 400);

        if (statusChanged)
        {
            var revokeResult = await RevokeUserSessionsAsync(user, ipAddress, $"Trạng thái tài khoản đổi sang {newStatus}.", cancellationToken);
            if (!revokeResult.Succeeded) return (false, null, $"Không thể thu hồi phiên đăng nhập: {FormatIdentityErrors(revokeResult)}", 400);
        }
        await RecordAuditAsync(currentUserId, null, "USER_STATUS_CHANGED", ipAddress, null, true,
            $"Thay đổi trạng thái tài khoản {user.Email} sang {newStatus}", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction != null) await transaction.CommitAsync(cancellationToken);

        var roles = await _userManager.GetRolesAsync(user);
        return (true, MapToDetail(user, roles), null, 200);
        }, cancellationToken);

    }



    public async Task<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)> UpdateRolesAsync(

        Guid id,

        List<string> newRoles,

        Guid currentUserId,

        string? ipAddress,

        CancellationToken cancellationToken = default)

    {
        return await ExecuteInSerializableTransactionAsync<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)>(async () =>
        {
        await using var transaction = await BeginAdminMutationTransactionAsync(cancellationToken);
        var user = await _userManager.FindByIdAsync(id.ToString());
        if (user == null || user.IsDeleted) return (false, null, "Không tìm thấy người dùng.", 404);
        if (!await IsActorAdminAsync(currentUserId)) return (false, null, "Bạn không có quyền phân quyền tài khoản.", 403);
        if (id == currentUserId) return (false, null, "Bạn không thể tự thay đổi vai trò của chính mình.", 403);

        var requestedRoles = NormalizeRoleNames(newRoles);
        if (requestedRoles.Count != 1 || !RoleConstants.AllRoles.Contains(requestedRoles[0], StringComparer.OrdinalIgnoreCase))
            return (false, null, "Mỗi tài khoản phải có đúng một vai trò hợp lệ.", 400);
        foreach (var role in requestedRoles)
            if (!await _roleManager.RoleExistsAsync(role))
                return (false, null, $"Vai trò '{role}' không tồn tại trong hệ thống.", 400);

        var currentRoles = await _userManager.GetRolesAsync(user);
        if (await WouldRemoveLastActiveAdminAsync(user, user.Status, requestedRoles, cancellationToken))
            return (false, null, "Không thể gỡ vai trò ADMIN cuối cùng đang hoạt động.", 400);
        var roleResult = await ApplyRolesAsync(user, requestedRoles, cancellationToken);
        if (!roleResult.Success) return (false, null, roleResult.ErrorMessage, roleResult.StatusCode);

        if (roleResult.RolesChanged)
        {
            var revokeResult = await RevokeUserSessionsAsync(user, ipAddress, "Quyền hạn của tài khoản đã được quản trị viên cập nhật.", cancellationToken);
            if (!revokeResult.Succeeded) return (false, null, $"Không thể thu hồi phiên đăng nhập: {FormatIdentityErrors(revokeResult)}", 400);
        }
        await RecordAuditAsync(currentUserId, null, "USER_ROLES_UPDATED", ipAddress, null, true,
            $"Cập nhật vai trò {user.Email}: [{string.Join(", ", currentRoles)}] thành [{string.Join(", ", requestedRoles)}]", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction != null) await transaction.CommitAsync(cancellationToken);

        var updatedRoles = await _userManager.GetRolesAsync(user);
        return (true, MapToDetail(user, updatedRoles), null, 200);
        }, cancellationToken);

    }



    public async Task<(bool Success, string? ErrorMessage, int StatusCode)> DeleteUserAsync(

        Guid id,

        Guid currentUserId,

        string? ipAddress,

        CancellationToken cancellationToken = default)

    {
        return await ExecuteInSerializableTransactionAsync<(bool Success, string? ErrorMessage, int StatusCode)>(async () =>
        {
        await using var transaction = await BeginAdminMutationTransactionAsync(cancellationToken);
        var user = await _userManager.FindByIdAsync(id.ToString());
        if (user == null || user.IsDeleted) return (false, "Không tìm thấy người dùng.", 404);
        if (user.Id == currentUserId) return (false, "Không thể tự xóa hoặc vô hiệu hóa tài khoản quản trị của chính mình.", 400);
        if (!await IsActorAdminAsync(currentUserId)) return (false, "Bạn không có quyền thực hiện thao tác này.", 403);
        if (await WouldRemoveLastActiveAdminAsync(user, UserStatus.SUSPENDED, null, cancellationToken))
            return (false, "Không thể xóa hoặc vô hiệu hóa ADMIN cuối cùng đang hoạt động.", 400);

        user.IsDeleted = true;
        user.Status = UserStatus.SUSPENDED;
        user.UpdatedAt = DateTime.UtcNow;
        var updateResult = await _userManager.UpdateAsync(user);
        if (!updateResult.Succeeded) return (false, $"Vô hiệu hóa tài khoản thất bại: {FormatIdentityErrors(updateResult)}", 400);
        var revokeResult = await RevokeUserSessionsAsync(user, ipAddress, "Tài khoản bị xóa / vô hiệu hóa bởi Quản trị viên.", cancellationToken);
        if (!revokeResult.Succeeded) return (false, $"Không thể thu hồi phiên đăng nhập: {FormatIdentityErrors(revokeResult)}", 400);

        await RecordAuditAsync(currentUserId, null, "USER_DELETED", ipAddress, null, true,
            $"Vô hiệu hóa / xóa mềm tài khoản {user.Email}", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction != null) await transaction.CommitAsync(cancellationToken);
        return (true, null, 200);
        }, cancellationToken);

    }



    public async Task<List<AdminRoleItemDto>> GetRolesSummaryAsync(CancellationToken cancellationToken = default)

    {

        var dbRoles = await _dbContext.Roles.AsNoTracking().ToListAsync(cancellationToken);



        var userCountsByRole = await (

            from ur in _dbContext.UserRoles

            join u in _dbContext.Users on ur.UserId equals u.Id

            where !u.IsDeleted

            group ur by ur.RoleId into g

            select new { RoleId = g.Key, Count = g.Count() }

        ).ToDictionaryAsync(x => x.RoleId, x => x.Count, cancellationToken);



        var result = new List<AdminRoleItemDto>();

        foreach (var role in dbRoles)

        {

            var count = userCountsByRole.TryGetValue(role.Id, out var c) ? c : 0;

            var permissions = GetDefaultPermissionsForRole(role.Name ?? string.Empty);



            result.Add(new AdminRoleItemDto

            {

                Id = role.Id.ToString(),

                Name = role.Name ?? string.Empty,

                Description = role.Description ?? string.Empty,

                UserCount = count,

                IsSystemRole = true,

                Permissions = permissions

            });

        }



        // Order by known hierarchy: ADMIN, CONTENT_MANAGER, TEACHER, STUDENT

        var order = new List<string>

        {

            RoleConstants.Admin,

            RoleConstants.ContentManager,

            RoleConstants.Teacher,


            RoleConstants.Student

        };



        return result

            .OrderBy(r => {

                var idx = order.IndexOf(r.Name);

                return idx >= 0 ? idx : 99;

            })

            .ToList();

    }



    public async Task<(bool Success, string? ErrorMessage, int StatusCode)> UpdateRoleDescriptionAsync(

        string roleName,

        string newDescription,

        Guid currentUserId,

        string? ipAddress,

        CancellationToken cancellationToken = default)

    {

        var role = await _roleManager.FindByNameAsync(roleName);

        if (role == null)

        {

            return (false, $"Không tìm thấy vai trò '{roleName}'.", 404);

        }



        var isActorAdmin = await IsActorAdminAsync(currentUserId);

        if (!isActorAdmin)

        {

            return (false, "Bạn không có quyền chỉnh sửa thông tin vai trò.", 403);

        }



        if (string.Equals(role.Name, "SUPER_ADMIN", StringComparison.OrdinalIgnoreCase))

        {

            return (false, "Vai trò SUPER_ADMIN không còn tồn tại trên hệ thống.", 400);

        }



        role.Description = newDescription.Trim();

        var updateResult = await _roleManager.UpdateAsync(role);

        if (!updateResult.Succeeded)

        {

            return (false, "Không thể cập nhật mô tả vai trò.", 400);

        }



        await RecordAuditAsync(currentUserId, null, "ROLE_DESCRIPTION_UPDATED", ipAddress, null, true,

            $"Cập nhật mô tả vai trò {role.Name}: {role.Description}", cancellationToken);

        await _dbContext.SaveChangesAsync(cancellationToken);



        return (true, null, 200);

    }



    private static List<string> GetDefaultPermissionsForRole(string roleName)

    {

        return roleName.ToUpperInvariant() switch

        {

            "ADMIN" => new List<string>

            {

                "USER_VIEW", "USER_CREATE", "USER_UPDATE", "USER_LOCK", "USER_DELETE", "USER_EXPORT",

                "ROLE_VIEW", "ROLE_ASSIGN", "ROLE_UPDATE",

                "CONTENT_VIEW", "CONTENT_CREATE", "CONTENT_UPDATE", "CONTENT_APPROVE", "CONTENT_PUBLISH", "CONTENT_ARCHIVE", "CONTENT_RESTORE",

                "QUESTION_BANK_VIEW", "QUESTION_BANK_CREATE", "QUESTION_BANK_UPDATE",

                "ASSIGNMENT_VIEW", "ASSIGNMENT_CREATE", "ASSIGNMENT_GRADE",

                "TEACHER_VIEW", "TEACHER_ASSIGN", "TEACHER_EVALUATE",

                "CONTENT_ISSUE_VIEW", "CONTENT_ISSUE_ASSIGN", "CONTENT_ISSUE_RESOLVE",

                "SYSTEM_CONFIG_VIEW", "SYSTEM_CONFIG_UPDATE",

                "AUDIT_LOG_VIEW", "CONTENT_AUDIT_VIEW", "REPORT_VIEW", "CONTENT_REPORT_VIEW"

            },

            "TEACHER" => new List<string>

            {

                "TEACHER_VIEW", "CONTENT_VIEW", "CONTENT_CREATE", "CONTENT_UPDATE",

                "QUESTION_BANK_VIEW", "QUESTION_BANK_CREATE", "QUESTION_BANK_UPDATE",

                "ASSIGNMENT_VIEW", "ASSIGNMENT_CREATE", "ASSIGNMENT_GRADE", "REPORT_VIEW"

            },

            "CONTENT_MANAGER" => new List<string>

            {

                "CONTENT_VIEW", "CONTENT_CREATE", "CONTENT_UPDATE", "CONTENT_APPROVE", "CONTENT_PUBLISH", "CONTENT_ARCHIVE", "CONTENT_RESTORE",

                "QUESTION_BANK_VIEW", "QUESTION_BANK_CREATE", "QUESTION_BANK_UPDATE",

                "CONTENT_ISSUE_VIEW", "CONTENT_ISSUE_ASSIGN", "CONTENT_ISSUE_RESOLVE",

                "CONTENT_AUDIT_VIEW", "CONTENT_REPORT_VIEW"

            },

            "STUDENT" => new List<string>

            {

                "CONTENT_VIEW", "ASSIGNMENT_VIEW"

            },

            _ => new List<string>()

        };

    }



    private async Task<bool> IsActorAdminAsync(Guid actorId)

    {

        var actor = await _userManager.FindByIdAsync(actorId.ToString());

        if (actor == null || actor.IsDeleted || actor.Status != UserStatus.ACTIVE) return false;



        return await _userManager.IsInRoleAsync(actor, RoleConstants.Admin);

    }



    private static AdminUserListItemDto MapToListItem(
        ApplicationUser u,
        List<string> roles,
        UserWallet? wallet = null,
        UserSubscription? subscription = null)
    {
        var joinedDate = u.CreatedAt.ToString("dd/MM/yyyy");
        var lastActive = u.LastLoginAt.HasValue
            ? u.LastLoginAt.Value.ToString("dd/MM/yyyy HH:mm")
            : "Vừa mới tạo";

        var isStudentOrTeacher = roles.Contains(RoleConstants.Student) || roles.Contains(RoleConstants.Teacher);

        return new AdminUserListItemDto
        {
            Id = u.Id.ToString(),
            Name = u.DisplayName,
            Email = u.Email ?? string.Empty,
            AvatarUrl = u.AvatarUrl,
            HskLevel = u.CurrentHskLevel ?? "HSK 1",
            Status = u.Status.ToString(),
            Roles = roles,
            ProgressPercentage = 0,
            JoinedAt = joinedDate,
            JoinedDateRaw = u.CreatedAt.ToString("yyyy-MM-dd"),
            LastActiveAt = lastActive,
            LastActiveDateRaw = (u.LastLoginAt ?? u.CreatedAt).ToString("o"),
            WalletBalance = isStudentOrTeacher ? (wallet?.Balance ?? 0m) : null,
            Plan = isStudentOrTeacher ? (subscription?.Plan ?? "Free") : null,
            PlanStartDate = isStudentOrTeacher ? subscription?.StartDate : null,
            PlanEndDate = isStudentOrTeacher ? subscription?.EndDate : null
        };
    }

    private static AdminUserDetailDto MapToDetail(
        ApplicationUser u,
        IEnumerable<string> roles,
        UserWallet? wallet = null,
        UserSubscription? subscription = null,
        List<WalletTransaction>? transactions = null)
    {
        var roleList = roles.ToList();
        var isStudentOrTeacher = roleList.Contains(RoleConstants.Student) || roleList.Contains(RoleConstants.Teacher);
        var joinedDate = u.CreatedAt.ToString("dd/MM/yyyy");
        var lastActive = u.LastLoginAt.HasValue
            ? u.LastLoginAt.Value.ToString("dd/MM/yyyy HH:mm")
            : "Vừa mới tạo";

        return new AdminUserDetailDto
        {
            Id = u.Id.ToString(),
            Name = u.DisplayName,
            Email = u.Email ?? string.Empty,
            AvatarUrl = u.AvatarUrl,
            HskLevel = u.CurrentHskLevel ?? "HSK 1",
            Status = u.Status.ToString(),
            Roles = roleList,
            ProgressPercentage = 0,
            JoinedAt = joinedDate,
            JoinedDateRaw = u.CreatedAt.ToString("yyyy-MM-dd"),
            LastActiveAt = lastActive,
            LastActiveDateRaw = (u.LastLoginAt ?? u.CreatedAt).ToString("o"),
            Phone = u.PhoneNumber,
            Notes = u.Notes,
            LockReason = u.LockReason,
            LockedAt = u.LockedAt?.ToString("dd/MM/yyyy HH:mm"),
            WalletBalance = isStudentOrTeacher ? (wallet?.Balance ?? 0m) : null,
            Plan = isStudentOrTeacher ? (subscription?.Plan ?? "Free") : null,
            PlanStartDate = isStudentOrTeacher ? subscription?.StartDate : null,
            PlanEndDate = isStudentOrTeacher ? subscription?.EndDate : null,
            WalletTransactions = isStudentOrTeacher && transactions != null
                ? transactions.Select(t => new AdminWalletTransactionDto
                {
                    Id = t.Id,
                    Amount = t.Amount,
                    BalanceBefore = t.BalanceBefore,
                    BalanceAfter = t.BalanceAfter,
                    TransactionType = t.TransactionType,
                    Reason = t.Reason,
                    CreatedAt = t.CreatedAt,
                    CreatedAtFormatted = t.CreatedAt.ToString("dd/MM/yyyy HH:mm")
                }).ToList()
                : new List<AdminWalletTransactionDto>(),
            LearningSummary = new UserLearningSummaryDto
            {
                CurrentHsk = u.CurrentHskLevel ?? "HSK 1",
                TotalXp = 0,
                StreakDays = 0,
                CompletedLessons = 0,
                TotalLessons = 35,
                ProgressPercentage = 0,
                VocabularyMastered = 0,
                SrsReviewDue = 0,
                LastStudySession = u.LastLoginAt.HasValue ? u.LastLoginAt.Value.ToString("dd/MM/yyyy") : "Chưa có hoạt động học tập"
            }
        };
    }



    private async Task RecordAuditAsync(

        Guid? userId,

        string? username,

        string action,

        string? ipAddress,

        string? userAgent,

        bool success,

        string? details,

        CancellationToken cancellationToken)

    {

        try

        {

            var audit = new AuthAuditRecord

            {

                Id = Guid.NewGuid(),

                UserId = userId,

                Username = username,

                Action = action,

                IpAddress = ipAddress,

                UserAgent = userAgent,

                Success = success,

                Details = details,

                CreatedAt = DateTime.UtcNow

            };



            await _dbContext.AuthAuditRecords.AddAsync(audit, cancellationToken);

        }

        catch (Exception ex)

        {

            _logger.LogError(ex, "Lỗi khi ghi AuthAuditRecord cho action {Action}", action);

        }

    }

    public async Task<(bool Success, string? ErrorMessage, int StatusCode)> ResetPasswordAsync(
        Guid id,
        ResetUserPasswordDto dto,
        Guid currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        return await ExecuteInSerializableTransactionAsync<(bool Success, string? ErrorMessage, int StatusCode)>(async () =>
        {
        await using var transaction = await BeginAdminMutationTransactionAsync(cancellationToken);
        var user = await _userManager.FindByIdAsync(id.ToString());
        if (user == null || user.IsDeleted)
        {
            return (false, "Không tìm thấy người dùng.", 404);
        }

        if (!await IsActorAdminAsync(currentUserId))
            return (false, "Bạn không có quyền đặt lại mật khẩu.", 403);

        if (dto.NewPassword != dto.ConfirmPassword)
        {
            return (false, "Mật khẩu xác nhận không khớp với mật khẩu mới.", 400);
        }

        var resetToken = await _userManager.GeneratePasswordResetTokenAsync(user);
        var resetResult = await _userManager.ResetPasswordAsync(user, resetToken, dto.NewPassword);

        if (!resetResult.Succeeded)
        {
            var errors = string.Join(", ", resetResult.Errors.Select(e => e.Description));
            return (false, $"Đặt lại mật khẩu thất bại: {errors}", 400);
        }

        user.UpdatedAt = DateTime.UtcNow;
        var updateResult = await _userManager.UpdateAsync(user);
        if (!updateResult.Succeeded)
            return (false, string.Join("; ", updateResult.Errors.Select(e => e.Description)), 400);
        var revokeResult = await RevokeUserSessionsAsync(
            user, ipAddress, "Mật khẩu tài khoản đã được quản trị viên đặt lại.", cancellationToken);
        if (!revokeResult.Succeeded)
            return (false, FormatIdentityErrors(revokeResult), 400);

        await RecordAuditAsync(currentUserId, user.UserName, "PASSWORD_RESET", ipAddress, null, true,
            $"Admin đã đặt lại mật khẩu cho người dùng {user.Email}.", cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
        if (transaction != null) await transaction.CommitAsync(cancellationToken);

        return (true, null, 200);
        }, cancellationToken);
    }

    public async Task<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)> AdjustWalletBalanceAsync(
        Guid id,
        AdjustWalletBalanceDto dto,
        Guid currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var user = await _userManager.FindByIdAsync(id.ToString());
        if (user == null || user.IsDeleted)
        {
            return (false, null, "Không tìm thấy người dùng.", 404);
        }

        var roles = await _userManager.GetRolesAsync(user);
        var isStudentOrTeacher = roles.Contains(RoleConstants.Student) || roles.Contains(RoleConstants.Teacher);
        if (!isStudentOrTeacher)
        {
            return (false, null, "Chỉ có thể quản lý số dư cho học viên (STUDENT) hoặc giáo viên (TEACHER).", 400);
        }

        var wallet = await _dbContext.UserWallets
            .Include(w => w.Transactions)
            .FirstOrDefaultAsync(w => w.UserId == user.Id, cancellationToken);

        if (wallet == null)
        {
            wallet = new UserWallet
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                Balance = 0m,
                Currency = "VND",
                CreatedAt = DateTime.UtcNow
            };
            _dbContext.UserWallets.Add(wallet);
        }

        var balanceBefore = wallet.Balance;
        var balanceAfter = balanceBefore + dto.Amount;

        if (balanceAfter < 0)
        {
            return (false, null, $"Số dư không thể âm sau khi điều chỉnh. Hiện tại: {balanceBefore:N0} VND, số tiền trừ: {Math.Abs(dto.Amount):N0} VND.", 400);
        }

        wallet.Balance = balanceAfter;
        wallet.UpdatedAt = DateTime.UtcNow;

        var transaction = new WalletTransaction
        {
            Id = Guid.NewGuid(),
            WalletId = wallet.Id,
            UserId = user.Id,
            Amount = dto.Amount,
            BalanceBefore = balanceBefore,
            BalanceAfter = balanceAfter,
            TransactionType = "ADMIN_ADJUST",
            Reason = dto.Reason,
            PerformedByAdminId = currentUserId,
            CreatedAt = DateTime.UtcNow
        };
        _dbContext.WalletTransactions.Add(transaction);

        await _dbContext.SaveChangesAsync(cancellationToken);

        await RecordAuditAsync(currentUserId, user.UserName, "WALLET_ADJUST", ipAddress, null, true,
            $"Điều chỉnh số dư {dto.Amount:N0} VND cho {user.Email}. Lý do: {dto.Reason}", cancellationToken);

        var subscription = await _dbContext.UserSubscriptions
            .FirstOrDefaultAsync(s => s.UserId == user.Id, cancellationToken);

        var allTransactions = await _dbContext.WalletTransactions
            .Where(t => t.UserId == user.Id)
            .OrderByDescending(t => t.CreatedAt)
            .ToListAsync(cancellationToken);

        return (true, MapToDetail(user, roles, wallet, subscription, allTransactions), null, 200);
    }

    public async Task<(bool Success, AdminUserDetailDto? User, string? ErrorMessage, int StatusCode)> UpdateSubscriptionPlanAsync(
        Guid id,
        UpdateSubscriptionPlanDto dto,
        Guid currentUserId,
        string? ipAddress,
        CancellationToken cancellationToken = default)
    {
        var user = await _userManager.FindByIdAsync(id.ToString());
        if (user == null || user.IsDeleted)
        {
            return (false, null, "Không tìm thấy người dùng.", 404);
        }

        var roles = await _userManager.GetRolesAsync(user);
        var isStudentOrTeacher = roles.Contains(RoleConstants.Student) || roles.Contains(RoleConstants.Teacher);
        if (!isStudentOrTeacher)
        {
            return (false, null, "Chỉ có thể gán gói sử dụng cho học viên (STUDENT) hoặc giáo viên (TEACHER).", 400);
        }

        var subscription = await _dbContext.UserSubscriptions
            .FirstOrDefaultAsync(s => s.UserId == user.Id, cancellationToken);

        if (subscription == null)
        {
            subscription = new UserSubscription
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                Plan = dto.Plan,
                Status = "ACTIVE",
                StartDate = DateTime.UtcNow,
                EndDate = dto.DurationMonths > 0 ? DateTime.UtcNow.AddMonths(dto.DurationMonths) : null,
                CreatedAt = DateTime.UtcNow
            };
            _dbContext.UserSubscriptions.Add(subscription);
        }
        else
        {
            subscription.Plan = dto.Plan;
            subscription.Status = "ACTIVE";
            subscription.StartDate = DateTime.UtcNow;
            subscription.EndDate = dto.DurationMonths > 0 ? DateTime.UtcNow.AddMonths(dto.DurationMonths) : null;
            subscription.UpdatedAt = DateTime.UtcNow;
        }

        await _dbContext.SaveChangesAsync(cancellationToken);

        await RecordAuditAsync(currentUserId, user.UserName, "SUBSCRIPTION_PLAN_CHANGE", ipAddress, null, true,
            $"Cập nhật gói sử dụng thành {dto.Plan} ({dto.DurationMonths} tháng) cho {user.Email}.", cancellationToken);

        var wallet = await _dbContext.UserWallets
            .FirstOrDefaultAsync(w => w.UserId == user.Id, cancellationToken);

        var allTransactions = await _dbContext.WalletTransactions
            .Where(t => t.UserId == user.Id)
            .OrderByDescending(t => t.CreatedAt)
            .ToListAsync(cancellationToken);

        return (true, MapToDetail(user, roles, wallet, subscription, allTransactions), null, 200);
    }

    private async Task<T> ExecuteInSerializableTransactionAsync<T>(
        Func<Task<T>> operation,
        CancellationToken cancellationToken)
    {
        if (_dbContext.Database.CurrentTransaction != null || !_dbContext.Database.IsRelational())
            return await operation();

        var strategy = _dbContext.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(operation);
    }

    private async Task<IDbContextTransaction?> BeginAdminMutationTransactionAsync(CancellationToken cancellationToken)
    {
        if (_dbContext.Database.CurrentTransaction != null || !_dbContext.Database.IsRelational())
            return null;

        return await _dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
    }

    private async Task<bool> WouldRemoveLastActiveAdminAsync(
        ApplicationUser user,
        UserStatus targetStatus,
        IReadOnlyCollection<string>? targetRoles,
        CancellationToken cancellationToken)
    {
        var currentRoles = await _userManager.GetRolesAsync(user);
        var isCurrentlyActiveAdmin = !user.IsDeleted && user.Status == UserStatus.ACTIVE &&
            currentRoles.Contains(RoleConstants.Admin, StringComparer.OrdinalIgnoreCase);
        if (!isCurrentlyActiveAdmin) return false;

        IEnumerable<string> effectiveRoles = targetRoles is null ? currentRoles : targetRoles;
        var remainsActiveAdmin = targetStatus == UserStatus.ACTIVE &&
            effectiveRoles.Contains(RoleConstants.Admin, StringComparer.OrdinalIgnoreCase);
        if (remainsActiveAdmin) return false;

        var activeAdminCount = await (
            from ur in _dbContext.UserRoles
            join u in _dbContext.Users on ur.UserId equals u.Id
            join role in _dbContext.Roles on ur.RoleId equals role.Id
            where role.Name == RoleConstants.Admin && !u.IsDeleted && u.Status == UserStatus.ACTIVE
            select u.Id).Distinct().CountAsync(cancellationToken);
        return activeAdminCount <= 1;
    }

    private async Task<(bool Success, string? ErrorMessage, int StatusCode, bool RolesChanged)> ApplyRolesAsync(
        ApplicationUser user,
        List<string> requestedRoles,
        CancellationToken cancellationToken)
    {
        var currentRoles = await _userManager.GetRolesAsync(user);
        var rolesToRemove = currentRoles.Except(requestedRoles, StringComparer.OrdinalIgnoreCase).ToList();
        var rolesToAdd = requestedRoles.Except(currentRoles, StringComparer.OrdinalIgnoreCase).ToList();
        if (rolesToRemove.Count == 0 && rolesToAdd.Count == 0)
            return (true, null, 200, false);

        if (rolesToRemove.Count > 0)
        {
            var removeResult = await _userManager.RemoveFromRolesAsync(user, rolesToRemove);
            if (!removeResult.Succeeded) return (false, FormatIdentityErrors(removeResult), 400, false);
        }
        if (rolesToAdd.Count > 0)
        {
            var addResult = await _userManager.AddToRolesAsync(user, rolesToAdd);
            if (!addResult.Succeeded) return (false, FormatIdentityErrors(addResult), 400, false);
        }

        user.UpdatedAt = DateTime.UtcNow;
        var updateResult = await _userManager.UpdateAsync(user);
        if (!updateResult.Succeeded) return (false, FormatIdentityErrors(updateResult), 400, false);
        return (true, null, 200, true);
    }

    private async Task<IdentityResult> RevokeUserSessionsAsync(
        ApplicationUser user,
        string? ipAddress,
        string reason,
        CancellationToken cancellationToken)
    {
        var stampResult = await _userManager.UpdateSecurityStampAsync(user);
        if (!stampResult.Succeeded) return stampResult;

        var activeTokens = await _dbContext.RefreshTokens
            .Where(token => token.UserId == user.Id && token.RevokedAt == null && token.ExpiresAt > DateTime.UtcNow)
            .ToListAsync(cancellationToken);
        foreach (var token in activeTokens) token.Revoke(ipAddress, reason);
        return IdentityResult.Success;
    }

    private static List<string> NormalizeRoleNames(IEnumerable<string>? roles) =>
        roles?.Where(role => !string.IsNullOrWhiteSpace(role))
            .Select(role => role.Trim().ToUpperInvariant())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList() ?? new List<string>();

    private static string FormatIdentityErrors(IdentityResult result) =>
        string.Join("; ", result.Errors.Select(error => error.Description));
}

