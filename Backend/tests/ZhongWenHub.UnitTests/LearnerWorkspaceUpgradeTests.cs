using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Xunit;
using ZhongWenHub.Business.Learning;
using ZhongWenHub.Business.Learning.DTOs;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class LearnerWorkspaceUpgradeTests
{
    private static ApplicationDbContext CreateInMemoryDb(string? dbName = null)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(dbName ?? $"LearnerUpgrade_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task CheckInTodayAsync_IsIdempotent_EvenUnderConcurrentRequests()
    {
        var dbName = $"ConcurrentCheckIn_{Guid.NewGuid()}";
        var userId = Guid.NewGuid();

        // Execute 5 concurrent check-in calls sharing the same database
        var tasks = Enumerable.Range(0, 5).Select(async _ =>
        {
            await using var db = CreateInMemoryDb(dbName);
            var service = new LearningService(db);
            return await service.CheckInTodayAsync(userId);
        });

        var results = await Task.WhenAll(tasks);

        Assert.Equal(1, results.Count(r => !r.AlreadyCheckedIn && r.XpAwarded == 10));
        Assert.Equal(4, results.Count(r => r.AlreadyCheckedIn && r.XpAwarded == 0));
        Assert.All(results, r => Assert.Equal(1, r.StreakDays));

        await using var verifyDb = CreateInMemoryDb(dbName);
        var verifyService = new LearningService(verifyDb);
        var state = await verifyService.GetStudentLearningStateAsync(userId);
        Assert.Equal(10, state.XpTotal);
        Assert.Equal(1, state.StreakDays);
    }

    [Fact]
    public async Task CompleteLessonAsync_IsIdempotent_AndPersistsHskProgress()
    {
        var dbName = $"HskProgress_{Guid.NewGuid()}";
        var userId = Guid.NewGuid();
        var courseId = Guid.NewGuid();
        var lessonId = Guid.NewGuid();

        await using (var seedDb = CreateInMemoryDb(dbName))
        {
            seedDb.Courses.Add(new CourseEntity
            {
                Id = courseId,
                HskLevel = 1,
                Title = "HSK 1",
                Status = "PUBLISHED"
            });
            seedDb.Lessons.Add(new LessonEntity
            {
                Id = lessonId,
                CourseId = courseId,
                LessonNumber = 1,
                OrderIndex = 1,
                TitleZh = "你好",
                TitleVi = "Xin chào",
                XpReward = 50,
                Status = "PUBLISHED"
            });
            await seedDb.SaveChangesAsync();
        }

        await using (var db1 = CreateInMemoryDb(dbName))
        {
            var svc1 = new LearningService(db1);
            var first = await svc1.CompleteLessonAsync(userId, lessonId.ToString(), new CompleteLessonDto { QuizScore = 5, TotalQuizQuestions = 5 });
            Assert.Equal(50, first.XpTotal);

            var second = await svc1.CompleteLessonAsync(userId, lessonId.ToString(), new CompleteLessonDto { QuizScore = 5, TotalQuizQuestions = 5 });
            Assert.Equal(50, second.XpTotal);
        }

        // Verify persistence across a fresh DbContext / service instance
        await using (var db2 = CreateInMemoryDb(dbName))
        {
            var svc2 = new LearningService(db2);
            var progress = await svc2.GetHskProgressAsync(userId);
            var hsk1 = Assert.Single(progress, p => p.HskLevel == 1);
            Assert.Equal(1, hsk1.CompletedLessons);
            Assert.Equal(100, hsk1.Percent);
        }
    }

    [Fact]
    public async Task GetRandomDailyVocabulariesAsync_HandlesFewerThan5Words_AndDeduplicatesHanzi()
    {
        await using var db = CreateInMemoryDb();
        db.Vocabularies.AddRange(
            new VocabularyEntity
            {
                Id = Guid.NewGuid(),
                Hanzi = "学习",
                Pinyin = "xuéxí",
                MeaningVi = "Học tập",
                HskLevel = 1,
                Status = "PUBLISHED",
                ExamplesJson = "[{\"hanzi\":\"我喜欢学习中文。\",\"meaning\":\"Tôi thích học tiếng Trung.\"}]"
            },
            new VocabularyEntity
            {
                Id = Guid.NewGuid(),
                Hanzi = "学习",
                Pinyin = "xuéxí",
                MeaningVi = "Học hỏi",
                HskLevel = 2,
                Status = "PUBLISHED",
                ExamplesJson = "[{\"hanzi\":\"我喜欢学习中文。\",\"meaning\":\"Tôi thích học tiếng Trung.\"}]"
            },
            new VocabularyEntity
            {
                Id = Guid.NewGuid(),
                Hanzi = "秘密",
                Pinyin = "mìmì",
                MeaningVi = "Bí mật",
                HskLevel = 4,
                Status = "DRAFT"
            });
        await db.SaveChangesAsync();

        var service = new LearningService(db);
        var slides = await service.GetRandomDailyVocabulariesAsync(5);

        var item = Assert.Single(slides);
        Assert.Equal("学习", item.Hanzi);
        Assert.Equal("我喜欢学习中文。", item.Example);
        Assert.Equal("Tôi thích học tiếng Trung.", item.ExampleMeaning);
    }

    [Fact]
    public async Task TeachingPackageEnrollAsync_BlocksDuplicateAndFullCapacityClass()
    {
        await using var db = CreateInMemoryDb();
        var teacher = new ApplicationUser { Id = Guid.NewGuid(), UserName = "teacher1", Email = "t1@test.local" };
        var student1 = new ApplicationUser { Id = Guid.NewGuid(), UserName = "student1", Email = "s1@test.local" };
        var student2 = new ApplicationUser { Id = Guid.NewGuid(), UserName = "student2", Email = "s2@test.local" };
        db.Users.AddRange(teacher, student1, student2);

        var cls = new TeachingClass
        {
            Id = Guid.NewGuid(),
            TeacherId = teacher.Id,
            Name = "HSK 1 A",
            Code = "HSK1A",
            Status = "ACTIVE",
            Capacity = 1
        };
        db.TeachingClasses.Add(cls);

        var pkg = new TeachingPackage
        {
            Id = Guid.NewGuid(),
            TeacherId = teacher.Id,
            LinkedClassId = cls.Id,
            Title = "Gói HSK 1",
            Status = "PUBLISHED"
        };
        db.TeachingPackages.Add(pkg);
        await db.SaveChangesAsync();

        var service = new TeachingPackageService(db);

        // Student 1 enrolls -> succeeds
        var enr1 = await service.EnrollAsync(pkg.Id, student1.Id, new EnrollPackageRequestDto());
        Assert.Equal("PENDING", enr1.Status);

        // Duplicate enroll by Student 1 -> blocked
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.EnrollAsync(pkg.Id, student1.Id, new EnrollPackageRequestDto()));

        // Teacher approves Student 1 -> fills MaxStudents = 1
        var approved = await service.ApproveEnrollmentAsync(enr1.Id, teacher.Id, new ReviewPackageEnrollmentDto());
        Assert.Equal("APPROVED", approved.Status);

        // Student 2 tries to enroll when class is full -> blocked
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.EnrollAsync(pkg.Id, student2.Id, new EnrollPackageRequestDto()));
    }

    [Fact]
    public async Task ConcurrentEnrollmentAndApproval_NeverExceedsClassCapacity_OrCreatesDuplicates()
    {
        var dbName = $"ConcurrentEnroll_{Guid.NewGuid()}";
        var teacherId = Guid.NewGuid();
        var student1Id = Guid.NewGuid();
        var student2Id = Guid.NewGuid();
        var clsId = Guid.NewGuid();
        var pkgId = Guid.NewGuid();

        await using (var seedDb = CreateInMemoryDb(dbName))
        {
            seedDb.Users.AddRange(
                new ApplicationUser { Id = teacherId, UserName = "t_conc", Email = "tc@test.local" },
                new ApplicationUser { Id = student1Id, UserName = "s1_conc", Email = "s1c@test.local" },
                new ApplicationUser { Id = student2Id, UserName = "s2_conc", Email = "s2c@test.local" });
            seedDb.TeachingClasses.Add(new TeachingClass
            {
                Id = clsId,
                TeacherId = teacherId,
                Name = "Concurrent HSK 1",
                Code = "CONC1",
                Status = "ACTIVE",
                Capacity = 1
            });
            seedDb.TeachingPackages.Add(new TeachingPackage
            {
                Id = pkgId,
                TeacherId = teacherId,
                LinkedClassId = clsId,
                Title = "Gói Concurrent",
                Status = "PUBLISHED"
            });
            await seedDb.SaveChangesAsync();
        }

        // Same student fires 3 concurrent enroll requests -> exactly 1 succeeds, 2 blocked
        var sameStudentResults = await Task.WhenAll(Enumerable.Range(0, 3).Select(async _ =>
        {
            await using var db = CreateInMemoryDb(dbName);
            var svc = new TeachingPackageService(db);
            try
            {
                await svc.EnrollAsync(pkgId, student1Id, new EnrollPackageRequestDto());
                return true;
            }
            catch (ArgumentException)
            {
                return false;
            }
        }));
        Assert.Equal(1, sameStudentResults.Count(x => x));

        // Second student enrolls while both are PENDING
        await using (var dbS2 = CreateInMemoryDb(dbName))
        {
            var svc = new TeachingPackageService(dbS2);
            await svc.EnrollAsync(pkgId, student2Id, new EnrollPackageRequestDto());
        }

        List<Guid> enrollmentIds;
        await using (var readDb = CreateInMemoryDb(dbName))
        {
            enrollmentIds = await readDb.TeachingPackageEnrollments
                .Where(e => e.PackageId == pkgId)
                .Select(e => e.Id)
                .ToListAsync();
        }
        Assert.Equal(2, enrollmentIds.Count);

        // Teacher fires concurrent approvals for both students when Capacity = 1 -> only 1 succeeds
        var approveResults = await Task.WhenAll(enrollmentIds.Select(async enrId =>
        {
            await using var db = CreateInMemoryDb(dbName);
            var svc = new TeachingPackageService(db);
            try
            {
                await svc.ApproveEnrollmentAsync(enrId, teacherId, new ReviewPackageEnrollmentDto());
                return true;
            }
            catch (InvalidOperationException)
            {
                return false;
            }
        }));
        Assert.Equal(1, approveResults.Count(x => x));

        // TP-002: Rejecting an already APPROVED enrollment must throw and leave status APPROVED
        var approvedEnrId = enrollmentIds.First();
        await using (var rejectDb = CreateInMemoryDb(dbName))
        {
            var svc = new TeachingPackageService(rejectDb);
            var approvedEnr = await rejectDb.TeachingPackageEnrollments.FirstAsync(e => e.Status == "APPROVED");
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                svc.RejectEnrollmentAsync(approvedEnr.Id, teacherId, new ReviewPackageEnrollmentDto { Note = "Late reject" }));
            var reloaded = await rejectDb.TeachingPackageEnrollments.FirstAsync(e => e.Id == approvedEnr.Id);
            Assert.Equal("APPROVED", reloaded.Status);
        }
    }

    [Fact]
    public async Task ApproveEnrollmentAsync_EnforcesCapacityOnReactivation_RejectsClosedClass_AndBlocksRejectedApproval()
    {
        await using var db = CreateInMemoryDb();
        var teacher = new ApplicationUser { Id = Guid.NewGuid(), UserName = "t_tp", Email = "ttp@test.local" };
        var s1 = new ApplicationUser { Id = Guid.NewGuid(), UserName = "s1_tp", Email = "s1tp@test.local" };
        var s2 = new ApplicationUser { Id = Guid.NewGuid(), UserName = "s2_tp", Email = "s2tp@test.local" };
        db.Users.AddRange(teacher, s1, s2);

        var openCls = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacher.Id, Name = "Open", Code = "OPEN1", Status = "ACTIVE", Capacity = 1 };
        var closedCls = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacher.Id, Name = "Closed", Code = "CLS1", Status = "ARCHIVED", Capacity = 10 };
        db.TeachingClasses.AddRange(openCls, closedCls);

        // s1 occupies the only seat; s2 has an INACTIVE membership
        db.TeachingClassMembers.AddRange(
            new TeachingClassMember { Id = Guid.NewGuid(), ClassId = openCls.Id, StudentId = s1.Id, Status = "ACTIVE" },
            new TeachingClassMember { Id = Guid.NewGuid(), ClassId = openCls.Id, StudentId = s2.Id, Status = "INACTIVE" });

        var pkg = new TeachingPackage { Id = Guid.NewGuid(), TeacherId = teacher.Id, LinkedClassId = openCls.Id, Title = "TP Pkg", Status = "PUBLISHED" };
        db.TeachingPackages.Add(pkg);

        var enrRejected = new TeachingPackageEnrollment { Id = Guid.NewGuid(), PackageId = pkg.Id, StudentId = s2.Id, TargetClassId = openCls.Id, Status = "REJECTED" };
        var enrPending = new TeachingPackageEnrollment { Id = Guid.NewGuid(), PackageId = pkg.Id, StudentId = s2.Id, TargetClassId = openCls.Id, Status = "PENDING" };
        db.TeachingPackageEnrollments.AddRange(enrRejected, enrPending);
        await db.SaveChangesAsync();

        var service = new TeachingPackageService(db);

        // TP-004: Approving a REJECTED enrollment must throw
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ApproveEnrollmentAsync(enrRejected.Id, teacher.Id, new ReviewPackageEnrollmentDto()));

        // TP-002: Reactivating INACTIVE membership when capacity is full must throw
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ApproveEnrollmentAsync(enrPending.Id, teacher.Id, new ReviewPackageEnrollmentDto()));

        // TP-003: Approving into an ARCHIVED TargetClassId must throw
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.ApproveEnrollmentAsync(enrPending.Id, teacher.Id, new ReviewPackageEnrollmentDto { TargetClassId = closedCls.Id }));
    }

    [Fact]
    public async Task ApplyToClassAsync_PreservesQuestionIdsOrder_AndValidatesHskLevelAndNoteLengths()
    {
        await using var db = CreateInMemoryDb();
        var teacher = new ApplicationUser { Id = Guid.NewGuid(), UserName = "t_ord", Email = "tord@test.local" };
        var student = new ApplicationUser { Id = Guid.NewGuid(), UserName = "s_ord", Email = "sord@test.local" };
        db.Users.AddRange(teacher, student);

        var cls = new TeachingClass { Id = Guid.NewGuid(), TeacherId = teacher.Id, Name = "Order Class", Code = "ORD1", Status = "ACTIVE", Capacity = 10 };
        db.TeachingClasses.Add(cls);

        var q1 = new ExerciseEntity { Id = Guid.NewGuid(), Type = "multiple-choice", PromptHanzi = "Q1", OptionsJson = "[\"A\",\"B\"]", CorrectOptionIndex = 0, Status = "PUBLISHED", ReviewStatus = "APPROVED" };
        var q2 = new ExerciseEntity { Id = Guid.NewGuid(), Type = "multiple-choice", PromptHanzi = "Q2", OptionsJson = "[\"C\",\"D\"]", CorrectOptionIndex = 1, Status = "PUBLISHED", ReviewStatus = "APPROVED" };
        var q3 = new ExerciseEntity { Id = Guid.NewGuid(), Type = "multiple-choice", PromptHanzi = "Q3", OptionsJson = "[\"E\",\"F\"]", CorrectOptionIndex = 0, Status = "PUBLISHED", ReviewStatus = "APPROVED" };
        db.Exercises.AddRange(q1, q2, q3);
        await db.SaveChangesAsync();

        // Deliberately specify QuestionIds in reverse/non-GUID order: q3, q1, q2
        var desiredOrder = new List<Guid> { q3.Id, q1.Id, q2.Id };
        var service = new TeachingPackageService(db);

        // TP-002: HskLevelId > 50 chars must throw
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.CreatePackageAsync(teacher.Id, new CreateTeachingPackageDto(
                Title: "Valid Title",
                Description: "Valid Desc",
                HskLevelId: new string('h', 51),
                CourseId: null,
                FeeVnd: 100000,
                TotalSessions: 5,
                ScheduleSummary: "Mon 19:00",
                LinkedClassId: cls.Id,
                AssignmentTemplates: [])));

        var created = await service.CreatePackageAsync(teacher.Id, new CreateTeachingPackageDto(
            Title: "Order Package",
            Description: "Checks question order",
            HskLevelId: "level-hsk-1",
            CourseId: null,
            FeeVnd: 100000,
            TotalSessions: 5,
            ScheduleSummary: "Mon 19:00",
            LinkedClassId: cls.Id,
            AssignmentTemplates: [new TeachingPackageAssignmentTemplateDto("T1", "Desc", 30, 60, desiredOrder)]));

        // TP-002: UpdatePackageAsync HskLevelId > 50 chars must throw
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.UpdatePackageAsync(created.Id, teacher.Id, new UpdateTeachingPackageDto(
                Title: "Order Package",
                Description: "Checks question order",
                HskLevelId: new string('x', 51),
                CourseId: null,
                FeeVnd: 100000,
                TotalSessions: 5,
                ScheduleSummary: "Mon 19:00",
                LinkedClassId: cls.Id,
                AssignmentTemplates: [new TeachingPackageAssignmentTemplateDto("T1", "Desc", 30, 60, desiredOrder)])));

        await service.SubmitForApprovalAsync(created.Id, teacher.Id);
        var pkgEntity = await db.TeachingPackages.FirstAsync(p => p.Id == created.Id);
        pkgEntity.Status = "APPROVED";
        await db.SaveChangesAsync();
        await service.PublishPackageAsync(created.Id, teacher.Id);
        await service.ApplyToClassAsync(created.Id, cls.Id, teacher.Id, new ApplyTeachingPackageDto(IncludeAssignments: true));

        var assignment = await db.TeachingAssignments.Include(a => a.Questions).FirstAsync(a => a.Title == "T1");
        var actualOrder = assignment.Questions.OrderBy(q => q.OrderIndex).Select(q => q.QuestionBankItemId!.Value).ToList();
        Assert.Equal(desiredOrder, actualOrder);

        // TP-002: Note > 500 chars must throw on Enroll, Approve, and Reject
        var longNote = new string('n', 501);
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.EnrollAsync(created.Id, student.Id, new EnrollPackageRequestDto { Note = longNote }));

        var enrollment = await service.EnrollAsync(created.Id, student.Id, new EnrollPackageRequestDto { Note = "Valid note" });
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.ApproveEnrollmentAsync(enrollment.Id, teacher.Id, new ReviewPackageEnrollmentDto { Note = longNote }));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.RejectEnrollmentAsync(enrollment.Id, teacher.Id, new ReviewPackageEnrollmentDto { Note = longNote }));
    }

    [Fact]
    public async Task CheckInTodayAsync_SucceedsAfterSameDayLessonOrPracticeActivity()
    {
        await using var db = CreateInMemoryDb();
        var userId = Guid.NewGuid();
        var service = new LearningService(db);

        // Simulate same-day lesson/practice activity setting LastActivityDate = today without CHECK_IN
        var stateBefore = await service.GetStudentLearningStateAsync(userId);
        var profile = await db.StudentLearningProfiles.FirstAsync(p => p.UserId == userId);
        profile.LastActivityDate = DateTime.UtcNow.AddHours(7).ToString("yyyy-MM-dd");
        await db.SaveChangesAsync();

        var firstCheckIn = await service.CheckInTodayAsync(userId);
        Assert.False(firstCheckIn.AlreadyCheckedIn);
        Assert.Equal(10, firstCheckIn.XpAwarded);

        var retryCheckIn = await service.CheckInTodayAsync(userId);
        Assert.True(retryCheckIn.AlreadyCheckedIn);
        Assert.Equal(0, retryCheckIn.XpAwarded);
        Assert.Contains(stateBefore.XpTotal >= 0 ? $"CHECK_IN_{firstCheckIn.CheckedInDate}" : "", retryCheckIn.State.RewardedEventIds);
    }
}
