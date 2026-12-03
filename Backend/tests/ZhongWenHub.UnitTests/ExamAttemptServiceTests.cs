using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Business.Exams;
using ZhongWenHub.Business.Exams.DTOs;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class ExamAttemptServiceTests
{
    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"ExamAttemptTests_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    private static async Task<(ExamEntity Exam, ExamQuestionEntity Mcq, ExamQuestionEntity Listening)> SeedExamAsync(ApplicationDbContext db)
    {
        var ex1 = new ExerciseEntity
        {
            Id = Guid.NewGuid(),
            Title = "Chọn đáp án đúng",
            Type = "multiple-choice",
            Skill = "reading",
            HskLevel = 1,
            PromptHanzi = "他在看书。",
            OptionsJson = "[\"Đọc sách\",\"Ăn cơm\"]",
            CorrectOptionIndex = 0,
            CorrectAnswer = "Đọc sách",
            Explanation = "看书 là đọc sách.",
            Status = "PUBLISHED",
        };
        var ex2 = new ExerciseEntity
        {
            Id = Guid.NewGuid(),
            Title = "Nghe hiểu câu 2",
            Type = "listen-choice",
            Skill = "listening",
            HskLevel = 1,
            AudioUrl = "/uploads/audio/hsk1-q2.mp3",
            OptionsJson = "[\"Xin chào\",\"Tạm biệt\"]",
            CorrectOptionIndex = 1,
            CorrectAnswer = "Tạm biệt",
            Explanation = "再见 là tạm biệt.",
            Status = "PUBLISHED",
        };
        db.Exercises.AddRange(ex1, ex2);

        var exam = new ExamEntity
        {
            Id = Guid.NewGuid(),
            Code = "HSK1-UNIT-01",
            Title = "Đề kiểm tra HSK 1",
            HskLevel = 1,
            ExamType = "MOCK",
            DurationMinutes = 30,
            PassingScore = 10,
            TotalPoints = 20,
            Status = "PUBLISHED",
        };
        var q1 = new ExamQuestionEntity
        {
            Id = Guid.NewGuid(),
            ExamId = exam.Id,
            ExerciseId = ex1.Id,
            SectionName = "Đọc hiểu",
            OrderIndex = 1,
            Points = 10,
        };
        var q2 = new ExamQuestionEntity
        {
            Id = Guid.NewGuid(),
            ExamId = exam.Id,
            ExerciseId = ex2.Id,
            SectionName = "Nghe hiểu",
            OrderIndex = 2,
            Points = 10,
        };
        exam.Questions.Add(q1);
        exam.Questions.Add(q2);
        db.Exams.Add(exam);
        await db.SaveChangesAsync();
        return (exam, q1, q2);
    }

    [Fact]
    public async Task GetExamById_PublishedOnly_StripsAnswerKeysAndExplanations()
    {
        await using var db = CreateDbContext();
        var (exam, _, _) = await SeedExamAsync(db);
        var service = new ExamService(db);

        var studentView = await service.GetExamByIdAsync(exam.Id, publishedOnly: true);
        Assert.NotNull(studentView);
        Assert.All(studentView!.Questions, q =>
        {
            Assert.Null(q.CorrectOptionIndex);
            Assert.Null(q.CorrectAnswer);
            Assert.Null(q.Explanation);
        });

        var staffView = await service.GetExamByIdAsync(exam.Id, publishedOnly: false);
        Assert.NotNull(staffView);
        Assert.Equal(0, staffView!.Questions[0].CorrectOptionIndex);
        Assert.Equal("看书 là đọc sách.", staffView.Questions[0].Explanation);
    }

    [Fact]
    public async Task StartSaveSubmitAndHistory_EnforcesOwnershipIdempotencyAndProgressSync()
    {
        await using var db = CreateDbContext();
        var (exam, q1, q2) = await SeedExamAsync(db);
        var service = new ExamService(db);
        var studentId = Guid.NewGuid();
        var otherStudentId = Guid.NewGuid();

        var started = await service.StartOrResumeAttemptAsync(exam.Id, studentId);
        Assert.Equal("IN_PROGRESS", started.Status);
        Assert.Equal(2, started.Questions.Count);
        Assert.Equal("/uploads/audio/hsk1-q2.mp3", started.Questions[1].AudioUrl);

        // Resuming returns the same in-progress attempt
        var resumed = await service.StartOrResumeAttemptAsync(exam.Id, studentId);
        Assert.Equal(started.AttemptId, resumed.AttemptId);

        // Other student cannot access or save answers to this attempt
        Assert.Null(await service.GetAttemptAsync(started.AttemptId, otherStudentId));
        Assert.Null(await service.GetAuthorizedAttemptQuestionAudioUrlAsync(started.AttemptId, q2.Id, otherStudentId));
        Assert.Equal("/uploads/audio/hsk1-q2.mp3", await service.GetAuthorizedAttemptQuestionAudioUrlAsync(started.AttemptId, q2.Id, studentId));

        // Save newer sequence, then stale sequence is ignored
        var save1 = await service.SaveAttemptAnswersAsync(started.AttemptId, studentId, new SaveExamAnswersRequestDto
        {
            ClientSequence = 2,
            CurrentQuestionIndex = 1,
            Answers = new Dictionary<string, StudentExamAnswerDto>
            {
                [q1.Id.ToString()] = new() { Kind = "option", OptionIndex = 0 },
            },
        });
        Assert.False(save1.StaleIgnored);
        Assert.Equal(2, save1.Version);

        var stale = await service.SaveAttemptAnswersAsync(started.AttemptId, studentId, new SaveExamAnswersRequestDto
        {
            ClientSequence = 1,
            CurrentQuestionIndex = 0,
            Answers = new Dictionary<string, StudentExamAnswerDto>(),
        });
        Assert.True(stale.StaleIgnored);

        // Submit grades on server and awards XP once; second submit is idempotent
        var firstSubmit = await service.SubmitAttemptAsync(started.AttemptId, studentId, new SubmitExamAttemptRequestDto
        {
            Answers = new Dictionary<string, StudentExamAnswerDto>
            {
                [q1.Id.ToString()] = new() { Kind = "option", OptionIndex = 0 },
                [q2.Id.ToString()] = new() { Kind = "option", OptionIndex = 1 },
            },
        });
        Assert.Equal(20, firstSubmit.Score);
        Assert.True(firstSubmit.IsPassed);
        Assert.Equal(50, firstSubmit.XpAwarded);
        Assert.Equal("看书 là đọc sách.", firstSubmit.Questions[0].Explanation);

        var secondSubmit = await service.SubmitAttemptAsync(started.AttemptId, studentId, null);
        Assert.Equal(20, secondSubmit.Score);
        Assert.Equal(0, secondSubmit.XpAwarded);

        var history = await service.GetMyAttemptsAsync(studentId);
        Assert.Single(history.Items);
        Assert.Equal("SUBMITTED", history.Items[0].Status);
    }

    [Fact]
    public async Task SaveAndSubmit_EnforcesExpiryAndContentVersionLock()
    {
        await using var db = CreateDbContext();
        var (exam, q1, _) = await SeedExamAsync(db);
        var service = new ExamService(db);
        var studentId = Guid.NewGuid();

        var started = await service.StartOrResumeAttemptAsync(exam.Id, studentId);
        var attemptEntity = await db.StudentExamAttempts.FirstAsync(a => a.Id == started.AttemptId);
        attemptEntity.ExpiresAt = DateTime.UtcNow.AddMinutes(-5);
        await db.SaveChangesAsync();

        // Expired attempt rejects late answer saves
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.SaveAttemptAnswersAsync(started.AttemptId, studentId, new SaveExamAnswersRequestDto
            {
                ClientSequence = 1,
                CurrentQuestionIndex = 0,
                Answers = new Dictionary<string, StudentExamAnswerDto>
                {
                    [q1.Id.ToString()] = new() { Kind = "option", OptionIndex = 0 },
                },
            }));

        // Start a fresh attempt and tamper with exercise answer key -> content version mismatch must fail closed
        var fresh = await service.StartOrResumeAttemptAsync(exam.Id, studentId);
        var ex = await db.Exercises.FirstAsync(e => e.Id == q1.ExerciseId);
        ex.CorrectOptionIndex = 1;
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.SubmitAttemptAsync(fresh.AttemptId, studentId, null));
    }
}
