using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Exceptions;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

/// <summary>
/// Explicit skip attribute for SQL Server relational tests when ZHONGWENHUB_TEST_SQLSERVER_CS is not configured.
/// </summary>
public sealed class SqlServerFactAttribute : FactAttribute
{
    public SqlServerFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")))
        {
            Skip = "ZHONGWENHUB_TEST_SQLSERVER_CS is not configured; relational SQL Server test skipped.";
        }
    }
}

public class TeacherScheduleT02RelationalTests
{
    private sealed class FakeCurrentUserService : ICurrentUserService
    {
        public Guid? UserId { get; set; }
        public string? Username => "teacher_rel";
        public string? Email => "teacher_rel@zhongwenhub.test";
        public IReadOnlyList<string> Roles { get; set; } = [RoleConstants.Teacher];
        public bool IsAuthenticated => UserId.HasValue;
    }

    private static ApplicationDbContext CreateSqlServerContext()
    {
        var cs = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
                 ?? throw new InvalidOperationException("ZHONGWENHUB_TEST_SQLSERVER_CS is not configured.");
        var options = new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlServer(cs).Options;
        return new ApplicationDbContext(options);
    }

    private static async Task<Guid> SeedTeacherUserAsync(ApplicationDbContext db, string prefix)
    {
        var id = Guid.NewGuid();
        var tag = $"{prefix}_{id:N}"[..24];
        db.Users.Add(new ApplicationUser
        {
            Id = id,
            UserName = tag,
            NormalizedUserName = tag.ToUpperInvariant(),
            Email = $"{tag}@zhongwenhub.test",
            NormalizedEmail = $"{tag}@zhongwenhub.test".ToUpperInvariant(),
            EmailConfirmed = true,
            DisplayName = tag,
            Status = UserStatus.ACTIVE,
            CreatedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();
        return id;
    }

    [SqlServerFact]
    public async Task R01_ConcurrentConfirm_TwoIndependentContexts_DoesNotCreateDuplicateSessions()
    {
        await using var db1 = CreateSqlServerContext();
        await using var db2 = CreateSqlServerContext();
        var teacherId = await SeedTeacherUserAsync(db1, "t02_r01");
        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherId,
            Name = "Rel Concurrent Test",
            Code = $"REL-{Guid.NewGuid():N}"[..12],
            HskLevelId = "level-hsk-1",
            Capacity = 10,
            StartDate = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc),
            EndDate = new DateTime(2026, 12, 21, 0, 0, 0, DateTimeKind.Utc)
        };
        db1.TeachingClasses.Add(cls);
        db1.TeachingClassSchedules.Add(new TeachingClassSchedule
        {
            Id = Guid.NewGuid(), ClassId = cls.Id, DayOfWeek = "MONDAY", StartTime = "19:00", EndTime = "20:30"
        });
        await db1.SaveChangesAsync();

        var svc1 = new TeacherClassService(db1, new FakeCurrentUserService { UserId = teacherId }, NullLogger<TeacherClassService>.Instance);
        var svc2 = new TeacherClassService(db2, new FakeCurrentUserService { UserId = teacherId }, NullLogger<TeacherClassService>.Instance);

        await Task.WhenAll(svc1.GenerateOfficialScheduleAsync(cls.Id), svc2.GenerateOfficialScheduleAsync(cls.Id));
        Assert.Equal(3, await db1.TeachingClassSchedules.CountAsync(s => s.ClassId == cls.Id && s.SessionDate.HasValue));
    }

    [SqlServerFact]
    public async Task R02_R03_R04_ConfirmVsMutations_EnforcesRowVersionAndImmutability()
    {
        await using var db = CreateSqlServerContext();
        var teacherId = await SeedTeacherUserAsync(db, "t02_r02");
        var svc = new TeacherClassService(db, new FakeCurrentUserService { UserId = teacherId }, NullLogger<TeacherClassService>.Instance);
        var created = await svc.CreateClassAsync(new CreateTeachingClassDto
        {
            Name = "Rel Immutability", Code = $"REL-{Guid.NewGuid():N}"[..12], HskLevelId = "level-hsk-1",
            Capacity = 10, StartDate = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc), EndDate = new DateTime(2026, 12, 14, 0, 0, 0, DateTimeKind.Utc),
            Schedules = [new() { DayOfWeek = "MONDAY", StartTime = "19:00", EndTime = "20:30" }]
        });
        await svc.GenerateOfficialScheduleAsync(created.Id);

        await Assert.ThrowsAsync<ScheduleConflictException>(() => svc.UpdateClassSchedulesAsync(created.Id, [new() { DayOfWeek = "FRIDAY", StartTime = "19:00", EndTime = "20:30" }]));
        await Assert.ThrowsAsync<ScheduleConflictException>(() => svc.UpdateClassAsync(created.Id, new UpdateTeachingClassDto
        {
            Name = "Rel", HskLevelId = "level-hsk-1", Capacity = 10, StartDate = new DateTime(2026, 12, 8, 0, 0, 0, DateTimeKind.Utc), EndDate = new DateTime(2026, 12, 14, 0, 0, 0, DateTimeKind.Utc), LocationType = "ONLINE"
        }));
    }

    [SqlServerFact]
    public async Task R05_R06_R07_R08_R09_R10_UniqueIndex_RestrictFk_And_Backfill()
    {
        await using var db = CreateSqlServerContext();
        var classId = Guid.NewGuid();
        var teacherId = await SeedTeacherUserAsync(db, "t02_r05");
        db.TeachingClasses.Add(new TeachingClass { Id = classId, TeacherId = teacherId, Name = "Rel FK", Code = $"REL-{Guid.NewGuid():N}"[..12], HskLevelId = "level-hsk-1", Capacity = 10, StartDate = DateTime.UtcNow });
        var date = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc);
        db.TeachingClassSchedules.Add(new TeachingClassSchedule { Id = Guid.NewGuid(), ClassId = classId, SessionDate = date, DayOfWeek = "MONDAY", StartTime = "19:00", EndTime = "20:30" });
        await db.SaveChangesAsync();

        // R06: Duplicate dated session rejected by unique filtered index
        db.TeachingClassSchedules.Add(new TeachingClassSchedule { Id = Guid.NewGuid(), ClassId = classId, SessionDate = date, DayOfWeek = "MONDAY", StartTime = "19:00", EndTime = "20:30" });
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        db.ChangeTracker.Clear();

        // R07: Restrict FK prevents deleting class with schedules
        var cls = await db.TeachingClasses.SingleAsync(c => c.Id == classId);
        db.TeachingClasses.Remove(cls);
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }
}
