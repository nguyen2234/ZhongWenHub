using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class StudentHomeworkServiceTests
{
    private class FakeCurrentUserService : ICurrentUserService
    {
        public Guid? UserId { get; set; } = null;
        public string? Username { get; set; } = "test-student";
        public string? Email { get; set; } = "student@zhongwenhub.edu.vn";
        public bool IsAuthenticated { get; set; } = true;
        public IReadOnlyList<string> Roles { get; set; } = new List<string> { RoleConstants.Student };
    }

    private static ApplicationDbContext CreateInMemoryDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task StartHomeworkAttemptAsync_StripsAnswerKeys_GuaranteesAntiCheat()
    {
        using var dbContext = CreateInMemoryDbContext();
        var studentId = Guid.NewGuid();
        var teacherId = Guid.NewGuid();

        var cls = new TeachingClass { Id = Guid.NewGuid(), Name = "Lớp HSK 1", Code = "HSK1", TeacherId = teacherId };
        dbContext.TeachingClasses.Add(cls);

        var member = new TeachingClassMember { Id = Guid.NewGuid(), ClassId = cls.Id, StudentId = studentId, Status = "ACTIVE" };
        dbContext.TeachingClassMembers.Add(member);

        var assignment = new TeachingAssignment
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherId,
            Title = "Kiểm tra 15 phút",
            HskLevelId = "level-hsk-1",
            Status = "PUBLISHED",
            MaxAttempts = 3,
            Questions = new List<AssignmentQuestion>
            {
                new()
                {
                    Id = Guid.NewGuid(),
                    Prompt = "Nghĩa của '谢谢' là gì?",
                    QuestionType = "SINGLE_CHOICE",
                    OptionsJson = "[\"Cảm ơn\",\"Tạm biệt\",\"Xin lỗi\"]",
                    CorrectAnswer = "Cảm ơn",
                    Explanation = "Xie Xie nghĩa là cảm ơn",
                    Points = 10
                }
            },
            Targets = new List<AssignmentTarget>
            {
                new() { Id = Guid.NewGuid(), ClassId = cls.Id, DueDate = DateTime.UtcNow.AddDays(3) }
            }
        };
        dbContext.TeachingAssignments.Add(assignment);
        await dbContext.SaveChangesAsync();

        var currentUserService = new FakeCurrentUserService { UserId = studentId };
        var service = new StudentHomeworkService(dbContext, currentUserService, NullLogger<StudentHomeworkService>.Instance);

        var result = await service.StartHomeworkAttemptAsync(assignment.Id);

        Assert.NotNull(result);
        Assert.Single(result.Questions);
        var q = result.Questions[0];
        Assert.Equal("Nghĩa của '谢谢' là gì?", q.Prompt);
        Assert.Equal(3, q.Options?.Count ?? 0);

        // Security assertion: Student taking DTO must NEVER contain answer key fields
        var takingType = typeof(StudentTakingQuestionDto);
        Assert.Null(takingType.GetProperty("CorrectAnswer"));
        Assert.Null(takingType.GetProperty("Explanation"));
    }

    [Fact]
    public async Task SubmitHomeworkAsync_RejectsSubmissionAfterDeadlineWithoutPersistingAnswers()
    {
        using var dbContext = CreateInMemoryDbContext();
        var studentId = Guid.NewGuid();
        var teacherId = Guid.NewGuid();
        var classId = Guid.NewGuid();
        var assignmentId = Guid.NewGuid();
        var questionId = Guid.NewGuid();
        var submissionId = Guid.NewGuid();
        dbContext.TeachingClasses.Add(new TeachingClass { Id = classId, Name = "Lớp hạn nộp", Code = "DUE", TeacherId = teacherId });
        dbContext.TeachingClassMembers.Add(new TeachingClassMember { Id = Guid.NewGuid(), ClassId = classId, StudentId = studentId, Status = "ACTIVE" });
        dbContext.TeachingAssignments.Add(new TeachingAssignment
        {
            Id = assignmentId, TeacherId = teacherId, Title = "Bài tập quá hạn", HskLevelId = "level-hsk-1", Status = "PUBLISHED",
            Questions = new List<AssignmentQuestion> { new() { Id = questionId, Prompt = "Q", QuestionType = "SHORT_ANSWER", CorrectAnswer = "A", Points = 1 } },
            Targets = new List<AssignmentTarget> { new() { Id = Guid.NewGuid(), ClassId = classId, DueDate = DateTime.UtcNow.AddMinutes(-1) } }
        });
        var submission = new StudentAssignmentSubmission
        {
            Id = submissionId, AssignmentId = assignmentId, StudentId = studentId, ClassId = classId,
            Status = "IN_PROGRESS", StartedAt = DateTime.UtcNow.AddMinutes(-5), StudentAnswersJson = "[]"
        };
        dbContext.StudentAssignmentSubmissions.Add(submission);
        await dbContext.SaveChangesAsync();

        var service = new StudentHomeworkService(dbContext, new FakeCurrentUserService { UserId = studentId }, NullLogger<StudentHomeworkService>.Instance);
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.SubmitHomeworkAsync(submissionId, new SubmitHomeworkDto
        {
            Answers = new List<StudentAnswerItemDto> { new() { QuestionId = questionId, TextAnswer = "A" } }
        }));

        var unchanged = await dbContext.StudentAssignmentSubmissions.SingleAsync(s => s.Id == submissionId);
        Assert.Equal("IN_PROGRESS", unchanged.Status);
        Assert.Null(unchanged.SubmittedAt);
        Assert.Equal("[]", unchanged.StudentAnswersJson);
    }

    [Fact]
    public async Task SubmitHomeworkAsync_ObjectiveQuestions_AutoGradesAndCalculatesScore()
    {
        using var dbContext = CreateInMemoryDbContext();
        var studentId = Guid.NewGuid();
        var teacherId = Guid.NewGuid();

        var cls = new TeachingClass { Id = Guid.NewGuid(), Name = "Lớp HSK 2", Code = "HSK2", TeacherId = teacherId };
        dbContext.TeachingClasses.Add(cls);

        var member = new TeachingClassMember { Id = Guid.NewGuid(), ClassId = cls.Id, StudentId = studentId, Status = "ACTIVE" };
        dbContext.TeachingClassMembers.Add(member);

        var q1Id = Guid.NewGuid();
        var q2Id = Guid.NewGuid();

        var assignment = new TeachingAssignment
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherId,
            Title = "Luyện tập HSK 2",
            HskLevelId = "level-hsk-2",
            Status = "PUBLISHED",
            PassingPoints = 60.0,
            ShowCorrectAnswers = true,
            Questions = new List<AssignmentQuestion>
            {
                new()
                {
                    Id = q1Id,
                    Prompt = "Câu 1",
                    QuestionType = "SINGLE_CHOICE",
                    OptionsJson = "[\"A\",\"B\"]",
                    CorrectAnswer = "A",
                    Points = 10
                },
                new()
                {
                    Id = q2Id,
                    Prompt = "Câu 2",
                    QuestionType = "TRUE_FALSE",
                    OptionsJson = "[\"Đúng\",\"Sai\"]",
                    CorrectAnswer = "Đúng",
                    Points = 10
                }
            },
            Targets = new List<AssignmentTarget>
            {
                new() { Id = Guid.NewGuid(), ClassId = cls.Id, DueDate = DateTime.UtcNow.AddDays(2) }
            }
        };
        dbContext.TeachingAssignments.Add(assignment);

        var submission = new StudentAssignmentSubmission
        {
            Id = Guid.NewGuid(),
            AssignmentId = assignment.Id,
            StudentId = studentId,
            ClassId = cls.Id,
            Status = "IN_PROGRESS",
            StartedAt = DateTime.UtcNow.AddMinutes(-10),
            StudentAnswersJson = "[]"
        };
        dbContext.StudentAssignmentSubmissions.Add(submission);
        await dbContext.SaveChangesAsync();

        var currentUserService = new FakeCurrentUserService { UserId = studentId };
        var service = new StudentHomeworkService(dbContext, currentUserService, NullLogger<StudentHomeworkService>.Instance);

        var submitDto = new SubmitHomeworkDto
        {
            TimeSpentSeconds = 300,
            Answers = new List<StudentAnswerItemDto>
            {
                new() { QuestionId = q1Id, SelectedOption = "A" },     // Correct: 10/10
                new() { QuestionId = q2Id, SelectedOption = "Sai" }   // Incorrect: 0/10
            }
        };

        var result = await service.SubmitHomeworkAsync(submission.Id, submitDto);

        Assert.NotNull(result);
        // Student must NOT see auto-graded score/review before Teacher publishes (F-03)
        Assert.Equal("GRADED", result.Status);
        Assert.Equal(0, result.Score);
        Assert.False(result.IsPassed);
        Assert.False(result.ShowReview);
        Assert.Null(result.ReviewQuestions);

        // Verify auto-graded score is persisted in DB for Teacher review
        var saved = await dbContext.StudentAssignmentSubmissions.FirstAsync(s => s.Id == submission.Id);
        Assert.Equal(50.0, saved.Score);
        Assert.False(saved.IsPassed);
        Assert.False(saved.IsResultPublished);

        // After Teacher publishes, Student sees score and review
        saved.IsResultPublished = true;
        saved.PublishedAt = DateTime.UtcNow;
        await dbContext.SaveChangesAsync();

        var publishedResult = await service.GetHomeworkResultAsync(submission.Id);
        Assert.Equal(50.0, publishedResult.Score);
        Assert.False(publishedResult.IsPassed); // Passing is 60.0%
        Assert.NotNull(publishedResult.ReviewQuestions);
        Assert.Equal(2, publishedResult.ReviewQuestions.Count);

        var q1Review = publishedResult.ReviewQuestions.First(r => r.QuestionId == q1Id);
        Assert.True(q1Review.IsCorrect);
        Assert.Equal(10.0, q1Review.PointsEarned);

        var q2Review = publishedResult.ReviewQuestions.First(r => r.QuestionId == q2Id);
        Assert.False(q2Review.IsCorrect);
        Assert.Equal(0.0, q2Review.PointsEarned);
    }

    [Fact]
    public async Task SubmitAndViewHomeworkAsync_RejectsSuspendedClassMember()
    {
        using var dbContext = CreateInMemoryDbContext();
        var studentId = Guid.NewGuid();
        var teacherId = Guid.NewGuid();
        var classId = Guid.NewGuid();
        var assignmentId = Guid.NewGuid();
        var submissionId = Guid.NewGuid();

        dbContext.TeachingClasses.Add(new TeachingClass { Id = classId, Name = "Lớp", Code = "SCOPE", TeacherId = teacherId });
        dbContext.TeachingClassMembers.Add(new TeachingClassMember
        {
            Id = Guid.NewGuid(), ClassId = classId, StudentId = studentId, Status = "SUSPENDED"
        });
        dbContext.TeachingAssignments.Add(new TeachingAssignment
        {
            Id = assignmentId, TeacherId = teacherId, Title = "Bài tập", HskLevelId = "level-hsk-1", Status = "PUBLISHED",
            Questions = new List<AssignmentQuestion>(),
            Targets = new List<AssignmentTarget> { new() { Id = Guid.NewGuid(), ClassId = classId, DueDate = DateTime.UtcNow.AddDays(1) } }
        });
        dbContext.StudentAssignmentSubmissions.Add(new StudentAssignmentSubmission
        {
            Id = submissionId, AssignmentId = assignmentId, StudentId = studentId, ClassId = classId,
            Status = "IN_PROGRESS", StartedAt = DateTime.UtcNow.AddMinutes(-1), StudentAnswersJson = "[]"
        });
        await dbContext.SaveChangesAsync();

        var service = new StudentHomeworkService(
            dbContext,
            new FakeCurrentUserService { UserId = studentId },
            NullLogger<StudentHomeworkService>.Instance);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => service.SubmitHomeworkAsync(submissionId, new SubmitHomeworkDto()));
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => service.GetHomeworkResultAsync(submissionId));
    }

    [Fact]
    public async Task SaveHomeworkDraft_PersistsRestoresRejectsStaleSequenceAndIsolatesOwner()
    {
        using var dbContext = CreateInMemoryDbContext();
        var studentId = Guid.NewGuid();
        var otherStudentId = Guid.NewGuid();
        var teacherId = Guid.NewGuid();
        var cls = new TeachingClass { Id = Guid.NewGuid(), Name = "Lớp Draft", Code = "DRAFT-1", TeacherId = teacherId };
        dbContext.TeachingClasses.Add(cls);
        dbContext.TeachingClassMembers.Add(new TeachingClassMember { Id = Guid.NewGuid(), ClassId = cls.Id, StudentId = studentId, Status = "ACTIVE" });

        var q1Id = Guid.NewGuid();
        var assignment = new TeachingAssignment
        {
            Id = Guid.NewGuid(),
            TeacherId = teacherId,
            Title = "Bài tập Draft",
            HskLevelId = "level-hsk-1",
            Status = "PUBLISHED",
            MaxAttempts = 1,
            Questions = new List<AssignmentQuestion>
            {
                new() { Id = q1Id, Prompt = "Q1", QuestionType = "SINGLE_CHOICE", CorrectAnswer = "A", Points = 10, OrderIndex = 1 }
            },
            Targets = new List<AssignmentTarget> { new() { Id = Guid.NewGuid(), ClassId = cls.Id, DueDate = DateTime.UtcNow.AddDays(1) } }
        };
        dbContext.TeachingAssignments.Add(assignment);
        await dbContext.SaveChangesAsync();

        var studentSvc = new StudentHomeworkService(dbContext, new FakeCurrentUserService { UserId = studentId }, NullLogger<StudentHomeworkService>.Instance);
        var otherSvc = new StudentHomeworkService(dbContext, new FakeCurrentUserService { UserId = otherStudentId }, NullLogger<StudentHomeworkService>.Instance);

        var started = await studentSvc.StartHomeworkAttemptAsync(assignment.Id);
        Assert.Equal(0, started.DraftVersion);
        Assert.Empty(started.DraftAnswers);

        // Save newer sequence 3
        var save3 = await studentSvc.SaveHomeworkDraftAsync(started.SubmissionId, new SaveHomeworkDraftDto
        {
            ClientSequence = 3,
            TimeSpentSeconds = 45,
            Answers = new List<StudentAnswerItemDto> { new() { QuestionId = q1Id, SelectedOption = "A" } }
        });
        Assert.False(save3.StaleIgnored);
        Assert.Equal(3, save3.DraftVersion);

        // Stale sequence 2 must be ignored without overwriting
        var stale2 = await studentSvc.SaveHomeworkDraftAsync(started.SubmissionId, new SaveHomeworkDraftDto
        {
            ClientSequence = 2,
            TimeSpentSeconds = 10,
            Answers = new List<StudentAnswerItemDto> { new() { QuestionId = q1Id, SelectedOption = "B" } }
        });
        Assert.True(stale2.StaleIgnored);
        Assert.Equal(3, stale2.DraftVersion);

        // Resuming restores the saved server draft
        var resumed = await studentSvc.StartHomeworkAttemptAsync(assignment.Id);
        Assert.Equal(started.SubmissionId, resumed.SubmissionId);
        Assert.Equal(3, resumed.DraftVersion);
        Assert.Equal(45, resumed.TimeSpentSeconds);
        Assert.Single(resumed.DraftAnswers);
        Assert.Equal("A", resumed.DraftAnswers[0].SelectedOption);

        // Other student cannot overwrite draft
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            otherSvc.SaveHomeworkDraftAsync(started.SubmissionId, new SaveHomeworkDraftDto { ClientSequence = 4 }));
    }
}
