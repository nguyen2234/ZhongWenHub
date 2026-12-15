using System.Data.Common;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Support;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class ContentEscalationSqlServerTests
{
    private sealed class CompetingClaimInterceptor(DbContextOptions<ApplicationDbContext> options, Guid ticketId, Guid otherId)
        : DbCommandInterceptor
    {
        public bool Fired { get; private set; }

        public override async ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<int> result,
            CancellationToken cancellationToken = default)
        {
            if (!Fired && command.CommandText.Contains("UPDATE [s]", StringComparison.OrdinalIgnoreCase)
                && command.CommandText.Contains("[support_reports]", StringComparison.OrdinalIgnoreCase))
            {
                Fired = true;
                await using var other = new ApplicationDbContext(options);
                await other.SupportTickets.Where(t => t.Id == ticketId && t.AssigneeId == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(t => t.AssigneeId, otherId)
                        .SetProperty(t => t.AssigneeName, "Manager B")
                        .SetProperty(t => t.Status, "IN_PROGRESS")
                        .SetProperty(t => t.UpdatedAt, DateTime.UtcNow), cancellationToken);
            }
            return result;
        }
    }

    [SqlServerFact]
    public async Task ContentClaimResolve_EnforcesOwnershipAndRejectsStaleWriteWithoutAudit()
    {
        var anchor = new SqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated SQL Server test connection is required."));
        if (!DatabaseSafetyGuard.IsMigrationVerificationDatabase(anchor.InitialCatalog))
            throw new InvalidOperationException("An isolated migration verification database is required.");
        var name = $"ZhongWenHub_MigrationVerify_{Guid.NewGuid():N}";
        var master = new SqlConnectionStringBuilder(anchor.ConnectionString) { InitialCatalog = "master" };
        var isolated = new SqlConnectionStringBuilder(anchor.ConnectionString) { InitialCatalog = name };
        DatabaseSafetyGuard.ValidateRuntimeConnection(isolated.ConnectionString, "Testing");
        DatabaseSafetyGuard.AssertSafeToDropTestDatabase(isolated.ConnectionString);
        var created = false;
        try
        {
            await using (var connection = new SqlConnection(master.ConnectionString))
            {
                await connection.OpenAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = "SELECT DB_ID(@name)";
                command.Parameters.AddWithValue("@name", name);
                var existing = await command.ExecuteScalarAsync();
                if (existing is not null && existing != DBNull.Value)
                    throw new InvalidOperationException("Refusing to use an existing database.");
                command.Parameters.Clear();
                command.CommandText = $"CREATE DATABASE [{name}]";
                await command.ExecuteNonQueryAsync();
                created = true;
            }
            var options = new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseSqlServer(isolated.ConnectionString, sql => sql.EnableRetryOnFailure()).Options;
            await using var db = new ApplicationDbContext(options);
            await db.Database.MigrateAsync();
            var student = new ApplicationUser { Id = Guid.NewGuid(), UserName = "test-student", Email = "student@example.test" };
            var normalId = Guid.NewGuid();
            var raceId = Guid.NewGuid();
            var managerA = Guid.NewGuid();
            var managerB = Guid.NewGuid();
            var admin = new ApplicationUser { Id = Guid.NewGuid(), UserName = "test-admin", Email = "admin@example.test" };
            var adminRole = new ApplicationRole
            {
                Id = Guid.NewGuid(), Name = RoleConstants.Admin, NormalizedName = RoleConstants.Admin.ToUpperInvariant()
            };
            db.Users.Add(student);
            db.Users.Add(admin);
            db.Roles.Add(adminRole);
            db.UserRoles.Add(new Microsoft.AspNetCore.Identity.IdentityUserRole<Guid> { UserId = admin.Id, RoleId = adminRole.Id });
            foreach (var (id, code) in new[] { (normalId, "CM-NORMAL"), (raceId, "CM-RACE") })
                db.SupportTickets.Add(new SupportTicket
                {
                    Id = id, TicketCode = code, StudentId = student.Id, StudentName = "Test student",
                    StudentEmail = "student@example.test", Subject = "Review", Description = "Review content",
                    Status = "ESCALATED", EscalatedToRole = RoleConstants.ContentManager
                });
            await db.SaveChangesAsync();

            var service = new SupportTicketService(db, new NotificationService(db));
            await service.ClaimEscalatedTicketAsync(normalId, RoleConstants.ContentManager, managerA, "Manager A");
            db.ChangeTracker.Clear();
            await service.ClaimEscalatedTicketAsync(normalId, RoleConstants.ContentManager, managerA, "Manager A");
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                service.ClaimEscalatedTicketAsync(normalId, RoleConstants.ContentManager, managerB, "Manager B"));
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                service.ResolveEscalatedTicketAsync(normalId, RoleConstants.ContentManager, managerB, "Manager B", "Fix", "Feedback"));
            await service.ResolveEscalatedTicketAsync(normalId, RoleConstants.ContentManager, managerA, "Manager A", "Fix", "Feedback");
            await service.ResolveEscalatedTicketAsync(normalId, RoleConstants.ContentManager, managerA, "Manager A", "Fix", "Feedback");
            await service.UpdateEscalatedTicketStatusAsync(normalId, RoleConstants.ContentManager, managerA, "Manager A", "CLOSED");
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                service.UpdateEscalatedTicketStatusAsync(normalId, RoleConstants.ContentManager, managerB, "Manager B", "REOPENED"));

            var interceptor = new CompetingClaimInterceptor(options, raceId, managerB);
            var interceptedOptions = new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseSqlServer(isolated.ConnectionString, sql => sql.EnableRetryOnFailure())
                .AddInterceptors(interceptor).Options;
            await using (var racingDb = new ApplicationDbContext(interceptedOptions))
            {
                var racingService = new SupportTicketService(racingDb, new NotificationService(racingDb));
                await Assert.ThrowsAsync<InvalidOperationException>(() =>
                    racingService.ResolveEscalatedTicketAsync(raceId, RoleConstants.ContentManager, managerA, "Manager A", "Fix", "Feedback"));
            }
            Assert.True(interceptor.Fired);
            var tickets = await db.SupportTickets.AsNoTracking().Where(t => t.Id == normalId || t.Id == raceId).ToListAsync();
            Assert.Equal("CLOSED", tickets.Single(t => t.Id == normalId).Status);
            Assert.Equal(managerB, tickets.Single(t => t.Id == raceId).AssigneeId);
            Assert.Equal("IN_PROGRESS", tickets.Single(t => t.Id == raceId).Status);
            var audits = await db.SupportAuditLogs.AsNoTracking().Where(a => a.TargetEntityId == normalId || a.TargetEntityId == raceId).ToListAsync();
            Assert.Single(audits);
            Assert.Equal(normalId, audits[0].TargetEntityId);
            var notifications = await db.UserNotifications.AsNoTracking().Where(n => n.UserId == admin.Id).ToListAsync();
            Assert.Single(notifications);
            Assert.Contains("CM-NORMAL", notifications[0].Title);
            Assert.Equal("/management/support/tickets", notifications[0].LinkUrl);
        }
        finally
        {
            if (created)
            {
                DatabaseSafetyGuard.AssertSafeToDropTestDatabase(isolated.ConnectionString);
                SqlConnection.ClearAllPools();
                await using var connection = new SqlConnection(master.ConnectionString);
                await connection.OpenAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = $"ALTER DATABASE [{name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{name}];";
                await command.ExecuteNonQueryAsync();
            }
        }
    }
}
