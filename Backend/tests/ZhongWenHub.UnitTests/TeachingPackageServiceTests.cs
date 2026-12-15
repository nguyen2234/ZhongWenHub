using Microsoft.EntityFrameworkCore;
using Xunit;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class TeachingPackageServiceTests
{
    private static ApplicationDbContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"pkg-test-{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task CreateUpdatePublish_IncrementsVersion_AndEnforcesOwnership()
    {
        await using var db = CreateInMemoryDb();
        var teacherId = Guid.NewGuid();
        var otherTeacherId = Guid.NewGuid();
        var service = new TeachingPackageService(db);

        var created = await service.CreatePackageAsync(teacherId, new CreateTeachingPackageDto(
            "Gói HSK 1 Chuẩn",
            "Giáo trình HSK 1 kèm bài tập",
            "level-hsk-1",
            null,
            [new TeachingPackageAssignmentTemplateDto("Bài tập 1", "Mô tả", 20, 70, [])]));

        Assert.Equal("DRAFT", created.Status);
        Assert.Equal(1, created.Version);

        var updated = await service.UpdatePackageAsync(created.Id, teacherId, new UpdateTeachingPackageDto(
            "Gói HSK 1 v2",
            "Cập nhật",
            "level-hsk-1",
            null,
            created.AssignmentTemplates));

        Assert.Equal(2, updated.Version);
        Assert.Equal("Gói HSK 1 v2", updated.Title);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.GetPackageByIdAsync(created.Id, otherTeacherId));
    }

    [Fact]
    public async Task ApplyToClassAsync_SnapshotsCourseAndAssignments_WithoutMutatingOnLaterPackageEdit()
    {
        await using var db = CreateInMemoryDb();
        var teacherId = Guid.NewGuid();
        var course1 = new CourseEntity { Id = Guid.NewGuid(), Code = "HSK1", Title = "HSK 1", HskLevel = 1 };
        var course2 = new CourseEntity { Id = Guid.NewGuid(), Code = "HSK2", Title = "HSK 2", HskLevel = 2 };
        db.Courses.AddRange(course1, course2);

        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherId,
            Name = "Lớp A",
            Code = "CLS-A",
            HskLevelId = "level-hsk-1",
            Status = "ACTIVE",
            StartDate = DateTime.UtcNow
        };
        db.TeachingClasses.Add(cls);
        await db.SaveChangesAsync();

        var service = new TeachingPackageService(db);
        var pkg = await service.CreatePackageAsync(teacherId, new CreateTeachingPackageDto(
            "Gói HSK 1",
            "Mô tả",
            "level-hsk-1",
            course1.Id,
            [new TeachingPackageAssignmentTemplateDto("Kiểm tra Bài 1", "Đề 1", 30, 60, [])]));
        await service.SubmitForApprovalAsync(pkg.Id, teacherId);
        var pkgEntity1 = await db.TeachingPackages.FirstAsync(p => p.Id == pkg.Id);
        pkgEntity1.Status = "APPROVED";
        await db.SaveChangesAsync();
        await service.PublishPackageAsync(pkg.Id, teacherId);

        var applied = await service.ApplyToClassAsync(pkg.Id, cls.Id, teacherId, new ApplyTeachingPackageDto(IncludeAssignments: true));
        Assert.True(applied.CurriculumUpdated);
        Assert.Equal(1, applied.CreatedDraftAssignmentsCount);
        Assert.Equal(course1.Id, (await db.TeachingClasses.FirstAsync(c => c.Id == cls.Id)).CourseId);

        // Later package edit must NOT mutate the already-applied class or draft assignment
        await service.UpdatePackageAsync(pkg.Id, teacherId, new UpdateTeachingPackageDto(
            "Gói HSK 2",
            "Đổi khóa",
            "level-hsk-2",
            course2.Id,
            [new TeachingPackageAssignmentTemplateDto("Kiểm tra Bài 2", "Đề 2", 45, 70, [])]));

        var refreshedClass = await db.TeachingClasses.FirstAsync(c => c.Id == cls.Id);
        var assignments = await db.TeachingAssignments.Where(a => a.TeacherId == teacherId).ToListAsync();
        Assert.Equal(course1.Id, refreshedClass.CourseId);
        Assert.Single(assignments);
        Assert.Equal("Kiểm tra Bài 1", assignments[0].Title);
        Assert.Equal("DRAFT", assignments[0].Status);
    }

    [Fact]
    public async Task ApplyToClassAsync_CopiesOnlyPublishedAndApprovedExercises()
    {
        await using var db = CreateInMemoryDb();
        var teacherId = Guid.NewGuid();
        var approvedQ = new ExerciseEntity { Id = Guid.NewGuid(), Title = "Approved Q", Status = "PUBLISHED", ReviewStatus = "APPROVED", CorrectAnswer = "A" };
        var draftQ = new ExerciseEntity { Id = Guid.NewGuid(), Title = "Draft Q", Status = "DRAFT", ReviewStatus = "DRAFT", CorrectAnswer = "B" };
        db.Exercises.AddRange(approvedQ, draftQ);

        var cls = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherId, Name = "Lớp B", Code = "CLS-B", HskLevelId = "level-hsk-1", Status = "ACTIVE", StartDate = DateTime.UtcNow };
        db.TeachingClasses.Add(cls);
        await db.SaveChangesAsync();

        var service = new TeachingPackageService(db);
        var pkg = await service.CreatePackageAsync(teacherId, new CreateTeachingPackageDto(
            "Gói kiểm tra",
            "Mô tả",
            "level-hsk-1",
            null,
            [new TeachingPackageAssignmentTemplateDto("Bài 1", "Đề", 20, 60, [approvedQ.Id, draftQ.Id])]));
        await service.SubmitForApprovalAsync(pkg.Id, teacherId);
        var pkgEntity1 = await db.TeachingPackages.FirstAsync(p => p.Id == pkg.Id);
        pkgEntity1.Status = "APPROVED";
        await db.SaveChangesAsync();
        await service.PublishPackageAsync(pkg.Id, teacherId);

        await service.ApplyToClassAsync(pkg.Id, cls.Id, teacherId, new ApplyTeachingPackageDto(IncludeAssignments: true));

        var copiedQuestions = await db.AssignmentQuestions.ToListAsync();
        Assert.Single(copiedQuestions);
        Assert.Equal(approvedQ.Id, copiedQuestions[0].QuestionBankItemId);
    }

    [Fact]
    public async Task ApplyToClassAsync_RejectsDraftPackage()
    {
        await using var db = CreateInMemoryDb();
        var teacherId = Guid.NewGuid();
        var cls = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherId, Name = "Lớp C", Code = "CLS-C", HskLevelId = "level-hsk-1", Status = "ACTIVE", StartDate = DateTime.UtcNow };
        db.TeachingClasses.Add(cls);
        await db.SaveChangesAsync();

        var service = new TeachingPackageService(db);
        var draftPkg = await service.CreatePackageAsync(teacherId, new CreateTeachingPackageDto("Gói nháp", "Mô tả", "level-hsk-1", null, []));

        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.ApplyToClassAsync(draftPkg.Id, cls.Id, teacherId, new ApplyTeachingPackageDto()));
    }

    [Fact]
    public async Task CreateAndUpdatePackage_RejectValuesExceedingEntityMaxLengths()
    {
        await using var db = CreateInMemoryDb();
        var teacherId = Guid.NewGuid();
        var service = new TeachingPackageService(db);

        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.CreatePackageAsync(teacherId, new CreateTeachingPackageDto(new string('A', 201), "ok", "level-hsk-1", null, [])));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.CreatePackageAsync(teacherId, new CreateTeachingPackageDto("ok", new string('B', 2001), "level-hsk-1", null, [])));

        var valid = await service.CreatePackageAsync(teacherId, new CreateTeachingPackageDto(new string('A', 200), new string('B', 2000), "level-hsk-1", null, []));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.UpdatePackageAsync(valid.Id, teacherId, new UpdateTeachingPackageDto(new string('C', 201), "ok", "level-hsk-1", null, [])));
    }

    [Fact]
    public async Task StudentEnrollAndTeacherApprove_AddsStudentToLinkedClass()
    {
        await using var db = CreateInMemoryDb();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.AddRange(
            new ZhongWenHub.Data.Entities.ApplicationUser { Id = teacherId, UserName = "teacher1", DisplayName = "Cô Lan" },
            new ZhongWenHub.Data.Entities.ApplicationUser { Id = studentId, UserName = "student1", DisplayName = "Minh", Email = "minh@example.com" });

        var service = new TeachingPackageService(db, new ZhongWenHub.Business.Notifications.NotificationService(db));
        var pkg = await service.CreatePackageAsync(teacherId, new CreateTeachingPackageDto(
            "Gói HSK 3 1-1",
            "Kèm 1-1",
            "level-hsk-3",
            null,
            [],
            FeeVnd: 0m,
            TotalSessions: 16,
            ScheduleSummary: "T3-T5 20:00"));
        await service.SubmitForApprovalAsync(pkg.Id, teacherId);
        var pkgEntity1 = await db.TeachingPackages.FirstAsync(p => p.Id == pkg.Id);
        pkgEntity1.Status = "APPROVED";
        await db.SaveChangesAsync();
        var cls = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacherId, Name = pkg.Title, Code = "COHORT-001", HskLevelId = pkg.HskLevelId, Status = "UPCOMING", StartDate = DateTime.UtcNow };
        db.TeachingClasses.Add(cls);
        pkgEntity1.LinkedClassId = cls.Id;
        await db.SaveChangesAsync();
        await service.PublishPackageAsync(pkg.Id, teacherId);

        var enrollment = await service.EnrollAsync(pkg.Id, studentId, new EnrollPackageRequestDto("Em muốn học tối T3/T5"));
        Assert.Equal("APPROVED", enrollment.Status);
        Assert.Equal(cls.Id, enrollment.TargetClassId);

        var member = await db.TeachingClassMembers.FirstOrDefaultAsync(m => m.ClassId == cls.Id && m.StudentId == studentId);
        Assert.NotNull(member);
        Assert.Equal("ACTIVE", member!.Status);
        var notice = Assert.Single(await db.UserNotifications.Where(n => n.UserId == studentId).ToListAsync());
        Assert.Equal($"pkg-enroll-approved:{enrollment.Id}", notice.EventKey);
        Assert.Equal("/classes", notice.LinkUrl);
        Assert.False(notice.IsRead);
        Assert.Single(await db.UserNotifications.Where(n => n.UserId == teacherId).ToListAsync());
        await service.ApproveEnrollmentAsync(enrollment.Id, teacherId, new ReviewPackageEnrollmentDto());
        Assert.Equal(1, await db.UserNotifications.CountAsync(n => n.UserId == studentId));
    }

    [Fact]
    public async Task FreeEnrollment_EnforcesCanonicalCapacity()
    {
        await using var db = CreateInMemoryDb();
        var teacherId = Guid.NewGuid();
        var firstStudentId = Guid.NewGuid();
        var secondStudentId = Guid.NewGuid();
        db.Users.AddRange(
            new ZhongWenHub.Data.Entities.ApplicationUser { Id = firstStudentId, UserName = "student-capacity-1", DisplayName = "Student One", Email = "one@example.com" },
            new ZhongWenHub.Data.Entities.ApplicationUser { Id = secondStudentId, UserName = "student-capacity-2", DisplayName = "Student Two", Email = "two@example.com" });
        var service = new TeachingPackageService(db);
        var created = await service.CreatePackageAsync(teacherId, new CreateTeachingPackageDto(
            "Khóa giới hạn một chỗ", "Mô tả", "level-hsk-1", null, [], Capacity: 1));
        var package = await db.TeachingPackages.SingleAsync(p => p.Id == created.Id);
        package.Status = "OPEN";
        var cohort = new TeachingClass
        {
            TeacherId = teacherId, Name = package.Title, Code = "CAPACITY-001",
            HskLevelId = package.HskLevelId, Status = "UPCOMING",
            StartDate = DateTime.UtcNow.Date, Capacity = 1
        };
        db.TeachingClasses.Add(cohort);
        package.LinkedClassId = cohort.Id;
        await db.SaveChangesAsync();

        var enrollment = await service.EnrollAsync(created.Id, firstStudentId, new EnrollPackageRequestDto());
        Assert.Equal("APPROVED", enrollment.Status);
        Assert.Equal(cohort.Id, enrollment.TargetClassId);
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.EnrollAsync(created.Id, secondStudentId, new EnrollPackageRequestDto()));
        Assert.Equal(1, await db.TeachingPackageEnrollments.CountAsync(e => e.PackageId == created.Id));
    }

    [Fact]
    public async Task FreeEnrollment_RejectsCourseWithoutLinkedClass()
    {
        await using var db = CreateInMemoryDb();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        db.Users.Add(new ZhongWenHub.Data.Entities.ApplicationUser
        {
            Id = studentId, UserName = "student-no-class", Email = "student-no-class@example.com"
        });
        var service = new TeachingPackageService(db);
        var created = await service.CreatePackageAsync(teacherId, new CreateTeachingPackageDto(
            "Khóa chưa liên kết", "Mô tả", "level-hsk-1", null, []));
        var package = await db.TeachingPackages.SingleAsync(p => p.Id == created.Id);
        package.Status = "OPEN";
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.EnrollAsync(created.Id, studentId, new EnrollPackageRequestDto()));
        Assert.False(await db.TeachingPackageEnrollments.AnyAsync(e => e.PackageId == created.Id));
    }
}
