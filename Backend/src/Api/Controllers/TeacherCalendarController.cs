using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Authorize]
public class TeacherCalendarController : BaseApiController
{
    private readonly ITeacherCalendarService _calendarService;

    public TeacherCalendarController(ITeacherCalendarService calendarService)
    {
        _calendarService = calendarService;
    }

    [HttpGet("~/api/v1/teacher/calendar")]
    [Authorize(Policy = PolicyConstants.TeacherAccess)]
    public async Task<IActionResult> GetTeacherCalendar(
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        [FromQuery] Guid? classId = null,
        [FromQuery] string? status = null,
        CancellationToken cancellationToken = default)
    {
        var items = await _calendarService.GetTeacherCalendarAsync(from, to, classId, status, cancellationToken);
        return Ok(items);
    }

    [HttpPost("~/api/v1/teacher/calendar/sessions")]
    [Authorize(Policy = PolicyConstants.TeacherAccess)]
    public async Task<IActionResult> CreateSession([FromBody] CreateCalendarSessionDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            var created = await _calendarService.CreateSessionAsync(dto, cancellationToken);
            return Ok(created);
        }
        catch (InvalidOperationException ex)
        {
            return ProblemDetailsResult(409, "Trùng lịch giảng dạy", ex.Message);
        }
        catch (ArgumentException ex)
        {
            return ProblemDetailsResult(400, "Dữ liệu không hợp lệ", ex.Message);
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

    [HttpPut("~/api/v1/teacher/calendar/sessions/{sessionId:guid}")]
    [Authorize(Policy = PolicyConstants.TeacherAccess)]
    public async Task<IActionResult> UpdateSession(Guid sessionId, [FromBody] UpdateCalendarSessionDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            var updated = await _calendarService.UpdateSessionAsync(sessionId, dto, cancellationToken);
            return Ok(updated);
        }
        catch (InvalidOperationException ex)
        {
            return ProblemDetailsResult(409, "Trùng lịch giảng dạy", ex.Message);
        }
        catch (ArgumentException ex)
        {
            return ProblemDetailsResult(400, "Dữ liệu không hợp lệ", ex.Message);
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

    [HttpPost("~/api/v1/teacher/calendar/sessions/{sessionId:guid}/status")]
    [Authorize(Policy = PolicyConstants.TeacherAccess)]
    public async Task<IActionResult> UpdateSessionStatus(Guid sessionId, [FromBody] UpdateCalendarSessionStatusDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            var updated = await _calendarService.UpdateSessionStatusAsync(sessionId, dto, cancellationToken);
            return Ok(updated);
        }
        catch (ArgumentException ex)
        {
            return ProblemDetailsResult(400, "Dữ liệu không hợp lệ", ex.Message);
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

    [HttpGet("~/api/v1/student/calendar")]
    public async Task<IActionResult> GetStudentCalendar(
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        CancellationToken cancellationToken = default)
    {
        var items = await _calendarService.GetStudentCalendarAsync(from, to, cancellationToken);
        return Ok(items);
    }
}
