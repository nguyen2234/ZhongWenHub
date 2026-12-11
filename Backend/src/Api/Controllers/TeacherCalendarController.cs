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

    [HttpGet("~/api/v1/student/calendar")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    public async Task<IActionResult> GetStudentCalendar(
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        CancellationToken cancellationToken = default)
    {
        var items = await _calendarService.GetStudentCalendarAsync(from, to, cancellationToken);
        return Ok(items);
    }
}
