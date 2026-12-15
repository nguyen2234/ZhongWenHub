using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Xunit;
using ZhongWenHub.Api.Controllers;
using ZhongWenHub.Business.AILearning;
using ZhongWenHub.Business.AILearning.DTOs;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Business.Common.DTOs;

namespace ZhongWenHub.UnitTests;

public sealed class VipErrorAnalysisControllerTests
{
    [Fact]
    public async Task ExplainErrorDetail_WhenPlanQuotaIsExhausted_Returns429ProblemDetails()
    {
        var expected = AITutorException.PlanLimitExceeded();
        var controller = new AILearningEngineController(
            null!,
            null!,
            new ThrowingErrorAnalysisService(expected),
            null!,
            null!,
            null!,
            null!,
            null!,
            new StubCurrentUserService(Guid.NewGuid()));
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext()
        };

        var result = await controller.ExplainErrorDetail(new RequestErrorAnalysisDto(), CancellationToken.None);

        var problem = Assert.IsType<ObjectResult>(result);
        Assert.Equal(429, problem.StatusCode);
        var details = Assert.IsType<ApiProblemDetailsDto>(problem.Value);
        Assert.Equal("Đã hết lượt trong gói", details.Title);
    }

    private sealed class ThrowingErrorAnalysisService(AITutorException exception) : IAIErrorAnalysisService
    {
        public Task<ErrorAnalysisReportDto> GetErrorAnalysisAsync(Guid userId, CancellationToken cancellationToken = default)
            => throw new NotImplementedException();

        public Task RecomputeAndPersistSkillStatsAsync(Guid userId, CancellationToken cancellationToken = default)
            => throw new NotImplementedException();

        public Task<AIErrorAnalysisDetailDto> AnalyzeErrorDetailAsync(
            Guid userId,
            RequestErrorAnalysisDto request,
            CancellationToken cancellationToken = default)
            => Task.FromException<AIErrorAnalysisDetailDto>(exception);
    }

    private sealed class StubCurrentUserService(Guid userId) : ICurrentUserService
    {
        public Guid? UserId => userId;
        public string? Username => "student";
        public string? Email => "student@test.local";
        public bool IsAuthenticated => true;
        public IReadOnlyList<string> Roles => Array.Empty<string>();
    }
}
