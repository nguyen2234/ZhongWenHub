using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class TeacherScheduleT02Tests
{
    private sealed class FakeCurrentUserService : ICurrentUserService
    {
        public Guid? UserId { get; set; }
        public string? Username => "teacher_test";
        public string? Email => "teacher@zhongwenhub.test";
        public string? FullName => "Teacher Test";
        public IReadOnlyList<string> Roles { get; set; } = [RoleConstants.Teacher];
        public bool IsAuthenticated => UserId.HasValue;
    }

    private sealed class NoOpNotificationService : INotificationService
    {
        public Task<NotificationFeedDto> GetMyNotificationsAsync(Guid userId, bool unreadOnly = false, int limit = 20, CancellationToken cancellationToken = default)
            => Task.FromResult(new NotificationFeedDto(Array.Empty<UserNotificationDto>(), 0));

        public Task<bool> MarkAsReadAsync(Guid userId, Guid notificationId, CancellationToken cancellationToken = default)
            => Task.FromResult(true);

        public Task<int> MarkAllAsReadAsync(Guid userId, CancellationToken cancellationToken = default)
            => Task.FromResult(0);

        public Task<UserNotificationDto> CreateNotificationAsync(Guid userId, string title, string message, string type = "INFO", string? actionUrl = null, CancellationToken cancellationToken = default)
            => Task.FromResult(new UserNotificationDto(userId, title, message, type, actionUrl, false, null, DateTime.UtcNow));

        public Task CreateNotificationsForRoleAsync(string roleName, string title, string message, string type = "INFO", string? actionUrl = null, CancellationToken cancellationToken = default)
            => Task.CompletedTask;
    }

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"T02ScheduleTests_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    private static async Task<TeachingClassDto> CreateSampleClassAsync(
        TeacherClassService classService,
        DateTime startDate,
        DateTime endDate,
        string dayOfWeek = "MONDAY")
    {
        return await classService.CreateClassAsync(new CreateTeachingClassDto
        {
            Name = "HSK 1 T02",
            Code = $"CLS-{Guid.NewGuid():N}"[..12],
            HskLevelId = "level-hsk-1",
            Capacity = 15,
            StartDate = startDate,
            EndDate = endDate,
            Schedules = [new() { DayOfWeek = dayOfWeek, StartTime = "19:00", EndTime = "20:30" }]
        });
    }

    [Fact]
    public async Task TC01_InitialScheduleSetup_UpdatesWeeklyTemplatesBeforeConfirmation()
    {
        await using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        db.Users.Add(new ZhongWenHub.Data.Entities.ApplicationUser
        {
            Id = teacherId,
            UserName = "teacher_t02",
            Email = "teacher_t02@zhongwenhub.test"
        });
        await db.SaveChangesAsync();
        var classService = new TeacherClassService(db, new FakeCurrentUserService { UserId = teacherId }, NullLogger<TeacherClassService>.Instance);

        var start = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc); // Monday
        var created = await CreateSampleClassAsync(classService, start, start.AddDays(14), "MONDAY");

        var updated = await classService.UpdateClassSchedulesAsync(created.Id,
            [new() { DayOfWeek = "WEDNESDAY", StartTime = "18:00", EndTime = "19:30" }]);

        Assert.Single(updated);
        Assert.Equal("WEDNESDAY", updated[0].DayOfWeek);
        Assert.Equal("18:00", updated[0].StartTime);
    }

    [Fact]
    public async Task TC02_TC03_TC04_GenerateOfficialSchedule_CreatesDatedSessionsWithinCourseDurationAndIsIdempotent()
    {
        await using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        db.Users.Add(new ZhongWenHub.Data.Entities.ApplicationUser
        {
            Id = teacherId,
            UserName = "teacher_t02",
            Email = "teacher_t02@zhongwenhub.test"
        });
        await db.SaveChangesAsync();
        var classService = new TeacherClassService(db, new FakeCurrentUserService { UserId = teacherId }, NullLogger<TeacherClassService>.Instance);

        var start = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc); // Monday
        var end = new DateTime(2026, 12, 21, 0, 0, 0, DateTimeKind.Utc);  // Monday (3 Mondays: Dec 7, 14, 21)
        var created = await CreateSampleClassAsync(classService, start, end, "MONDAY");

        var firstRun = await classService.GenerateOfficialScheduleAsync(created.Id);
        var secondRun = await classService.GenerateOfficialScheduleAsync(created.Id);

        Assert.Equal(3, firstRun.Count);
        Assert.Equal(3, secondRun.Count);
        var datedSessions = await db.TeachingClassSchedules
            .Where(s => s.ClassId == created.Id && s.SessionDate.HasValue)
            .ToListAsync();
        Assert.Equal(3, datedSessions.Count);
        Assert.All(datedSessions, s =>
        {
            Assert.NotNull(s.SessionDate);
            Assert.InRange(s.SessionDate!.Value.Date, start.Date, end.Date);
            Assert.Equal("MONDAY", s.DayOfWeek);
        });
        var cls = await db.TeachingClasses.SingleAsync(c => c.Id == created.Id);
        Assert.True(cls.IsScheduleConfirmed);
        Assert.NotNull(cls.ScheduleConfirmedAt);
    }

    [Fact]
    public async Task ConfirmSchedule_NotifiesOnlyActiveMembersOnce()
    {
        await using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        var activeId = Guid.NewGuid();
        var inactiveId = Guid.NewGuid();
        var service = new TeacherClassService(db, new FakeCurrentUserService { UserId = teacherId },
            NullLogger<TeacherClassService>.Instance, new NotificationService(db));
        var start = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc);
        var created = await CreateSampleClassAsync(service, start, start.AddDays(7));
        db.TeachingClassMembers.AddRange(
            new TeachingClassMember { Id = Guid.NewGuid(), ClassId = created.Id, StudentId = activeId, Status = "ACTIVE" },
            new TeachingClassMember { Id = Guid.NewGuid(), ClassId = created.Id, StudentId = inactiveId, Status = "INACTIVE" });
        await db.SaveChangesAsync();

        await service.GenerateOfficialScheduleAsync(created.Id);
        await service.GenerateOfficialScheduleAsync(created.Id);
        var notice = Assert.Single(await db.UserNotifications.ToListAsync());
        Assert.Equal(activeId, notice.UserId);
        Assert.Equal("/classes", notice.LinkUrl);
        Assert.Equal($"class-schedule-confirmed:{created.Id}", notice.EventKey);
        Assert.False(notice.IsRead);
    }

    [Fact]
    public async Task TC05_TC06_TC07_ScheduleVisibility_EnforcesTeacherAndStudentOwnership()
    {
        await using var db = CreateDbContext();
        var teacherA = Guid.NewGuid();
        var teacherB = Guid.NewGuid();
        var studentAllowed = Guid.NewGuid();
        var studentOther = Guid.NewGuid();

        var classServiceA = new TeacherClassService(db, new FakeCurrentUserService { UserId = teacherA }, NullLogger<TeacherClassService>.Instance);
        var start = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc);
        var end = start.AddDays(7);
        var created = await CreateSampleClassAsync(classServiceA, start, end, "MONDAY");
        await classServiceA.GenerateOfficialScheduleAsync(created.Id);

        db.TeachingClassMembers.Add(new TeachingClassMember
        {
            Id = Guid.NewGuid(),
            ClassId = created.Id,
            StudentId = studentAllowed,
            Status = "ACTIVE"
        });
        await db.SaveChangesAsync();

        var calA = new TeacherCalendarService(db, new FakeCurrentUserService { UserId = teacherA }, new NoOpNotificationService());
        var calB = new TeacherCalendarService(db, new FakeCurrentUserService { UserId = teacherB }, new NoOpNotificationService());
        var calStudentAllowed = new TeacherCalendarService(db, new FakeCurrentUserService { UserId = studentAllowed, Roles = [RoleConstants.Student] }, new NoOpNotificationService());
        var calStudentOther = new TeacherCalendarService(db, new FakeCurrentUserService { UserId = studentOther, Roles = [RoleConstants.Student] }, new NoOpNotificationService());

        var itemsA = await calA.GetTeacherCalendarAsync(start, end, created.Id);
        var itemsB = await calB.GetTeacherCalendarAsync(start, end, created.Id);
        var itemsAllowed = await calStudentAllowed.GetStudentCalendarAsync(start, end);
        var itemsOther = await calStudentOther.GetStudentCalendarAsync(start, end);

        Assert.Equal(2, itemsA.Count);
        Assert.Empty(itemsB);
        Assert.Equal(2, itemsAllowed.Count);
        Assert.Empty(itemsOther);
    }

    [Fact]
    public async Task TC08_TC09_TC10_TC11_TC12_TC13_TC14_OfficialScheduleIsImmutableAndPreservesData()
    {
        await using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        db.Users.Add(new ZhongWenHub.Data.Entities.ApplicationUser
        {
            Id = teacherId,
            UserName = "teacher_t02",
            Email = "teacher_t02@zhongwenhub.test"
        });
        await db.SaveChangesAsync();
        var classService = new TeacherClassService(db, new FakeCurrentUserService { UserId = teacherId }, NullLogger<TeacherClassService>.Instance);
        var calService = new TeacherCalendarService(db, new FakeCurrentUserService { UserId = teacherId }, new NoOpNotificationService());

        var start = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc);
        var end = start.AddDays(7);
        var created = await CreateSampleClassAsync(classService, start, end, "MONDAY");
        await classService.GenerateOfficialScheduleAsync(created.Id);

        var session = await db.TeachingClassSchedules.FirstAsync(s => s.ClassId == created.Id && s.SessionDate.HasValue);
        var attendance = new TeachingClassAttendance
        {
            Id = Guid.NewGuid(),
            ClassId = created.Id,
            ScheduleId = session.Id,
            StudentId = Guid.NewGuid(),
            RecordedByTeacherId = teacherId,
            AttendanceDate = session.SessionDate!.Value,
            Status = "PRESENT"
        };
        db.TeachingClassAttendances.Add(attendance);
        await db.SaveChangesAsync();

        // TC08: Reject date change
        await Assert.ThrowsAsync<ZhongWenHub.Business.Teacher.Exceptions.ScheduleConflictException>(() => calService.UpdateSessionAsync(session.Id, new UpdateCalendarSessionDto
        {
            SessionDate = session.SessionDate!.Value.AddDays(1),
            StartTime = session.StartTime,
            EndTime = session.EndTime
        }));

        // TC09: Reject time change
        await Assert.ThrowsAsync<ZhongWenHub.Business.Teacher.Exceptions.ScheduleConflictException>(() => calService.UpdateSessionAsync(session.Id, new UpdateCalendarSessionDto
        {
            SessionDate = session.SessionDate!.Value,
            StartTime = "20:00",
            EndTime = "21:30"
        }));

        // TC10: Reject cancellation
        await Assert.ThrowsAsync<ZhongWenHub.Business.Teacher.Exceptions.ScheduleConflictException>(() => calService.UpdateSessionStatusAsync(session.Id, new UpdateCalendarSessionStatusDto
        {
            Status = "CANCELLED",
            CancelledReason = "Test"
        }));

        // TC11: Reject adding extra session
        await Assert.ThrowsAsync<ZhongWenHub.Business.Teacher.Exceptions.ScheduleConflictException>(() => calService.CreateSessionAsync(new CreateCalendarSessionDto
        {
            ClassId = created.Id,
            SessionDate = start.AddDays(2),
            StartTime = "19:00",
            EndTime = "20:30"
        }));

        // TC12: Reject bypass via UpdateClassSchedulesAsync & UpdateClassAsync
        await Assert.ThrowsAsync<ZhongWenHub.Business.Teacher.Exceptions.ScheduleConflictException>(() => classService.UpdateClassSchedulesAsync(created.Id,
            [new() { DayOfWeek = "FRIDAY", StartTime = "19:00", EndTime = "20:30" }]));
        await Assert.ThrowsAsync<ZhongWenHub.Business.Teacher.Exceptions.ScheduleConflictException>(() => classService.UpdateClassAsync(created.Id, new UpdateTeachingClassDto
        {
            Name = "Updated",
            HskLevelId = "level-hsk-1",
            Capacity = 15,
            StartDate = start.AddDays(1),
            EndDate = end,
            LocationType = "ONLINE"
        }));

        // TC13 & TC14: Old schedule & attendance preserved
        var reloadedSession = await db.TeachingClassSchedules.SingleAsync(s => s.Id == session.Id);
        Assert.Equal("SCHEDULED", reloadedSession.Status);
        Assert.Equal("19:00", reloadedSession.StartTime);
        var reloadedAtt = await db.TeachingClassAttendances.SingleAsync(a => a.Id == attendance.Id);
        Assert.Equal(session.Id, reloadedAtt.ScheduleId);
    }

    [Fact]
    public async Task TC15_TC16_ArchiveClass_PreservesSchedulesAndAttendancesWithoutOrphans()
    {
        await using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        db.Users.Add(new ZhongWenHub.Data.Entities.ApplicationUser
        {
            Id = teacherId,
            UserName = "teacher_t02",
            Email = "teacher_t02@zhongwenhub.test"
        });
        await db.SaveChangesAsync();
        var classService = new TeacherClassService(db, new FakeCurrentUserService { UserId = teacherId }, NullLogger<TeacherClassService>.Instance);

        var start = new DateTime(2026, 11, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = new DateTime(2026, 11, 15, 0, 0, 0, DateTimeKind.Utc);
        var created = await CreateSampleClassAsync(classService, start, end, "MONDAY");
        await classService.GenerateOfficialScheduleAsync(created.Id);

        var session = await db.TeachingClassSchedules.FirstAsync(s => s.ClassId == created.Id && s.SessionDate.HasValue);
        db.TeachingClassAttendances.Add(new TeachingClassAttendance
        {
            Id = Guid.NewGuid(),
            ClassId = created.Id,
            ScheduleId = session.Id,
            StudentId = Guid.NewGuid(),
            RecordedByTeacherId = teacherId,
            AttendanceDate = session.SessionDate!.Value,
            Status = "PRESENT"
        });
        await db.SaveChangesAsync();

        var archived = await classService.ArchiveClassAsync(created.Id);
        Assert.True(archived);

        var schedules = await db.TeachingClassSchedules.Where(s => s.ClassId == created.Id).ToListAsync();
        var attendances = await db.TeachingClassAttendances.Where(a => a.ClassId == created.Id).ToListAsync();
        Assert.NotEmpty(schedules);
        Assert.Single(attendances);
        Assert.Equal(session.Id, attendances[0].ScheduleId);
    }
}
