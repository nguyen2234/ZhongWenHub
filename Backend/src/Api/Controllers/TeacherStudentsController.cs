using System;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/teacher/students")]
[Authorize(Policy = PolicyConstants.TeacherAccess)]
public class TeacherStudentsController : BaseApiController
{
    private readonly ITeacherStudentService _studentService;

    public TeacherStudentsController(ITeacherStudentService studentService)
    {
        _studentService = studentService;
    }

    [HttpGet]
    public async Task<IActionResult> GetStudents([FromQuery] TeacherStudentFilterDto filter, CancellationToken cancellationToken = default)
    {
        var result = await _studentService.GetStudentsAsync(filter, cancellationToken);
        return Ok(result);
    }

    [HttpGet("{studentId:guid}")]
    public async Task<IActionResult> GetStudentDetail(Guid studentId, CancellationToken cancellationToken = default)
    {
        try
        {
            var detail = await _studentService.GetStudentDetailAsync(studentId, cancellationToken);
            return Ok(detail);
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }

    [HttpPost("{studentId:guid}/notes")]
    public async Task<IActionResult> AddNote(Guid studentId, [FromBody] CreateTeacherStudentNoteDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            var note = await _studentService.AddStudentNoteAsync(studentId, dto, cancellationToken);
            return Ok(note);
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }
}
