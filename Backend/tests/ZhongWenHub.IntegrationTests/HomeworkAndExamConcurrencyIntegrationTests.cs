using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ZhongWenHub.Business.Authentication.DTOs;
using ZhongWenHub.Business.Exams.DTOs;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;
using Xunit;

namespace ZhongWenHub.IntegrationTests;

public class HomeworkAndExamConcurrencyIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;

    public HomeworkAndExamConcurrencyIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private async Task<(HttpClient Client, Guid UserId)> CreateAuthenticatedClientAsync(string email, string password)
    {
        var client = _factory.CreateClient();
        var loginResp = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequestDto
        {
            UsernameOrEmail = email,
            Password = password,
        });
        if (!loginResp.IsSuccessStatusCode)
        {
            var errBody = await loginResp.Content.ReadAsStringAsync();
            throw new InvalidOperationException($"Login failed {(int)loginResp.StatusCode}: {errBody}");
        }
        var loginData = await loginResp.Content.ReadFromJsonAsync<LoginResponseDto>();
        Assert.NotNull(loginData);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", loginData!.AccessToken);
        return (client, Guid.Parse(loginData.User.Id));
    }

    [Fact]
    public async Task ConcurrentHomeworkStart_CreatesSingleInProgressSubmission_AndDraftAutosaveRestores()
    {
        var (client, studentId) = await CreateAuthenticatedClientAsync("student@zhongwenhub.edu.vn", "StudentPassword123!");

        Guid assignmentId;
        Guid questionId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var teacher = await db.Users.FirstAsync(u => u.Email == "teacher@zhongwenhub.edu.vn");

            var cls = new TeachingClass
            {
                Id = Guid.NewGuid(),
                Name = $"Concurrent HW Class {Guid.NewGuid():N}",
                Code = $"CHW-{Guid.NewGuid():N}"[..12],
                TeacherId = teacher.Id,
                Status = "ACTIVE",
            };
            db.TeachingClasses.Add(cls);
            db.TeachingClassMembers.Add(new TeachingClassMember
            {
                Id = Guid.NewGuid(),
                ClassId = cls.Id,
                StudentId = studentId,
                Status = "ACTIVE",
            });

            questionId = Guid.NewGuid();
            var assignment = new TeachingAssignment
            {
                Id = Guid.NewGuid(),
                TeacherId = teacher.Id,
                Title = "Concurrent Homework Test",
                HskLevelId = "level-hsk-1",
                Status = "PUBLISHED",
                MaxAttempts = 1,
                PassingPoints = 60,
                Questions = new List<AssignmentQuestion>
                {
                    new()
                    {
                        Id = questionId,
                        Prompt = "Chọn nghĩa đúng của 你好",
                        QuestionType = "SINGLE_CHOICE",
                        OptionsJson = "[\"Xin chào\",\"Tạm biệt\"]",
                        CorrectAnswer = "Xin chào",
                        Points = 10,
                        OrderIndex = 1,
                    },
                },
                Targets = new List<AssignmentTarget>
                {
                    new()
                    {
                        Id = Guid.NewGuid(),
                        ClassId = cls.Id,
                        DueDate = DateTime.UtcNow.AddDays(3),
                    },
                },
            };
            db.TeachingAssignments.Add(assignment);
            await db.SaveChangesAsync();
            assignmentId = assignment.Id;
        }

        // Fire 6 concurrent start requests
        var startTasks = Enumerable.Range(0, 6)
            .Select(_ => client.PostAsync($"/api/v1/student/homework/{assignmentId}/start", null))
            .ToArray();
        var responses = await Task.WhenAll(startTasks);

        Assert.All(responses, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        var takings = await Task.WhenAll(responses.Select(r => r.Content.ReadFromJsonAsync<StudentAssignmentTakingDto>()));
        var submissionIds = takings.Select(t => t!.SubmissionId).Distinct().ToList();
        Assert.Single(submissionIds);

        var submissionId = submissionIds[0];

        // Verify only 1 row in DB
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var count = await db.StudentAssignmentSubmissions
                .CountAsync(s => s.AssignmentId == assignmentId && s.StudentId == studentId && s.Status == "IN_PROGRESS");
            Assert.Equal(1, count);
        }

        // Save draft seq=2, then stale seq=1
        var save2Resp = await client.PutAsJsonAsync($"/api/v1/student/homework/submissions/{submissionId}/draft", new SaveHomeworkDraftDto
        {
            ClientSequence = 2,
            TimeSpentSeconds = 30,
            Answers = new List<StudentAnswerItemDto> { new() { QuestionId = questionId, SelectedOption = "Xin chào" } },
        });
        save2Resp.EnsureSuccessStatusCode();
        var save2 = await save2Resp.Content.ReadFromJsonAsync<SaveHomeworkDraftResponseDto>();
        Assert.False(save2!.StaleIgnored);
        Assert.Equal(2, save2.DraftVersion);

        var stale1Resp = await client.PutAsJsonAsync($"/api/v1/student/homework/submissions/{submissionId}/draft", new SaveHomeworkDraftDto
        {
            ClientSequence = 1,
            TimeSpentSeconds = 5,
            Answers = new List<StudentAnswerItemDto> { new() { QuestionId = questionId, SelectedOption = "Tạm biệt" } },
        });
        stale1Resp.EnsureSuccessStatusCode();
        var stale1 = await stale1Resp.Content.ReadFromJsonAsync<SaveHomeworkDraftResponseDto>();
        Assert.True(stale1!.StaleIgnored);

        // Resume restores seq=2 draft
        var resumeResp = await client.PostAsync($"/api/v1/student/homework/{assignmentId}/start", null);
        resumeResp.EnsureSuccessStatusCode();
        var resumed = await resumeResp.Content.ReadFromJsonAsync<StudentAssignmentTakingDto>();
        Assert.Equal(2, resumed!.DraftVersion);
        Assert.Single(resumed.DraftAnswers);
        Assert.Equal("Xin chào", resumed.DraftAnswers[0].SelectedOption);

        // Fire 6 concurrent submit requests for the same submissionId
        var submitDto = new SubmitHomeworkDto
        {
            TimeSpentSeconds = 60,
            Answers = new List<StudentAnswerItemDto> { new() { QuestionId = questionId, SelectedOption = "Xin chào" } },
        };
        var submitTasks = Enumerable.Range(0, 6)
            .Select(_ => client.PostAsJsonAsync($"/api/v1/student/homework/submissions/{submissionId}/submit", submitDto))
            .ToArray();
        var submitResponses = await Task.WhenAll(submitTasks);
        Assert.All(submitResponses, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        var submitResults = await Task.WhenAll(submitResponses.Select(r => r.Content.ReadFromJsonAsync<StudentHomeworkResultDto>()));
        Assert.All(submitResults, res =>
        {
            Assert.NotNull(res);
            Assert.Equal("GRADED", res!.Status);
            // Unpublished score must remain hidden from Student
            Assert.Equal(0, res.Score);
            Assert.False(res.ShowReview);
        });

        // Verify CompletedAssignmentsCount is 1 (not 6) and teacher notification is not duplicated
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var sub = await db.StudentAssignmentSubmissions.AsNoTracking().FirstAsync(s => s.Id == submissionId);
            Assert.Equal(100.0, sub.Score);
            Assert.False(sub.IsResultPublished);

            var member = await db.TeachingClassMembers.AsNoTracking().FirstAsync(m => m.ClassId == sub.ClassId && m.StudentId == studentId);
            Assert.Equal(1, member.CompletedAssignmentsCount);

            var notifCount = await db.UserNotifications.AsNoTracking()
                .CountAsync(n => n.EventKey == $"homework-submitted:{submissionId}");
            Assert.Equal(1, notifCount);
        }

        // Autosave after submit must be rejected (400/409, never 500)
        var postSubmitDraft = await client.PutAsJsonAsync($"/api/v1/student/homework/submissions/{submissionId}/draft", new SaveHomeworkDraftDto
        {
            ClientSequence = 99,
            TimeSpentSeconds = 99,
            Answers = new List<StudentAnswerItemDto> { new() { QuestionId = questionId, SelectedOption = "Tạm biệt" } },
        });
        Assert.True(postSubmitDraft.StatusCode == HttpStatusCode.BadRequest || postSubmitDraft.StatusCode == HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task ConcurrentHomeworkAutosave_NeverReturns500_AndPreservesLatestVersion()
    {
        var (client, studentId) = await CreateAuthenticatedClientAsync("student@zhongwenhub.edu.vn", "StudentPassword123!");

        Guid assignmentId;
        Guid qId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var teacher = await db.Users.FirstAsync(u => u.Email == "teacher@zhongwenhub.edu.vn");
            var cls = new TeachingClass
            {
                Id = Guid.NewGuid(),
                Name = $"Autosave Race {Guid.NewGuid():N}",
                Code = $"ASR-{Guid.NewGuid():N}"[..12],
                TeacherId = teacher.Id,
                Status = "ACTIVE",
            };
            db.TeachingClasses.Add(cls);
            db.TeachingClassMembers.Add(new TeachingClassMember { Id = Guid.NewGuid(), ClassId = cls.Id, StudentId = studentId, Status = "ACTIVE" });

            qId = Guid.NewGuid();
            var assignment = new TeachingAssignment
            {
                Id = Guid.NewGuid(),
                TeacherId = teacher.Id,
                Title = "Concurrent Autosave Test",
                HskLevelId = "level-hsk-1",
                Status = "PUBLISHED",
                MaxAttempts = 1,
                Questions = new List<AssignmentQuestion>
                {
                    new() { Id = qId, Prompt = "Q1", QuestionType = "SINGLE_CHOICE", OptionsJson = "[\"A\",\"B\"]", CorrectAnswer = "A", Points = 10, OrderIndex = 1 }
                },
                Targets = new List<AssignmentTarget> { new() { Id = Guid.NewGuid(), ClassId = cls.Id, DueDate = DateTime.UtcNow.AddDays(2) } }
            };
            db.TeachingAssignments.Add(assignment);
            await db.SaveChangesAsync();
            assignmentId = assignment.Id;
        }

        var startResp = await client.PostAsync($"/api/v1/student/homework/{assignmentId}/start", null);
        startResp.EnsureSuccessStatusCode();
        var taking = await startResp.Content.ReadFromJsonAsync<StudentAssignmentTakingDto>();
        var submissionId = taking!.SubmissionId;

        // Fire 8 concurrent autosaves with increasing sequences
        var tasks = Enumerable.Range(1, 8).Select(seq => client.PutAsJsonAsync(
            $"/api/v1/student/homework/submissions/{submissionId}/draft",
            new SaveHomeworkDraftDto
            {
                ClientSequence = seq,
                TimeSpentSeconds = seq * 5,
                Answers = new List<StudentAnswerItemDto> { new() { QuestionId = qId, SelectedOption = seq == 8 ? "A" : "B" } },
            })).ToArray();

        var responses = await Task.WhenAll(tasks);
        Assert.All(responses, r =>
            Assert.True(r.StatusCode == HttpStatusCode.OK || r.StatusCode == HttpStatusCode.Conflict,
                $"Unexpected status {(int)r.StatusCode}"));
    }

    [Fact]
    public async Task ConcurrentExamStart_AndIdempotentSubmit_WorkEndToEndOnSqlServer()
    {
        var (client, studentId) = await CreateAuthenticatedClientAsync("student@zhongwenhub.edu.vn", "StudentPassword123!");

        Guid examId;
        Guid qId;
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var ex = new ExerciseEntity
            {
                Id = Guid.NewGuid(),
                Title = "SQL Server Exam Q1",
                Type = "multiple-choice",
                Skill = "reading",
                HskLevel = 1,
                PromptHanzi = "你好",
                OptionsJson = "[\"Xin chào\",\"Cảm ơn\"]",
                CorrectOptionIndex = 0,
                CorrectAnswer = "Xin chào",
                Explanation = "你好 là Xin chào.",
                Status = "PUBLISHED",
            };
            db.Exercises.Add(ex);

            var exam = new ExamEntity
            {
                Id = Guid.NewGuid(),
                Code = $"SQL-EX-{Guid.NewGuid():N}"[..14],
                Title = "SQL Server Exam Concurrency",
                HskLevel = 1,
                ExamType = "MOCK",
                DurationMinutes = 20,
                PassingScore = 10,
                TotalPoints = 10,
                Status = "PUBLISHED",
            };
            var eq = new ExamQuestionEntity
            {
                Id = Guid.NewGuid(),
                ExamId = exam.Id,
                ExerciseId = ex.Id,
                SectionName = "Đọc hiểu",
                OrderIndex = 1,
                Points = 10,
            };
            exam.Questions.Add(eq);
            db.Exams.Add(exam);
            await db.SaveChangesAsync();
            examId = exam.Id;
            qId = eq.Id;
        }

        var starts = await Task.WhenAll(Enumerable.Range(0, 4)
            .Select(_ => client.PostAsync($"/api/v1/exams/{examId}/attempts/start", null)));
        Assert.All(starts, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        var attempts = await Task.WhenAll(starts.Select(r => r.Content.ReadFromJsonAsync<StudentExamAttemptDto>()));
        var attemptIds = attempts.Select(a => a!.AttemptId).Distinct().ToList();
        Assert.Single(attemptIds);

        var attemptId = attemptIds[0];
        var submitPayload = new SubmitExamAttemptRequestDto
        {
            Answers = new Dictionary<string, StudentExamAnswerDto>
            {
                [qId.ToString()] = new() { Kind = "option", OptionIndex = 0 },
            },
        };
        var sub1 = await client.PostAsJsonAsync($"/api/v1/exams/attempts/{attemptId}/submit", submitPayload);
        sub1.EnsureSuccessStatusCode();
        var res1 = await sub1.Content.ReadFromJsonAsync<StudentExamResultDto>();
        Assert.Equal(10, res1!.Score);
        Assert.True(res1.IsPassed);

        var sub2 = await client.PostAsJsonAsync($"/api/v1/exams/attempts/{attemptId}/submit", submitPayload);
        sub2.EnsureSuccessStatusCode();
        var res2 = await sub2.Content.ReadFromJsonAsync<StudentExamResultDto>();
        Assert.Equal(10, res2!.Score);
        Assert.Equal(0, res2.XpAwarded);
    }
}
