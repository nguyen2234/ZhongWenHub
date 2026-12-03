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
[Route("api/v1/teacher/curricula")]
[Authorize(Policy = PolicyConstants.TeacherAccess)]
public class TeacherCurriculaController : BaseApiController
{
    private readonly ITeacherCurriculumService _curriculumService;

    public TeacherCurriculaController(ITeacherCurriculumService curriculumService)
    {
        _curriculumService = curriculumService;
    }

    [HttpGet("system")]
    public async Task<IActionResult> GetSystemCurricula(CancellationToken cancellationToken = default)
        => Ok(await _curriculumService.GetSystemCurriculaAsync(cancellationToken));

    [HttpGet("system/{courseId:guid}")]
    public async Task<IActionResult> GetSystemCurriculumById(Guid courseId, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _curriculumService.GetSystemCurriculumByIdAsync(courseId, cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return ProblemDetailsResult(404, "Không tìm thấy", ex.Message);
        }
    }

    [HttpPost("system/{courseId:guid}/copy")]
    public async Task<IActionResult> CopySystemCurriculum(Guid courseId, CancellationToken cancellationToken = default)
    {
        try
        {
            var created = await _curriculumService.CopySystemCurriculumAsync(courseId, cancellationToken);
            return Created($"/api/v1/teacher/curricula/{created.Id}", created);
        }
        catch (KeyNotFoundException ex)
        {
            return ProblemDetailsResult(404, "Không tìm thấy", ex.Message);
        }
    }

    [HttpGet]
    public async Task<IActionResult> GetMyCurricula(CancellationToken cancellationToken = default)
        => Ok(await _curriculumService.GetMyCurriculaAsync(cancellationToken));

    [HttpGet("{curriculumId:guid}")]
    public async Task<IActionResult> GetMyCurriculumById(Guid curriculumId, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _curriculumService.GetMyCurriculumByIdAsync(curriculumId, cancellationToken));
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

    [HttpPost]
    public async Task<IActionResult> CreatePersonalCurriculum([FromBody] SaveTeacherCurriculumDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            var created = await _curriculumService.CreatePersonalCurriculumAsync(dto, cancellationToken);
            return Created($"/api/v1/teacher/curricula/{created.Id}", created);
        }
        catch (ArgumentException ex)
        {
            return ProblemDetailsResult(400, "Dữ liệu không hợp lệ", ex.Message);
        }
    }

    [HttpPut("{curriculumId:guid}")]
    public async Task<IActionResult> UpdatePersonalCurriculum(Guid curriculumId, [FromBody] SaveTeacherCurriculumDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _curriculumService.UpdatePersonalCurriculumAsync(curriculumId, dto, cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return ProblemDetailsResult(404, "Không tìm thấy", ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
        catch (ArgumentException ex)
        {
            return ProblemDetailsResult(400, "Dữ liệu không hợp lệ", ex.Message);
        }
    }

    [HttpPost("{curriculumId:guid}/lessons")]
    public async Task<IActionResult> AddLesson(Guid curriculumId, [FromBody] SaveTeacherCurriculumLessonDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _curriculumService.AddLessonAsync(curriculumId, dto, cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return ProblemDetailsResult(404, "Không tìm thấy", ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
        catch (ArgumentException ex)
        {
            return ProblemDetailsResult(400, "Dữ liệu không hợp lệ", ex.Message);
        }
    }

    [HttpPut("{curriculumId:guid}/lessons/{lessonId:guid}")]
    public async Task<IActionResult> UpdateLesson(Guid curriculumId, Guid lessonId, [FromBody] SaveTeacherCurriculumLessonDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _curriculumService.UpdateLessonAsync(curriculumId, lessonId, dto, cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return ProblemDetailsResult(404, "Không tìm thấy", ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
        catch (ArgumentException ex)
        {
            return ProblemDetailsResult(400, "Dữ liệu không hợp lệ", ex.Message);
        }
    }

    [HttpDelete("{curriculumId:guid}/lessons/{lessonId:guid}")]
    public async Task<IActionResult> DeleteLesson(Guid curriculumId, Guid lessonId, CancellationToken cancellationToken = default)
    {
        try
        {
            await _curriculumService.DeleteLessonAsync(curriculumId, lessonId, cancellationToken);
            return NoContent();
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
