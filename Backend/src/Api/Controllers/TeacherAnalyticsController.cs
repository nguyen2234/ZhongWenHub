using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Teacher.Services;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/teacher/analytics")]
[Authorize(Policy = PolicyConstants.TeacherAccess)]
public class TeacherAnalyticsController : BaseApiController
{
    private readonly ITeacherAnalyticsService _analyticsService;

    public TeacherAnalyticsController(ITeacherAnalyticsService analyticsService)
    {
        _analyticsService = analyticsService;
    }

    [HttpGet("student")]
    public async Task<IActionResult> GetStudentAnalytics(
        [FromQuery] Guid studentId,
        [FromQuery] DateTime? from = null,
        [FromQuery] DateTime? to = null,
        [FromQuery] bool includeAi = false,
        CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _analyticsService.GetStudentAnalyticsAsync(studentId, from, to, includeAi, cancellationToken));
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }

    [HttpGet("class")]
    public async Task<IActionResult> GetClassAnalytics(
        [FromQuery] Guid classId,
        [FromQuery] DateTime? from = null,
        [FromQuery] DateTime? to = null,
        [FromQuery] bool includeAi = false,
        CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _analyticsService.GetClassAnalyticsAsync(classId, from, to, includeAi, cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return ProblemDetailsResult(404, "Không tìm thấy", ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }
}
