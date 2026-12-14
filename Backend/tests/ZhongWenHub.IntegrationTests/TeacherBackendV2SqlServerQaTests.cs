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

public class TeacherBackendV2SqlServerQaTests
{
    private sealed class FakeCurrentUserService : ICurrentUserService
    {
        public Guid? UserId { get; set; }
        public string? Username => "teacher_qa";
        public string? Email => "teacher_qa@zhongwenhub.test";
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

    private static async Task<ApplicationUser> SeedUserAsync(ApplicationDbContext db, string prefix)
    {
        var id = Guid.NewGuid();
        var user = new ApplicationUser
        {
            Id = id,
            UserName = $"{prefix}_{id:N}"[..24],
            NormalizedUserName = $"{prefix}_{id:N}"[..24].ToUpperInvariant(),
            Email = $"{prefix}_{id:N}@zhongwenhub.test",
            NormalizedEmail = $"{prefix}_{id:N}@ZHONGWENHUB.TEST",
            EmailConfirmed = true,
            DisplayName = $"{prefix} {id:N}"[..24],
            Status = UserStatus.ACTIVE,
            CreatedAt = DateTime.UtcNow
        };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    [SqlServerFact]
    public async Task T02_ConcurrentGenerateOfficialSchedule_And_Immutability_OnSqlServer()
    {
        await using var setupDb = CreateSqlServerContext();
        var teacher = await SeedUserAsync(setupDb, "t02_teacher");

        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacher.Id,
            Name = "SQL QA Concurrent",
            Code = $"QA-{Guid.NewGuid():N}"[..12],
            HskLevelId = "level-hsk-1",
            Capacity = 10,
            StartDate = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc),
            EndDate = new DateTime(2026, 12, 21, 0, 0, 0, DateTimeKind.Utc)
        };
        setupDb.TeachingClasses.Add(cls);
        setupDb.TeachingClassSchedules.Add(new TeachingClassSchedule
        {
            Id = Guid.NewGuid(),
            ClassId = cls.Id,
            DayOfWeek = "MONDAY",
            StartTime = "19:00",
            EndTime = "20:30"
        });
        await setupDb.SaveChangesAsync();

        await using var db1 = CreateSqlServerContext();
        await using var db2 = CreateSqlServerContext();
        var svc1 = new TeacherClassService(db1, new FakeCurrentUserService { UserId = teacher.Id }, NullLogger<TeacherClassService>.Instance);
        var svc2 = new TeacherClassService(db2, new FakeCurrentUserService { UserId = teacher.Id }, NullLogger<TeacherClassService>.Instance);

        await Task.WhenAll(
            svc1.GenerateOfficialScheduleAsync(cls.Id),
            svc2.GenerateOfficialScheduleAsync(cls.Id));

        await using var verifyDb = CreateSqlServerContext();
        var datedCount = await verifyDb.TeachingClassSchedules.CountAsync(s => s.ClassId == cls.Id && s.SessionDate.HasValue);
        Assert.Equal(3, datedCount);

        var reloaded = await verifyDb.TeachingClasses.SingleAsync(c => c.Id == cls.Id);
        Assert.True(reloaded.IsScheduleConfirmed);
        Assert.NotNull(reloaded.RowVersion);
        Assert.NotEmpty(reloaded.RowVersion!);

        var verifySvc = new TeacherClassService(verifyDb, new FakeCurrentUserService { UserId = teacher.Id }, NullLogger<TeacherClassService>.Instance);
        await Assert.ThrowsAsync<ScheduleConflictException>(() =>
            verifySvc.UpdateClassSchedulesAsync(cls.Id, [new() { DayOfWeek = "FRIDAY", StartTime = "19:00", EndTime = "20:30" }]));
        await Assert.ThrowsAsync<ScheduleConflictException>(() =>
            verifySvc.UpdateClassAsync(cls.Id, new UpdateTeachingClassDto
            {
                Name = "SQL QA Concurrent",
                HskLevelId = "level-hsk-1",
                Capacity = 10,
                StartDate = new DateTime(2026, 12, 8, 0, 0, 0, DateTimeKind.Utc),
                EndDate = new DateTime(2026, 12, 21, 0, 0, 0, DateTimeKind.Utc),
                LocationType = "ONLINE"
            }));
    }

