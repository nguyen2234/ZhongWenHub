using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Exams;
using ZhongWenHub.Business.Exams.DTOs;
using ZhongWenHub.Data.Constants;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/exams")]
public class ExamsController : BaseApiController
{
    private readonly IExamService _examService;

    public ExamsController(IExamService examService)
    {
        _examService = examService;
    }

    private bool IsStaff()
    {
        return User.IsInRole(RoleConstants.Admin)
            || User.IsInRole(RoleConstants.ContentManager);
    }

    private Guid? GetCurrentUserId()
    {
        var idStr = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst("sub")?.Value;
        return Guid.TryParse(idStr, out var id) ? id : null;
    }

    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType(typeof(PagedResponse<ExamDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetExams(
        [FromQuery] int? hskLevel,
        [FromQuery] string? examType,
        [FromQuery] string? status,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var publishedOnly = !IsStaff();
        var result = await _examService.GetExamsAsync(
            hskLevel, examType, status, search, page, pageSize, publishedOnly, cancellationToken);
        return Ok(result);
    }

    [HttpGet("stats")]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    [ProducesResponseType(typeof(ExamStatsDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetStats(CancellationToken cancellationToken = default)
    {
        var stats = await _examService.GetExamStatsAsync(cancellationToken);
        return Ok(stats);
    }

    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ExamDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetExamById(Guid id, CancellationToken cancellationToken = default)
    {
        var publishedOnly = !IsStaff();
        var exam = await _examService.GetExamByIdAsync(id, publishedOnly, cancellationToken);
        if (exam == null)
        {
            return NotFound(new { message = $"Không tìm thấy đề thi với ID {id}." });
        }
        return Ok(exam);
    }

    [HttpPost]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    [ProducesResponseType(typeof(ExamDetailDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> CreateExam([FromBody] CreateExamDto dto, CancellationToken cancellationToken = default)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        try
        {
            var created = await _examService.CreateExamAsync(dto, GetCurrentUserId(), cancellationToken);
            return CreatedAtAction(nameof(GetExamById), new { id = created.Id }, created);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPut("{id:guid}")]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    [ProducesResponseType(typeof(ExamDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UpdateExam(Guid id, [FromBody] UpdateExamDto dto, CancellationToken cancellationToken = default)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        try
        {
            var updated = await _examService.UpdateExamAsync(id, dto, GetCurrentUserId(), cancellationToken);
            if (updated == null)
            {
                return NotFound(new { message = $"Không tìm thấy đề thi với ID {id}." });
            }
            return Ok(updated);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPut("{id:guid}/questions")]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    [ProducesResponseType(typeof(ExamDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SetExamQuestions(
        Guid id,
        [FromBody] SetExamQuestionsDto dto,
        CancellationToken cancellationToken = default)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        try
        {
            var updated = await _examService.SetExamQuestionsAsync(id, dto, GetCurrentUserId(), cancellationToken);
            if (updated == null)
            {
                return NotFound(new { message = $"Không tìm thấy đề thi với ID {id}." });
            }
            return Ok(updated);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("{id:guid}/review")]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    [ProducesResponseType(typeof(ExamDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ReviewExam(Guid id, [FromBody] ReviewExamDto dto, CancellationToken cancellationToken = default)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        try
        {
            var updated = await _examService.ReviewExamAsync(id, dto, GetCurrentUserId(), cancellationToken);
            if (updated == null)
            {
                return NotFound(new { message = $"Không tìm thấy đề thi với ID {id}." });
            }
            return Ok(updated);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("{id:guid}")]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteExam(Guid id, CancellationToken cancellationToken = default)
    {
        try
        {
            var deleted = await _examService.DeleteExamAsync(id, cancellationToken);
            if (!deleted)
            {
                return NotFound(new { message = $"Không tìm thấy đề thi với ID {id}." });
            }
            return NoContent();
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("{id:guid}/attempts/start")]
    [Authorize]
    [ProducesResponseType(typeof(StudentExamAttemptDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> StartOrResumeAttempt(Guid id, CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        try
        {
            var attempt = await _examService.StartOrResumeAttemptAsync(id, userId.Value, cancellationToken);
            return Ok(attempt);
        }
        catch (AITutorException ex)
        {
            return ProblemDetailsResult(ex.StatusCode, ex.Title, ex.Message);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("attempts/my")]
    [Authorize]
    [ProducesResponseType(typeof(PagedResponse<StudentExamHistoryItemDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetMyAttempts(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        var result = await _examService.GetMyAttemptsAsync(userId.Value, page, pageSize, cancellationToken);
        return Ok(result);
    }

    [HttpGet("attempts/{attemptId:guid}")]
    [Authorize]
    [ProducesResponseType(typeof(StudentExamAttemptDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> GetAttempt(Guid attemptId, CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        try
        {
            var attempt = await _examService.GetAttemptAsync(attemptId, userId.Value, cancellationToken);
            if (attempt == null) return NotFound(new { message = "Không tìm thấy lượt thi." });
            return Ok(attempt);
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpPut("attempts/{attemptId:guid}/answers")]
    [Authorize]
    [ProducesResponseType(typeof(SaveExamAnswersResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> SaveAttemptAnswers(
        Guid attemptId,
        [FromBody] SaveExamAnswersRequestDto dto,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();
        if (!ModelState.IsValid) return BadRequest(ModelState);

        try
        {
            var saved = await _examService.SaveAttemptAnswersAsync(attemptId, userId.Value, dto, cancellationToken);
            return Ok(saved);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpPost("attempts/{attemptId:guid}/submit")]
    [Authorize]
    [ProducesResponseType(typeof(StudentExamResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> SubmitAttempt(
        Guid attemptId,
        [FromBody] SubmitExamAttemptRequestDto? dto,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        try
        {
            var result = await _examService.SubmitAttemptAsync(attemptId, userId.Value, dto, cancellationToken);
            return Ok(result);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpGet("attempts/{attemptId:guid}/result")]
    [Authorize]
    [ProducesResponseType(typeof(StudentExamResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> GetAttemptResult(Guid attemptId, CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        try
        {
            var result = await _examService.GetAttemptResultAsync(attemptId, userId.Value, cancellationToken);
            if (result == null) return NotFound(new { message = "Không tìm thấy kết quả lượt thi." });
            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { message = ex.Message });
        }
    }

    [HttpGet("attempts/{attemptId:guid}/questions/{questionId:guid}/audio")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status302Found)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetAttemptQuestionAudio(
        Guid attemptId,
        Guid questionId,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return Unauthorized();

        var audioUrl = await _examService.GetAuthorizedAttemptQuestionAudioUrlAsync(attemptId, questionId, userId.Value, cancellationToken);
        if (string.IsNullOrWhiteSpace(audioUrl))
        {
            return NotFound(new { message = "Câu hỏi này chưa có tệp âm thanh nghe." });
        }

        if (Uri.TryCreate(audioUrl, UriKind.Absolute, out var absoluteUri)
            && (absoluteUri.Scheme == Uri.UriSchemeHttp || absoluteUri.Scheme == Uri.UriSchemeHttps))
        {
            return Redirect(absoluteUri.ToString());
        }

        var wwwroot = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot");
        var relative = audioUrl.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
        var fullPath = Path.GetFullPath(Path.Combine(wwwroot, relative));
        if (!fullPath.StartsWith(Path.GetFullPath(wwwroot), StringComparison.OrdinalIgnoreCase) || !System.IO.File.Exists(fullPath))
        {
            return NotFound(new { message = "Tệp âm thanh không tồn tại trên máy chủ." });
        }

        var ext = Path.GetExtension(fullPath).ToLowerInvariant();
        var contentType = ext switch
        {
            ".mp3" => "audio/mpeg",
            ".wav" => "audio/wav",
            ".ogg" => "audio/ogg",
            ".m4a" => "audio/mp4",
            _ => "application/octet-stream",
        };
        return PhysicalFile(fullPath, contentType, enableRangeProcessing: true);
    }
}

