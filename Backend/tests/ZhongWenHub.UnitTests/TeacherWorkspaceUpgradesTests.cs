using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class TeacherWorkspaceUpgradesTests
{
    private sealed class StubCurrentUserService : ICurrentUserService
    {
        public Guid? UserId { get; set; }
        public string? Username => "teacher";
        public string? Email => "teacher@test.local";
        public bool IsAuthenticated => UserId.HasValue;
        public IReadOnlyList<string> Roles { get; set; } = new[] { RoleConstants.Teacher };
    }

    private sealed class StubNotificationService : INotificationService
    {
        public List<(Guid UserId, string Title, string Message)> Sent { get; } = new();

        public Task<UserNotificationDto> CreateNotificationAsync(Guid userId, string title, string message, string type = "INFO", string? linkUrl = null, CancellationToken cancellationToken = default)
        {
            Sent.Add((userId, title, message));
            return Task.FromResult(new UserNotificationDto(Guid.NewGuid(), title, message, type, linkUrl, false, null, DateTime.UtcNow));
        }

        public Task CreateNotificationsForRoleAsync(string roleName, string title, string message, string type = "INFO", string? linkUrl = null, CancellationToken cancellationToken = default)
            => Task.CompletedTask;

        public Task<NotificationFeedDto> GetMyNotificationsAsync(Guid userId, bool unreadOnly = false, int limit = 30, CancellationToken cancellationToken = default)
            => Task.FromResult(new NotificationFeedDto(Array.Empty<UserNotificationDto>(), 0));

        public Task<bool> MarkAsReadAsync(Guid userId, Guid notificationId, CancellationToken cancellationToken = default)
            => Task.FromResult(true);

        public Task<int> MarkAllAsReadAsync(Guid userId, CancellationToken cancellationToken = default)
            => Task.FromResult(0);
    }

    private sealed class StubAIProvider : IAIProvider
    {
        public Func<AIProviderRequest, AIProviderResponse> Handler { get; set; } = _ => new AIProviderResponse
        {
            RawText = "{}",
            Provider = "TestDouble",
            Model = "test-model",
            PromptTokens = 10,
            CompletionTokens = 20,
            TotalTokens = 30
        };

        public int CallCount { get; private set; }
        public AIProviderRequest? LastRequest { get; private set; }

        public Task<AIProviderResponse> GenerateContentAsync(AIProviderRequest request, CancellationToken cancellationToken = default)
        {
            CallCount++;
            LastRequest = request;
            return Task.FromResult(Handler(request));
        }
    }

    private sealed class StubAIUsageLogger : IAIUsageLogger
    {
        public List<(Guid UserId, string Feature, bool Success, string? ErrorCode)> Logs { get; } = new();

        public Task EnsureWithinDailyBudgetAsync(Guid userId, CancellationToken cancellationToken = default) => Task.CompletedTask;

        public Task LogAsync(Guid userId, string feature, AIProviderResponse? response, bool success, string? errorCode = null, CancellationToken cancellationToken = default)
        {
            Logs.Add((userId, feature, success, errorCode));
            return Task.CompletedTask;
        }
    }

    private static ApplicationDbContext CreateDbContext()
    {
        var opts = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"TeacherUpgrades_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(opts);
    }

    [Fact]
    public async Task Calendar_CreateAndDetectOverlap_AndPreserveAttendanceOnReschedule()
    {
        using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        var clsId = Guid.NewGuid();

        db.Users.Add(new ApplicationUser { Id = teacherId, UserName = "t1", DisplayName = "Teacher 1" });
        db.Users.Add(new ApplicationUser { Id = studentId, UserName = "s1", DisplayName = "Student 1" });
        db.TeachingClasses.Add(new TeachingClass { Id = clsId, TeacherId = teacherId, Name = "HSK 1A", Code = "HSK1A", HskLevelId = "level-hsk-1" });
        db.TeachingClassMembers.Add(new TeachingClassMember { ClassId = clsId, StudentId = studentId, Status = "ACTIVE" });
        await db.SaveChangesAsync();

        var userSvc = new StubCurrentUserService { UserId = teacherId };
        var notifSvc = new StubNotificationService();
        var calSvc = new TeacherCalendarService(db, userSvc, notifSvc);

        var sessionDate = new DateTime(2026, 12, 1);
        var created = await calSvc.CreateSessionAsync(new CreateCalendarSessionDto
        {
            ClassId = clsId,
            SessionDate = sessionDate,
            StartTime = "19:00",
            EndTime = "20:30",
            Topic = "Bài 1"
        });

        Assert.Single(created);
        Assert.Single(notifSvc.Sent);

        // Overlapping session on same date must fail
        await Assert.ThrowsAsync<InvalidOperationException>(() => calSvc.CreateSessionAsync(new CreateCalendarSessionDto
        {
            ClassId = clsId,
            SessionDate = sessionDate,
            StartTime = "20:00",
            EndTime = "21:30"
        }));

        // Link an attendance record to the session
        db.TeachingClassAttendances.Add(new TeachingClassAttendance
        {
            Id = Guid.NewGuid(),
            ClassId = clsId,
            ScheduleId = created[0].Id,
            StudentId = studentId,
            AttendanceDate = sessionDate,
            Status = "PRESENT",
            RecordedByTeacherId = teacherId
        });
        await db.SaveChangesAsync();

        // Reschedule session -> attendance must remain intact
        var updated = await calSvc.UpdateSessionAsync(created[0].Id, new UpdateCalendarSessionDto
        {
            SessionDate = sessionDate.AddDays(1),
            StartTime = "18:00",
            EndTime = "19:30",
            Topic = "Bài 1 (Dời lịch)"
        });

        Assert.Equal("2026-12-02", updated.SessionDate);
        Assert.Equal(1, await db.TeachingClassAttendances.CountAsync(a => a.ScheduleId == created[0].Id));
    }

    [Fact]
    public async Task LessonService_GenerateWithAI_ValidatesJsonAndEnforcesOwnership()
    {
        using var db = CreateDbContext();
        var teacherA = Guid.NewGuid();
        var teacherB = Guid.NewGuid();
        var userSvc = new StubCurrentUserService { UserId = teacherA };
        var aiProvider = new StubAIProvider
        {
            Handler = _ => new AIProviderResponse
            {
                RawText = """
                {
                  "title": "Bài giảng: Mua sắm",
                  "sections": {
                    "objectives": "Biết hỏi giá bằng tiếng Trung",
                    "keyKnowledge": "多少钱",
                    "vocabularies": [{"hanzi": "买", "pinyin": "mǎi", "meaning": "mua"}],
                    "grammarPoints": [],
                    "examples": [],
                    "teachingFlow": [],
                    "practiceActivities": [],
                    "reviewQuestions": [],
                    "summary": "Ôn tập từ vựng",
                    "notesAndReferences": "",
                    "customSections": []
                  }
                }
                """,
                Provider = "TestDouble",
                Model = "gpt-test"
            }
        };
        var usageLogger = new StubAIUsageLogger();
        var lessonSvc = new TeacherLessonService(db, userSvc, aiProvider, usageLogger);

        var aiDraft = await lessonSvc.GenerateLessonWithAIAsync(new GenerateAILessonRequestDto
        {
            Topic = "Mua sắm",
            HskLevelId = "level-hsk-1",
            DurationMinutes = 45
        });

        Assert.Equal("Bài giảng: Mua sắm", aiDraft.Title);
        Assert.Single(aiDraft.Sections.Vocabularies);
        Assert.Single(usageLogger.Logs);
        Assert.True(usageLogger.Logs[0].Success);

        // Save lesson as Teacher A
        var saved = await lessonSvc.CreateLessonAsync(new SaveTeacherLessonDto
        {
            Title = aiDraft.Title,
            HskLevelId = "level-hsk-1",
            Topic = "Mua sắm",
            DurationMinutes = 45,
            Status = "READY",
            SourceType = "AI",
            Sections = aiDraft.Sections
        });

        // Teacher B cannot access Teacher A's lesson
        userSvc.UserId = teacherB;
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => lessonSvc.GetLessonByIdAsync(saved.Id));

        // Invalid AI JSON does not save anything and logs failure
        aiProvider.Handler = _ => new AIProviderResponse { RawText = "NOT_JSON", Provider = "TestDouble", Model = "gpt-test" };
        await Assert.ThrowsAsync<ArgumentException>(() => lessonSvc.GenerateLessonWithAIAsync(new GenerateAILessonRequestDto
        {
            Topic = "Lỗi JSON",
            HskLevelId = "level-hsk-1"
        }));
        Assert.False(usageLogger.Logs.Last().Success);
    }

    [Fact]
    public async Task AssignmentPublish_FreezesLessonSnapshot_AndDraftGradingDoesNotNotify()
    {
        using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        var clsId = Guid.NewGuid();
        var lessonId = Guid.NewGuid();

        db.Users.Add(new ApplicationUser { Id = teacherId, UserName = "t1", DisplayName = "Teacher 1" });
        db.Users.Add(new ApplicationUser { Id = studentId, UserName = "s1", DisplayName = "Student 1" });
        db.TeachingClasses.Add(new TeachingClass { Id = clsId, TeacherId = teacherId, Name = "HSK 2", Code = "HSK2", HskLevelId = "level-hsk-2" });
        db.TeachingClassMembers.Add(new TeachingClassMember { ClassId = clsId, StudentId = studentId, Status = "ACTIVE" });
        db.TeacherLessonPlans.Add(new TeacherLessonPlan
        {
            Id = lessonId,
            TeacherId = teacherId,
            Title = "Lesson v1",
            Topic = "Time",
            HskLevelId = "level-hsk-2",
            Status = "READY",
            SectionsJson = "{\"objectives\":\"Old\"}",
            CurrentVersion = 1
        });
        await db.SaveChangesAsync();

        var userSvc = new StubCurrentUserService { UserId = teacherId };
        var notifSvc = new StubNotificationService();
        var assignSvc = new TeacherAssignmentService(db, userSvc, NullLogger<TeacherAssignmentService>.Instance, notifSvc);

        var created = await assignSvc.CreateAssignmentAsync(new CreateAssignmentDto
        {
            Title = "Homework 1",
            HskLevelId = "level-hsk-2",
            TeacherLessonPlanId = lessonId,
            ClassIds = new List<Guid> { clsId },
            Questions = new List<CreateAssignmentQuestionDto>
            {
                new() { Prompt = "Q1", QuestionType = "SINGLE_CHOICE", Options = new List<string>{"A","B"}, CorrectAnswer = "A", Points = 10 }
            }
        });

        var published = await assignSvc.PublishAssignmentAsync(created.Id);
        Assert.Equal("PUBLISHED", published.Status);
        Assert.NotNull(published.TeacherLessonSnapshotId);
        Assert.NotNull(published.SnapshotFrozenAt);

        // Editing original lesson does NOT change frozen snapshot
        var lesson = await db.TeacherLessonPlans.FirstAsync(l => l.Id == lessonId);
        lesson.Title = "Lesson v2";
        await db.SaveChangesAsync();

        var snapshot = await db.TeacherLessonSnapshots.FirstAsync(s => s.Id == published.TeacherLessonSnapshotId);
        Assert.Equal("Lesson v1", snapshot.Title);

        // Student submits -> Teacher saves DRAFT grade -> no notification sent yet
        var sub = new StudentAssignmentSubmission
        {
            Id = Guid.NewGuid(),
            AssignmentId = created.Id,
            StudentId = studentId,
            ClassId = clsId,
            Status = "SUBMITTED",
            SubmittedAt = DateTime.UtcNow,
            MaxScore = 10,
            StudentAnswersJson = "[]"
        };
        db.StudentAssignmentSubmissions.Add(sub);
        await db.SaveChangesAsync();

        notifSvc.Sent.Clear();
        var draftGraded = await assignSvc.GradeSubmissionAsync(sub.Id, new GradeSubmissionDto
        {
            CustomScore = 8,
            FeedbackNote = "Tốt",
            PublishImmediately = false
        });
        Assert.Equal("GRADING", draftGraded.Status);
        Assert.False(draftGraded.IsResultPublished);
        Assert.Empty(notifSvc.Sent);

        // Publish grade -> student notified
        var pubGraded = await assignSvc.PublishSubmissionGradeAsync(sub.Id);
        Assert.Equal("GRADED", pubGraded.Status);
        Assert.True(pubGraded.IsResultPublished);
        Assert.Single(notifSvc.Sent);
    }

    [Fact]
    public async Task AnalyticsService_InsufficientDataSkipsAI_AndStripsPII()
    {
        using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        var clsId = Guid.NewGuid();

        db.Users.Add(new ApplicationUser { Id = teacherId, UserName = "t1", DisplayName = "Teacher" });
        db.Users.Add(new ApplicationUser { Id = studentId, UserName = "s1", DisplayName = "Nguyen Van Secret", Email = "secret@example.com" });
        db.TeachingClasses.Add(new TeachingClass { Id = clsId, TeacherId = teacherId, Name = "HSK 1", Code = "H1", HskLevelId = "level-hsk-1" });
        db.TeachingClassMembers.Add(new TeachingClassMember { ClassId = clsId, StudentId = studentId, Status = "ACTIVE" });
        await db.SaveChangesAsync();

        var userSvc = new StubCurrentUserService { UserId = teacherId };
        var aiProvider = new StubAIProvider();
        var usageLogger = new StubAIUsageLogger();
        var analyticsSvc = new TeacherAnalyticsService(db, userSvc, aiProvider, usageLogger);

        // 0 submissions -> Insufficient Data, 0 AI calls
        var emptyRes = await analyticsSvc.GetStudentAnalyticsAsync(studentId, includeAi: true);
        Assert.True(emptyRes.InsufficientData);
        Assert.Equal("INSUFFICIENT_DATA", emptyRes.InterpretationStatus);
        Assert.Equal(0, aiProvider.CallCount);

        // Add 2 graded submissions -> AI called without PII
        var aId = Guid.NewGuid();
        db.TeachingAssignments.Add(new TeachingAssignment { Id = aId, TeacherId = teacherId, Title = "Test", HskLevelId = "level-hsk-1", Status = "PUBLISHED" });
        db.StudentAssignmentSubmissions.AddRange(
            new StudentAssignmentSubmission { Id = Guid.NewGuid(), AssignmentId = aId, StudentId = studentId, ClassId = clsId, Status = "GRADED", IsResultPublished = true, Score = 70, MaxScore = 100, IsPassed = true, SubmittedAt = DateTime.UtcNow.AddDays(-2) },
            new StudentAssignmentSubmission { Id = Guid.NewGuid(), AssignmentId = aId, StudentId = studentId, ClassId = clsId, Status = "GRADED", IsResultPublished = true, Score = 80, MaxScore = 100, IsPassed = true, SubmittedAt = DateTime.UtcNow.AddDays(-1) }
        );
        await db.SaveChangesAsync();

        aiProvider.Handler = _ => new AIProviderResponse
        {
            RawText = """{"summary":"Tiến bộ rõ rệt","masteredAreas":["Từ vựng"],"weakAreas":[],"recommendations":["Ôn thêm"],"recommendedLessonTopic":"HSK 1","recommendedAssignmentTopic":"Bài tập"}""",
            Provider = "TestDouble",
            Model = "gpt-test"
        };

        var res = await analyticsSvc.GetStudentAnalyticsAsync(studentId, includeAi: true);
        Assert.False(res.InsufficientData);
        Assert.Equal("READY", res.InterpretationStatus);
        Assert.Equal(75.0, res.AverageScorePercent);
        Assert.NotNull(aiProvider.LastRequest);
        Assert.DoesNotContain("Nguyen Van Secret", aiProvider.LastRequest!.UserPrompt);
        Assert.DoesNotContain("secret@example.com", aiProvider.LastRequest!.UserPrompt);
    }

    [Fact]
    public async Task Calendar_R002_R003_CAL004_TemplateOverlapAndOverrideAndRestoreCheck()
    {
        using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        var clsA = Guid.NewGuid();
        var clsB = Guid.NewGuid();
        var tplId = Guid.NewGuid();

        db.Users.Add(new ApplicationUser { Id = teacherId, UserName = "t1", DisplayName = "Teacher" });
        db.TeachingClasses.AddRange(
            new TeachingClass { Id = clsA, TeacherId = teacherId, Name = "Class A", Code = "CA", HskLevelId = "level-hsk-1", StartDate = new DateTime(2026, 11, 1) },
            new TeachingClass { Id = clsB, TeacherId = teacherId, Name = "Class B", Code = "CB", HskLevelId = "level-hsk-1", StartDate = new DateTime(2026, 11, 1) }
        );
        // Weekly Monday template on Class A (19:00-20:30)
        db.TeachingClassSchedules.Add(new TeachingClassSchedule
        {
            Id = tplId,
            ClassId = clsA,
            DayOfWeek = "MONDAY",
            StartTime = "19:00",
            EndTime = "20:30",
            SessionDate = null
        });
        await db.SaveChangesAsync();

        var calSvc = new TeacherCalendarService(db, new StubCurrentUserService { UserId = teacherId }, new StubNotificationService());
        var monday = new DateTime(2026, 12, 7); // Monday

        // R002: Creating dated session on Class B overlapping Class A's Monday template must throw 409
        await Assert.ThrowsAsync<InvalidOperationException>(() => calSvc.CreateSessionAsync(new CreateCalendarSessionDto
        {
            ClassId = clsB,
            SessionDate = monday,
            StartTime = "19:30",
            EndTime = "21:00"
        }));

        // R003: Override Class A's Monday template occurrence to Tuesday 20:00-21:30
        await calSvc.CreateSessionAsync(new CreateCalendarSessionDto
        {
            ClassId = clsA,
            SessionDate = monday.AddDays(1),
            StartTime = "20:00",
            EndTime = "21:30",
            SourceTemplateId = tplId,
            OriginalSessionDate = monday
        });

        var calItems = await calSvc.GetTeacherCalendarAsync(monday, monday.AddDays(1));
        Assert.DoesNotContain(calItems, i => i.ClassId == clsA && i.SessionDate == "2026-12-07" && i.Status != "CANCELLED");
        Assert.Contains(calItems, i => i.ClassId == clsA && i.SessionDate == "2026-12-08" && i.StartTime == "20:00");

        // CAL-004: Cancel session on Tuesday, create another in slot, restoring cancelled must fail overlap check
        var tuesSession = calItems.First(i => i.ClassId == clsA && i.SessionDate == "2026-12-08");
        await calSvc.UpdateSessionStatusAsync(tuesSession.Id, new UpdateCalendarSessionStatusDto { Status = "CANCELLED" });
        await calSvc.CreateSessionAsync(new CreateCalendarSessionDto
        {
            ClassId = clsB,
            SessionDate = monday.AddDays(1),
            StartTime = "20:00",
            EndTime = "21:30"
        });
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            calSvc.UpdateSessionStatusAsync(tuesSession.Id, new UpdateCalendarSessionStatusDto { Status = "SCHEDULED" }));
    }

    [Fact]
    public async Task Analytics_TA002_ClassCompletionUsesDistinctStudentAssignmentPairs()
    {
        using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        var s1 = Guid.NewGuid();
        var s2 = Guid.NewGuid();
        var clsId = Guid.NewGuid();
        var aId = Guid.NewGuid();

        db.Users.AddRange(
            new ApplicationUser { Id = teacherId, UserName = "t1", DisplayName = "Teacher" },
            new ApplicationUser { Id = s1, UserName = "s1", DisplayName = "Student 1" },
            new ApplicationUser { Id = s2, UserName = "s2", DisplayName = "Student 2" }
        );
        db.TeachingClasses.Add(new TeachingClass { Id = clsId, TeacherId = teacherId, Name = "HSK 1", Code = "H1", HskLevelId = "level-hsk-1" });
        db.TeachingClassMembers.AddRange(
            new TeachingClassMember { ClassId = clsId, StudentId = s1, Status = "ACTIVE" },
            new TeachingClassMember { ClassId = clsId, StudentId = s2, Status = "ACTIVE" }
        );
        db.TeachingAssignments.Add(new TeachingAssignment { Id = aId, TeacherId = teacherId, Title = "A1", HskLevelId = "level-hsk-1", Status = "PUBLISHED", MaxAttempts = 2 });
        db.AssignmentTargets.Add(new AssignmentTarget { AssignmentId = aId, ClassId = clsId, AssignedAt = DateTime.UtcNow.AddDays(-2) });
        // Student 1 submits 2 attempts, Student 2 submits 0 -> CompletionRate must be 50%, not 100%
        db.StudentAssignmentSubmissions.AddRange(
            new StudentAssignmentSubmission { Id = Guid.NewGuid(), AssignmentId = aId, StudentId = s1, ClassId = clsId, AttemptNumber = 1, Status = "GRADED", Score = 70, MaxScore = 100, SubmittedAt = DateTime.UtcNow.AddDays(-1) },
            new StudentAssignmentSubmission { Id = Guid.NewGuid(), AssignmentId = aId, StudentId = s1, ClassId = clsId, AttemptNumber = 2, Status = "GRADED", Score = 90, MaxScore = 100, SubmittedAt = DateTime.UtcNow.AddHours(-12) }
        );
        await db.SaveChangesAsync();

        var analyticsSvc = new TeacherAnalyticsService(db, new StubCurrentUserService { UserId = teacherId }, new StubAIProvider(), new StubAIUsageLogger());
        var res = await analyticsSvc.GetClassAnalyticsAsync(clsId, includeAi: false);
        Assert.Equal(50.0, res.CompletionRate);
    }

    [Fact]
    public async Task Grading_ZH1_ZH3_ZH4_WithholdsDraftFromStudent_PreservesQuestionGrades_AndGuardsPublish()
    {
        using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        var clsId = Guid.NewGuid();
        var qId = Guid.NewGuid();
        var aId = Guid.NewGuid();

        db.Users.AddRange(
            new ApplicationUser { Id = teacherId, UserName = "t1", DisplayName = "Teacher" },
            new ApplicationUser { Id = studentId, UserName = "s1", DisplayName = "Student" }
        );
        db.TeachingClasses.Add(new TeachingClass { Id = clsId, TeacherId = teacherId, Name = "HSK 2", Code = "H2", HskLevelId = "level-hsk-2" });
        db.TeachingClassMembers.Add(new TeachingClassMember { ClassId = clsId, StudentId = studentId, Status = "ACTIVE" });
        var assignment = new TeachingAssignment { Id = aId, TeacherId = teacherId, Title = "Essay HW", HskLevelId = "level-hsk-2", Status = "PUBLISHED", PassingPoints = 5 };
        assignment.Questions.Add(new AssignmentQuestion { Id = qId, AssignmentId = aId, Prompt = "Write sentence", QuestionType = "ESSAY", CorrectAnswer = "你好", Points = 10 });
        assignment.Targets.Add(new AssignmentTarget { AssignmentId = aId, ClassId = clsId });
        db.TeachingAssignments.Add(assignment);

        var sub = new StudentAssignmentSubmission
        {
            Id = Guid.NewGuid(),
            AssignmentId = aId,
            StudentId = studentId,
            ClassId = clsId,
            Status = "GRADING",
            SubmittedAt = DateTime.UtcNow.AddMinutes(-5),
            Score = 0,
            MaxScore = 100,
            StudentAnswersJson = System.Text.Json.JsonSerializer.Serialize(new[] { new StudentAnswerItemDto { QuestionId = qId, TextAnswer = "你好吗" } })
        };
        db.StudentAssignmentSubmissions.Add(sub);
        await db.SaveChangesAsync();

        var teacherSvc = new TeacherAssignmentService(db, new StubCurrentUserService { UserId = teacherId }, NullLogger<TeacherAssignmentService>.Instance, new StubNotificationService());
        var studentSvc = new StudentHomeworkService(db, new StubCurrentUserService { UserId = studentId, Roles = new[] { RoleConstants.Student } }, NullLogger<StudentHomeworkService>.Instance);

        // ZH-4: Ungraded submission (GradedAt == null) cannot be published directly
        await Assert.ThrowsAsync<InvalidOperationException>(() => teacherSvc.PublishSubmissionGradeAsync(sub.Id));

        // Teacher saves draft with per-question grade (7.5 / 10 -> normalized 75 / 100)
        await teacherSvc.GradeSubmissionAsync(sub.Id, new GradeSubmissionDto
        {
            FeedbackNote = "Draft feedback",
            PublishImmediately = false,
            QuestionGrades = new List<QuestionGradeInputDto> { new() { QuestionId = qId, PointsEarned = 7.5 } }
        });

        // ZH-3: Reloading submission detail preserves saved per-question PointsEarned
        var detail = await teacherSvc.GetSubmissionDetailAsync(sub.Id);
        Assert.Equal(7.5, detail.Answers[0].PointsEarned);

        // ZH-1: Student result must NOT expose draft score or draft feedback
        var studentDraftView = await studentSvc.GetHomeworkResultAsync(sub.Id);
        Assert.Equal(0, studentDraftView.Score);
        Assert.Null(studentDraftView.FeedbackNote);

        // Publish -> Student now sees normalized score (75), feedback, and per-question PointsEarned (7.5)
        await teacherSvc.PublishSubmissionGradeAsync(sub.Id);
        var studentPubView = await studentSvc.GetHomeworkResultAsync(sub.Id);
        Assert.Equal(75.0, studentPubView.Score);
        Assert.Equal("Draft feedback", studentPubView.FeedbackNote);
        Assert.NotNull(studentPubView.ReviewQuestions);
        Assert.Equal(7.5, studentPubView.ReviewQuestions![0].PointsEarned);

        var firstPublishedAt = db.StudentAssignmentSubmissions.Single(x => x.Id == sub.Id).PublishedAt;
        var repeatedPublish = await teacherSvc.PublishSubmissionGradeAsync(sub.Id);
        Assert.True(repeatedPublish.IsResultPublished);
        Assert.Equal(firstPublishedAt, db.StudentAssignmentSubmissions.Single(x => x.Id == sub.Id).PublishedAt);

        // Regrading hides the previously published result until the revised grade is republished.
        await teacherSvc.GradeSubmissionAsync(sub.Id, new GradeSubmissionDto
        {
            CustomScore = 82,
            FeedbackNote = "Revised feedback",
            PublishImmediately = false
        });
        var withheldRevision = await studentSvc.GetHomeworkResultAsync(sub.Id);
        Assert.Equal(0, withheldRevision.Score);
        Assert.Null(withheldRevision.FeedbackNote);

        await teacherSvc.PublishSubmissionGradeAsync(sub.Id);
        var republishedResult = await studentSvc.GetHomeworkResultAsync(sub.Id);
        Assert.Equal(82, republishedResult.Score);
        Assert.Equal("Revised feedback", republishedResult.FeedbackNote);
        Assert.True(db.StudentAssignmentSubmissions.Single(x => x.Id == sub.Id).PublishedAt > firstPublishedAt);
    }

    [Theory]
    [InlineData(-5, 0)]
    [InlineData(125, 100)]
    public async Task GradeSubmission_CustomScoreIsClampedToSubmissionBounds(double requestedScore, double expectedScore)
    {
        using var db = CreateDbContext();
        var teacherId = Guid.NewGuid();
        var studentId = Guid.NewGuid();
        var classId = Guid.NewGuid();
        var assignmentId = Guid.NewGuid();
        var submissionId = Guid.NewGuid();
        var cls = new TeachingClass { Id = classId, TeacherId = teacherId, Name = "Score bounds", Code = "SCORE" };
        var assignment = new TeachingAssignment
        {
            Id = assignmentId, TeacherId = teacherId, Title = "Score bounds", HskLevelId = "level-hsk-1",
            Status = "PUBLISHED", PassingPoints = 60
        };
        var submission = new StudentAssignmentSubmission
        {
            Id = submissionId, AssignmentId = assignmentId, Assignment = assignment,
            StudentId = studentId, ClassId = classId, TeachingClass = cls,
            Status = "SUBMITTED", MaxScore = 100, StudentAnswersJson = "[]"
        };
        db.Users.AddRange(
            new ApplicationUser { Id = teacherId, UserName = "score-teacher", DisplayName = "Teacher" },
            new ApplicationUser { Id = studentId, UserName = "score-student", DisplayName = "Student" });
        db.TeachingClasses.Add(cls);
        db.TeachingAssignments.Add(assignment);
        db.StudentAssignmentSubmissions.Add(submission);
        await db.SaveChangesAsync();

        var service = new TeacherAssignmentService(
            db, new StubCurrentUserService { UserId = teacherId },
            NullLogger<TeacherAssignmentService>.Instance, new StubNotificationService());
        await service.GradeSubmissionAsync(submissionId, new GradeSubmissionDto
        {
            CustomScore = requestedScore,
            PublishImmediately = false
        });

        var saved = await db.StudentAssignmentSubmissions.SingleAsync(s => s.Id == submissionId);
        Assert.Equal(expectedScore, saved.Score);
        Assert.Equal(expectedScore >= assignment.PassingPoints, saved.IsPassed);
        Assert.False(saved.IsResultPublished);
        Assert.Equal("GRADING", saved.Status);
    }
}