    [SqlServerFact]
    public async Task T01_T02_RestrictForeignKeys_And_ScheduleUniqueIndex_OnSqlServer()
    {
        await using var db = CreateSqlServerContext();
        var teacher = await SeedUserAsync(db, "t01_teacher");
        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacher.Id,
            Name = "SQL QA Restrict",
            Code = $"QA-{Guid.NewGuid():N}"[..12],
            HskLevelId = "level-hsk-1",
            Capacity = 10,
            StartDate = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc)
        };
        db.TeachingClasses.Add(cls);
        var sessionDate = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc);
        db.TeachingClassSchedules.Add(new TeachingClassSchedule
        {
            Id = Guid.NewGuid(),
            ClassId = cls.Id,
            SessionDate = sessionDate,
            DayOfWeek = "MONDAY",
            StartTime = "19:00",
            EndTime = "20:30"
        });
        await db.SaveChangesAsync();

        // Duplicate dated session rejected by filtered unique index
        db.TeachingClassSchedules.Add(new TeachingClassSchedule
        {
            Id = Guid.NewGuid(),
            ClassId = cls.Id,
            SessionDate = sessionDate,
            DayOfWeek = "MONDAY",
            StartTime = "19:00",
            EndTime = "20:30"
        });
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        db.ChangeTracker.Clear();

        // Restrict FK prevents deleting class with schedules
        var loadedCls = await db.TeachingClasses.SingleAsync(c => c.Id == cls.Id);
        db.TeachingClasses.Remove(loadedCls);
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }

    [SqlServerFact]
    public async Task T03_FreePackageEnrollment_UniqueIndex_And_AtomicClassMembership_OnSqlServer()
    {
        await using var db = CreateSqlServerContext();
        var teacher = await SeedUserAsync(db, "t03_teacher");
        var student = await SeedUserAsync(db, "t03_student");
        var admin = await SeedUserAsync(db, "t03_admin");

        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacher.Id,
            Name = "SQL QA Package Class",
            Code = $"QA-{Guid.NewGuid():N}"[..12],
            HskLevelId = "level-hsk-1",
            Capacity = 5,
            StartDate = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc),
            EndDate = new DateTime(2026, 12, 21, 0, 0, 0, DateTimeKind.Utc)
        };
        db.TeachingClasses.Add(cls);
        db.TeachingClassSchedules.Add(new TeachingClassSchedule
        {
            Id = Guid.NewGuid(),
            ClassId = cls.Id,
            DayOfWeek = "MONDAY",
            StartTime = "18:00",
            EndTime = "19:30"
        });

        var pkg = new TeachingPackage
        {
            Id = Guid.NewGuid(),
            TeacherId = teacher.Id,
            Title = "HSK 1 SQL QA Package",
            Description = "Test",
            HskLevelId = "level-hsk-1",
            // This integration case exercises free enrollment uniqueness and class membership;
            // keep it free so it respects the paid-enrollment verification gate.
            FeeVnd = 0m,
            TotalSessions = 4,
            ScheduleSummary = "MONDAY 18:00-19:30",
            LinkedClassId = cls.Id,
            ReviewedByAdminId = admin.Id,
            ReviewedAt = DateTime.UtcNow,
            Status = "PUBLISHED"
        };
        db.TeachingPackages.Add(pkg);
        await db.SaveChangesAsync();

        var pkgSvc = new TeachingPackageService(db);
        var enrollment = await pkgSvc.EnrollAsync(pkg.Id, student.Id, new EnrollPackageRequestDto
        {
            Note = "QA enrollment"
        });
        Assert.Equal("APPROVED", enrollment.Status);

        // Filtered unique index rejects second active (PENDING/APPROVED) enrollment for same student & package
        db.TeachingPackageEnrollments.Add(new TeachingPackageEnrollment
        {
            Id = Guid.NewGuid(),
            PackageId = pkg.Id,
            StudentId = student.Id,
            Status = "PENDING"
        });
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        db.ChangeTracker.Clear();

        // Free enrollment atomically creates membership and locks class schedule.
        Assert.True(await db.TeachingClassMembers.AnyAsync(m => m.ClassId == cls.Id && m.StudentId == student.Id && m.Status == "ACTIVE"));
        var updatedClass = await db.TeachingClasses.SingleAsync(c => c.Id == cls.Id);
        Assert.True(updatedClass.IsScheduleConfirmed);
    }

    [SqlServerFact]
    public async Task T05_Attendance_MultipleSessionsSameDay_Upsert_And_LegacyNullSchedule_OnSqlServer()
    {
        await using var db = CreateSqlServerContext();
        var teacher = await SeedUserAsync(db, "t05_teacher");
        var student = await SeedUserAsync(db, "t05_student");

        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacher.Id,
            Name = "SQL QA Attendance",
            Code = $"QA-{Guid.NewGuid():N}"[..12],
            HskLevelId = "level-hsk-1",
            Capacity = 10,
            StartDate = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc)
        };
        db.TeachingClasses.Add(cls);
        db.TeachingClassMembers.Add(new TeachingClassMember
        {
            Id = Guid.NewGuid(),
            ClassId = cls.Id,
            StudentId = student.Id,
            Status = "ACTIVE",
            EnrolledAt = DateTime.UtcNow
        });

        var day = new DateTime(2026, 12, 7, 0, 0, 0, DateTimeKind.Utc);
        var s1 = new TeachingClassSchedule { Id = Guid.NewGuid(), ClassId = cls.Id, SessionDate = day, DayOfWeek = "MONDAY", StartTime = "09:00", EndTime = "10:30" };
        var s2 = new TeachingClassSchedule { Id = Guid.NewGuid(), ClassId = cls.Id, SessionDate = day, DayOfWeek = "MONDAY", StartTime = "19:00", EndTime = "20:30" };
        db.TeachingClassSchedules.AddRange(s1, s2);
        await db.SaveChangesAsync();

        var attSvc = new TeacherAttendanceService(db, new FakeCurrentUserService { UserId = teacher.Id }, NullLogger<TeacherAttendanceService>.Instance);

        await attSvc.RecordClassAttendanceAsync(cls.Id, new RecordClassAttendanceDto
        {
            ScheduleId = s1.Id,
            AttendanceDate = day,
            Records = [new RecordAttendanceItemDto { StudentId = student.Id, Status = "PRESENT" }]
        });
        await attSvc.RecordClassAttendanceAsync(cls.Id, new RecordClassAttendanceDto
        {
            ScheduleId = s2.Id,
            AttendanceDate = day,
            Records = [new RecordAttendanceItemDto { StudentId = student.Id, Status = "LATE" }]
        });
        // Upsert s1
        await attSvc.RecordClassAttendanceAsync(cls.Id, new RecordClassAttendanceDto
        {
            ScheduleId = s1.Id,
            AttendanceDate = day,
            Records = [new RecordAttendanceItemDto { StudentId = student.Id, Status = "EXCUSED" }]
        });

        var records = await db.TeachingClassAttendances.Where(a => a.ClassId == cls.Id && a.StudentId == student.Id).ToListAsync();
        Assert.Equal(2, records.Count);
        Assert.Equal("EXCUSED", records.Single(r => r.ScheduleId == s1.Id).Status);
        Assert.Equal("LATE", records.Single(r => r.ScheduleId == s2.Id).Status);

        // Legacy null ScheduleId unique index
        db.TeachingClassAttendances.Add(new TeachingClassAttendance
        {
            Id = Guid.NewGuid(),
            ClassId = cls.Id,
            StudentId = student.Id,
            ScheduleId = null,
            AttendanceDate = day,
            Status = "PRESENT",
            RecordedByTeacherId = teacher.Id
        });
        await db.SaveChangesAsync();

        db.TeachingClassAttendances.Add(new TeachingClassAttendance
        {
            Id = Guid.NewGuid(),
            ClassId = cls.Id,
            StudentId = student.Id,
            ScheduleId = null,
            AttendanceDate = day,
            Status = "ABSENT",
            RecordedByTeacherId = teacher.Id
        });
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }

    [SqlServerFact]
    public async Task T07_T09_AssignmentTargetAndNotificationFilteredUniqueIndexes_OnSqlServer()
    {
        await using var db = CreateSqlServerContext();
        var teacher = await SeedUserAsync(db, "t07_teacher");
        var student1 = await SeedUserAsync(db, "t07_student1");
        var student2 = await SeedUserAsync(db, "t07_student2");

        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacher.Id,
            Name = "SQL QA Assignment",
            Code = $"QA-{Guid.NewGuid():N}"[..12],
            HskLevelId = "level-hsk-1",
            Capacity = 10,
            StartDate = DateTime.UtcNow
        };
        var assignment = new TeachingAssignment
        {
            Id = Guid.NewGuid(),
            TeacherId = teacher.Id,
            Title = "QA Assignment",
            Status = "PUBLISHED",
            CreatedAt = DateTime.UtcNow
        };
        db.TeachingClasses.Add(cls);
        db.TeachingAssignments.Add(assignment);
        await db.SaveChangesAsync();

        // Individual targets allow multiple distinct students in same class
        db.AssignmentTargets.AddRange(
            new AssignmentTarget { Id = Guid.NewGuid(), AssignmentId = assignment.Id, ClassId = cls.Id, StudentId = student1.Id },
            new AssignmentTarget { Id = Guid.NewGuid(), AssignmentId = assignment.Id, ClassId = cls.Id, StudentId = student2.Id });
        await db.SaveChangesAsync();

        // Duplicate individual target rejected
        db.AssignmentTargets.Add(new AssignmentTarget { Id = Guid.NewGuid(), AssignmentId = assignment.Id, ClassId = cls.Id, StudentId = student1.Id });
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        db.ChangeTracker.Clear();

        // Notification EventKey filtered unique index
        var eventKey = $"qa_event:{Guid.NewGuid():N}";
        db.UserNotifications.Add(new UserNotification
        {
            Id = Guid.NewGuid(),
            UserId = student1.Id,
            Type = "INFO",
            Title = "Test",
            Message = "First",
            EventKey = eventKey,
            CreatedAt = DateTime.UtcNow
        });
        await db.SaveChangesAsync();

        db.UserNotifications.Add(new UserNotification
        {
            Id = Guid.NewGuid(),
            UserId = student1.Id,
            Type = "INFO",
            Title = "Test",
            Message = "Duplicate",
            EventKey = eventKey,
            CreatedAt = DateTime.UtcNow
        });
        await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
    }
}
