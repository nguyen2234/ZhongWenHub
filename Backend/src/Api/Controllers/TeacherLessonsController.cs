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
[Route("api/v1/teacher/lessons")]
[Authorize(Policy = PolicyConstants.TeacherAccess)]
public class TeacherLessonsController : BaseApiController
{
    private readonly ITeacherLessonService _lessonService;

    public TeacherLessonsController(ITeacherLessonService lessonService)
    {
        _lessonService = lessonService;
    }

    [HttpGet]
    public async Task<IActionResult> GetLessons([FromQuery] TeacherLessonFilterDto filter, CancellationToken cancellationToken = default)
    {
        return Ok(await _lessonService.GetLessonsAsync(filter, cancellationToken));
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetLessonById(Guid id, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _lessonService.GetLessonByIdAsync(id, cancellationToken));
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
    public async Task<IActionResult> CreateLesson([FromBody] SaveTeacherLessonDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            var created = await _lessonService.CreateLessonAsync(dto, cancellationToken);
            return Created($"/api/v1/teacher/lessons/{created.Id}", created);
        }
        catch (ArgumentException ex)
        {
            return ProblemDetailsResult(400, "Dữ liệu không hợp lệ", ex.Message);
        }
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> UpdateLesson(Guid id, [FromBody] SaveTeacherLessonDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _lessonService.UpdateLessonAsync(id, dto, cancellationToken));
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

    [HttpPost("{id:guid}/status")]
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] UpdateLessonStatusRequest request, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _lessonService.UpdateStatusAsync(id, request.Status, cancellationToken));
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
            return ProblemDetailsResult(400, "Trạng thái không hợp lệ", ex.Message);
        }
    }

    [HttpPost("{id:guid}/duplicate")]
    public async Task<IActionResult> DuplicateLesson(Guid id, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _lessonService.DuplicateLessonAsync(id, cancellationToken));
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

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteOrArchiveLesson(Guid id, CancellationToken cancellationToken = default)
    {
        try
        {
            await _lessonService.DeleteOrArchiveLessonAsync(id, cancellationToken);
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

    [HttpPost("ai-generate")]
    public async Task<IActionResult> GenerateWithAI([FromBody] GenerateAILessonRequestDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _lessonService.GenerateLessonWithAIAsync(dto, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return ProblemDetailsResult(502, "Lỗi AI Provider", ex.Message);
        }
        catch (ArgumentException ex)
        {
            return ProblemDetailsResult(422, "Dữ liệu AI trả về không hợp lệ", ex.Message);
        }
    }

    [HttpPost("ai-regenerate-section")]
    public async Task<IActionResult> RegenerateSectionWithAI([FromBody] RegenerateLessonSectionRequestDto dto, CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _lessonService.RegenerateSectionWithAIAsync(dto, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return ProblemDetailsResult(502, "Lỗi AI Provider", ex.Message);
        }
        catch (ArgumentException ex)
        {
            return ProblemDetailsResult(422, "Dữ liệu AI trả về không hợp lệ", ex.Message);
        }
    }
}

public class UpdateLessonStatusRequest
{
    public string Status { get; set; } = "DRAFT";
}
