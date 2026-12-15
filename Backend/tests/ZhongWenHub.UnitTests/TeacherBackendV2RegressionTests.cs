using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using ZhongWenHub.Api.Controllers;
using ZhongWenHub.Business.Admin;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Exceptions;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class TeacherBackendV2RegressionTests
{
    private sealed class StubCurrentUser : ICurrentUserService
    {
        public Guid? UserId { get; set; }
        public string? Username => "user";
        public string? Email => "user@zhongwenhub.test";
        public string? FullName => "Test User";
        public IReadOnlyList<string> Roles { get; set; } = [RoleConstants.Teacher];
        public bool IsAuthenticated => UserId.HasValue;
    }

    private sealed class FailingAIProvider : IAIProvider
    {
        public string ProviderName => "Gemini";
        public Task<AIProviderResponse> GenerateContentAsync(AIProviderRequest request, CancellationToken cancellationToken = default)
            => throw new InvalidOperationException("SECRET_PROVIDER_KEY_12345_CONNECTION_REFUSED");
    }

    private sealed class NoOpUsageLogger : IAIUsageLogger
    {
        public Task EnsureWithinDailyBudgetAsync(Guid userId, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task LogAsync(Guid userId, string feature, AIProviderResponse? response, bool success, string? errorCode, CancellationToken cancellationToken = default) => Task.CompletedTask;
    }

    private static ApplicationDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"TeacherV2_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public void StudentCalendarEndpoint_RequiresStudentAccessPolicy()
    {
        var method = typeof(TeacherCalendarController).GetMethod(nameof(TeacherCalendarController.GetStudentCalendar));
        Assert.NotNull(method);
        var auth = method!.GetCustomAttribute<AuthorizeAttribute>();
        Assert.NotNull(auth);
        Assert.Equal(PolicyConstants.StudentAccess, auth!.Policy);
    }

    [Fact]
    public async Task ScheduleImmutability_RemainsLocked_WhenStudentIsPausedOrSuspended()
    {
        await using var db = CreateDb();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherId,
            Name = "HSK 1",
            Code = "HSK1-LOCK",
            StartDate = DateTime.UtcNow.Date,
            EndDate = DateTime.UtcNow.Date.AddDays(30),
            IsScheduleConfirmed = false
        };
        db.Users.Add(new ApplicationUser { Id = teacherId, UserName = "t_lock", DisplayName = "GV" });
        db.TeachingClasses.Add(cls);
        db.TeachingClassMembers.Add(new TeachingClassMember
        {
            Id = Guid.NewGuid(),
            ClassId = cls.Id,
            StudentId = studentId,
            Status = "SUSPENDED"
        });
        await db.SaveChangesAsync();

        var svc = new TeacherClassService(db, new StubCurrentUser { UserId = teacherId }, NullLogger<TeacherClassService>.Instance);
        await Assert.ThrowsAsync<ScheduleConflictException>(() =>
            svc.UpdateClassSchedulesAsync(cls.Id, [new ClassScheduleDto { DayOfWeek = "MONDAY", StartTime = "19:00", EndTime = "20:30" }]));
        await Assert.ThrowsAsync<ScheduleConflictException>(() =>
            svc.UpdateClassAsync(cls.Id, new UpdateTeachingClassDto { Name = "HSK 1", HskLevelId = "level-hsk-1", StartDate = cls.StartDate.AddDays(1), EndDate = cls.EndDate }));
    }

    [Fact]
    public async Task Attendance_ValidatesScheduleAndSupportsMultipleSessionsSameDay()
    {
        await using var db = CreateDb();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        var otherClassId = Guid.NewGuid();
        var today = DateTime.UtcNow.Date;

        db.Users.Add(new ApplicationUser { Id = studentId, UserName = "stu", DisplayName = "Học viên A", Email = "a@test.vn" });
        var cls = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherId, Name = "Lớp 1", Code = "C1", StartDate = today };
        var otherCls = new TeachingClass { Id = otherClassId, TeacherId = teacherId, Name = "Lớp 2", Code = "C2", StartDate = today };
        db.TeachingClasses.AddRange(cls, otherCls);
        db.TeachingClassMembers.Add(new TeachingClassMember { Id = Guid.NewGuid(), ClassId = cls.Id, StudentId = studentId, Status = "ACTIVE" });

        var sessionMorning = new TeachingClassSchedule { Id = Guid.NewGuid(), ClassId = cls.Id, SessionDate = today, DayOfWeek = "MONDAY", StartTime = "08:00", EndTime = "09:30" };
        var sessionEvening = new TeachingClassSchedule { Id = Guid.NewGuid(), ClassId = cls.Id, SessionDate = today, DayOfWeek = "MONDAY", StartTime = "19:00", EndTime = "20:30" };
        var weeklyTemplate = new TeachingClassSchedule { Id = Guid.NewGuid(), ClassId = cls.Id, SessionDate = null, DayOfWeek = "MONDAY", StartTime = "14:00", EndTime = "15:30" };
        var otherSession = new TeachingClassSchedule { Id = Guid.NewGuid(), ClassId = otherClassId, SessionDate = today, DayOfWeek = "MONDAY", StartTime = "10:00", EndTime = "11:30" };
        db.TeachingClassSchedules.AddRange(sessionMorning, sessionEvening, weeklyTemplate, otherSession);
        await db.SaveChangesAsync();

        var svc = new TeacherAttendanceService(db, new StubCurrentUser { UserId = teacherId }, NullLogger<TeacherAttendanceService>.Instance);

        await Assert.ThrowsAsync<ArgumentException>(() => svc.RecordClassAttendanceAsync(cls.Id, new RecordClassAttendanceDto
        {
            AttendanceDate = today,
            ScheduleId = weeklyTemplate.Id,
            Records = [new RecordAttendanceItemDto { StudentId = studentId, Status = "PRESENT" }]
        }));
        await Assert.ThrowsAsync<ArgumentException>(() => svc.RecordClassAttendanceAsync(cls.Id, new RecordClassAttendanceDto
        {
            AttendanceDate = today,
            ScheduleId = otherSession.Id,
            Records = [new RecordAttendanceItemDto { StudentId = studentId, Status = "PRESENT" }]
        }));

        await svc.RecordClassAttendanceAsync(cls.Id, new RecordClassAttendanceDto
        {
            AttendanceDate = today,
            ScheduleId = sessionMorning.Id,
            Records = [new RecordAttendanceItemDto { StudentId = studentId, Status = "PRESENT" }]
        });
        await svc.RecordClassAttendanceAsync(cls.Id, new RecordClassAttendanceDto
        {
            AttendanceDate = today,
            ScheduleId = sessionEvening.Id,
            Records = [new RecordAttendanceItemDto { StudentId = studentId, Status = "ABSENT" }]
        });

        var records = await db.TeachingClassAttendances.Where(a => a.ClassId == cls.Id).ToListAsync();
        Assert.Equal(2, records.Count);
        Assert.Equal("PRESENT", records.Single(r => r.ScheduleId == sessionMorning.Id).Status);
        Assert.Equal("ABSENT", records.Single(r => r.ScheduleId == sessionEvening.Id).Status);
    }

    [Fact]
    public async Task PackageApproval_AndEnrollmentScheduleIntegration_WorksEndToEnd()
    {
        await using var db = CreateDb();
        var teacherId = Guid.NewGuid();
        var adminId = Guid.NewGuid();
        var studentId = Guid.NewGuid();

        db.Users.AddRange(
            new ApplicationUser { Id = teacherId, UserName = "t1", DisplayName = "GV 1" },
            new ApplicationUser { Id = studentId, UserName = "s1", DisplayName = "HV 1", Email = "s1@test.vn" });

        var start = DateTime.UtcNow.Date.AddDays(3);
        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherId,
            Name = "HSK 2",
            Code = "HSK2-PKG",
            StartDate = start,
            EndDate = start.AddDays(7),
            Capacity = 10
        };
        db.TeachingClasses.Add(cls);
        db.TeachingClassSchedules.Add(new TeachingClassSchedule
        {
            Id = Guid.NewGuid(),
            ClassId = cls.Id,
            DayOfWeek = "MONDAY",
            StartTime = "19:00",
            EndTime = "20:30"
        });
        await db.SaveChangesAsync();

        var notifSvc = new NotificationService(db);
        var pkgSvc = new TeachingPackageService(db, notifSvc);
        var adminSvc = new AdminOperationsService(db, null!, NullLogger<AdminOperationsService>.Instance);

        var pkg = await pkgSvc.CreatePackageAsync(teacherId, new CreateTeachingPackageDto("Gói HSK 2", "Mô tả", "level-hsk-2", null, [], 0, 10, "T2 19:00", 10, start, start.AddDays(7)));
        await Assert.ThrowsAsync<InvalidOperationException>(() => pkgSvc.PublishPackageAsync(pkg.Id, teacherId));

        var submitted = await pkgSvc.SubmitForApprovalAsync(pkg.Id, teacherId);
        Assert.Equal("PENDING_APPROVAL", submitted.Status);

        var approvedPkg = await adminSvc.ApproveTeachingPackageAsync(pkg.Id, adminId);
        Assert.Equal("OPEN", approvedPkg!.Status);
        Assert.Equal(adminId, approvedPkg.ReviewedByAdminId);

        var published = await pkgSvc.PublishPackageAsync(pkg.Id, teacherId);
        Assert.Equal("OPEN", published.Status);

        var enr = await pkgSvc.EnrollAsync(pkg.Id, studentId, new EnrollPackageRequestDto("Đăng ký"));
        // Retry notification idempotency check
        await notifSvc.CreateIdempotentNotificationAsync(teacherId, $"pkg-enroll:{enr.Id}", "Dup", "Dup");
        Assert.Single(await db.UserNotifications.Where(n => n.UserId == teacherId).ToListAsync());

        Assert.Equal("APPROVED", enr.Status);

        var refreshedClass = await db.TeachingClasses.FirstAsync(c => c.Id == approvedPkg.TargetClassId);
        Assert.False(refreshedClass.IsScheduleConfirmed);
        Assert.Empty(await db.TeachingClassSchedules.Where(s => s.ClassId == refreshedClass.Id).ToListAsync());
        Assert.True(await db.TeachingClassMembers.AnyAsync(m => m.ClassId == refreshedClass.Id && m.StudentId == studentId && m.Status == "ACTIVE"));

        var classSvc = new TeacherClassService(db, new StubCurrentUser { UserId = teacherId }, NullLogger<TeacherClassService>.Instance);
        await classSvc.UpdateClassSchedulesAsync(refreshedClass.Id,
        [
            new ClassScheduleDto { DayOfWeek = start.DayOfWeek.ToString().ToUpperInvariant(), StartTime = "19:00", EndTime = "20:30" }
        ]);
        var sessions = await classSvc.GenerateOfficialScheduleAsync(refreshedClass.Id);
        Assert.NotEmpty(sessions);
        Assert.True(refreshedClass.IsScheduleConfirmed);
        await Assert.ThrowsAsync<ScheduleConflictException>(() => classSvc.UpdateClassSchedulesAsync(refreshedClass.Id, []));
    }

    [Fact]
    public async Task StudentSuspension_AndPrivateNotes_EnforceScopeAndOwnership()
    {
        await using var db = CreateDb();
        var teacherA = Guid.NewGuid();
        var teacherB = Guid.NewGuid();
        var studentId = Guid.NewGuid();

        db.Users.Add(new ApplicationUser { Id = studentId, UserName = "s1", DisplayName = "HV 1", Email = "s1@test.vn" });
        var clsA = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherA, Name = "Lớp A", Code = "CA" };
        var clsB = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherB, Name = "Lớp B", Code = "CB" };
        db.TeachingClasses.AddRange(clsA, clsB);
        db.TeachingClassMembers.AddRange(
            new TeachingClassMember { Id = Guid.NewGuid(), ClassId = clsA.Id, StudentId = studentId, Status = "ACTIVE" },
            new TeachingClassMember { Id = Guid.NewGuid(), ClassId = clsB.Id, StudentId = studentId, Status = "ACTIVE" });
        await db.SaveChangesAsync();

        var stuSvcA = new TeacherStudentService(db, new StubCurrentUser { UserId = teacherA });

        await Assert.ThrowsAsync<ArgumentException>(() => stuSvcA.SuspendStudentInClassAsync(studentId, clsA.Id, "   "));
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => stuSvcA.AddStudentNoteAsync(studentId, new CreateTeacherStudentNoteDto { ClassId = clsB.Id, Note = "Forged" }));

        var suspended = await stuSvcA.SuspendStudentInClassAsync(studentId, clsA.Id, "Vi phạm nội quy lớp");
        Assert.Equal("SUSPENDED", suspended.Status);
        Assert.Equal("ACTIVE", (await db.TeachingClassMembers.FirstAsync(m => m.ClassId == clsB.Id && m.StudentId == studentId)).Status);
    }

    [Fact]
    public async Task Curriculum_CopyAndClassSnapshot_StayIndependent()
    {
        await using var db = CreateDb();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        var course = new CourseEntity { Id = Guid.NewGuid(), Code = "SYS-1", Title = "HSK 1 Chuẩn", HskLevel = 1, Status = "PUBLISHED" };
        var unit = new UnitEntity { Id = Guid.NewGuid(), CourseId = course.Id, UnitNumber = 1, TitleZh = "第一课", TitleVi = "Bài 1" };
        var lesson = new LessonEntity { Id = Guid.NewGuid(), CourseId = course.Id, UnitId = unit.Id, LessonNumber = 1, TitleZh = "你好", TitleVi = "Xin chào", Status = "PUBLISHED" };
        db.Courses.Add(course);
        db.Units.Add(unit);
        db.Lessons.Add(lesson);

        var cls = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherId, Name = "Lớp K1", Code = "K1" };
        db.Users.Add(new ApplicationUser { Id = teacherId, UserName = "t_lock", DisplayName = "GV" });
        db.TeachingClasses.Add(cls);
        db.TeachingClassMembers.Add(new TeachingClassMember { Id = Guid.NewGuid(), ClassId = cls.Id, StudentId = studentId, Status = "ACTIVE" });
        await db.SaveChangesAsync();

        var curSvc = new TeacherCurriculumService(db, new StubCurrentUser { UserId = teacherId });
        var copied = await curSvc.CopySystemCurriculumAsync(course.Id);
        Assert.Single(copied.Lessons);

        var classSvc = new TeacherClassService(db, new StubCurrentUser { UserId = teacherId }, NullLogger<TeacherClassService>.Instance);
        await classSvc.SetClassCurriculumAsync(cls.Id, new SetClassCurriculumDto { TeacherCurriculumId = copied.Id });

        // Mutate personal curriculum AFTER class selection
        await curSvc.AddLessonAsync(copied.Id, new SaveTeacherCurriculumLessonDto { UnitNumber = 1, LessonNumber = 2, Title = "谢谢" });

        // Class snapshot must still have only 1 lesson (version 1)
        var classCur = await classSvc.GetClassCurriculumAsync(cls.Id);
        Assert.Equal(1, classCur.CurriculumVersion);
        Assert.Single(classCur.Units[0].Lessons);

        var stuClassSvc = new TeacherClassService(db, new StubCurrentUser { UserId = studentId, Roles = [RoleConstants.Student] }, NullLogger<TeacherClassService>.Instance);
        var stuCur = await stuClassSvc.GetStudentClassCurriculumAsync(cls.Id);
        Assert.Single(stuCur.Units[0].Lessons);
    }

    [Fact]
    public async Task IndividualAssignmentTarget_AndHardDeadline_AndAiFailureHandling_Work()
    {
        await using var db = CreateDb();
        var teacherId = Guid.NewGuid();
        var adminId = Guid.NewGuid();
        var studentTargetId = Guid.NewGuid();
        var studentOtherId = Guid.NewGuid();

        var adminRole = new ApplicationRole { Id = Guid.NewGuid(), Name = RoleConstants.Admin, NormalizedName = RoleConstants.Admin.ToUpperInvariant() };
        db.Roles.Add(adminRole);
        db.UserRoles.Add(new IdentityUserRole<Guid> { RoleId = adminRole.Id, UserId = adminId });

        db.Users.Add(new ApplicationUser { Id = studentTargetId, UserName = "stutarget", DisplayName = "HV Target" });
        var cls = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherId, Name = "Lớp A", Code = "LA" };
        db.Users.Add(new ApplicationUser { Id = teacherId, UserName = "t_lock", DisplayName = "GV" });
        db.TeachingClasses.Add(cls);
        db.TeachingClassMembers.AddRange(
            new TeachingClassMember { Id = Guid.NewGuid(), ClassId = cls.Id, StudentId = studentTargetId, Status = "ACTIVE" },
            new TeachingClassMember { Id = Guid.NewGuid(), ClassId = cls.Id, StudentId = studentOtherId, Status = "ACTIVE" });
        await db.SaveChangesAsync();

        var assignSvc = new TeacherAssignmentService(db, new StubCurrentUser { UserId = teacherId }, NullLogger<TeacherAssignmentService>.Instance);
        var created = await assignSvc.CreateAssignmentAsync(new CreateAssignmentDto
        {
            Title = "Bài riêng",
            IndividualTargets = [new IndividualAssignmentTargetInputDto { ClassId = cls.Id, StudentId = studentTargetId, DueDate = DateTime.UtcNow.AddMinutes(-5) }],
            Questions = [new CreateAssignmentQuestionDto { Prompt = "Q1", CorrectAnswer = "A", Points = 10 }]
        });
        await assignSvc.PublishAssignmentAsync(created.Id);

        var hwTarget = new StudentHomeworkService(db, new StubCurrentUser { UserId = studentTargetId, Roles = [RoleConstants.Student] }, NullLogger<StudentHomeworkService>.Instance);
        var hwOther = new StudentHomeworkService(db, new StubCurrentUser { UserId = studentOtherId, Roles = [RoleConstants.Student] }, NullLogger<StudentHomeworkService>.Instance);

        Assert.Single(await hwTarget.GetMyHomeworkListAsync());
        Assert.Empty(await hwOther.GetMyHomeworkListAsync());
        await Assert.ThrowsAsync<InvalidOperationException>(() => hwTarget.StartHomeworkAttemptAsync(created.Id));

        // AI Analytics provider failure must not leak raw exception and must notify Admin
        db.StudentAssignmentSubmissions.AddRange(
            new StudentAssignmentSubmission { Id = Guid.NewGuid(), AssignmentId = created.Id, ClassId = cls.Id, StudentId = studentTargetId, Status = "GRADED", IsResultPublished = true, Score = 80, MaxScore = 100, SubmittedAt = DateTime.UtcNow },
            new StudentAssignmentSubmission { Id = Guid.NewGuid(), AssignmentId = created.Id, ClassId = cls.Id, StudentId = studentTargetId, Status = "GRADED", IsResultPublished = true, Score = 90, MaxScore = 100, SubmittedAt = DateTime.UtcNow });
        await db.SaveChangesAsync();

        var analyticsSvc = new TeacherAnalyticsService(db, new StubCurrentUser { UserId = teacherId }, new FailingAIProvider(), new NoOpUsageLogger(), new NotificationService(db));
        var analytics = await analyticsSvc.GetStudentAnalyticsAsync(studentTargetId, includeAi: true);
        Assert.Equal("UNAVAILABLE", analytics.InterpretationStatus);
        Assert.Equal("AI_UNAVAILABLE", analytics.InterpretationErrorCode);
        Assert.DoesNotContain("SECRET_PROVIDER_KEY", analytics.InterpretationError ?? string.Empty);
        Assert.Single(await db.UserNotifications.Where(n => n.UserId == adminId).ToListAsync());
    }
}
