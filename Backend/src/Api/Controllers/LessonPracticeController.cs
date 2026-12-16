using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Business.Users;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Authorize(Policy = PolicyConstants.StudentAccess)]
[Route("api/v1/content/lessons/{lessonId:guid}/practice-attempts")]
public sealed class LessonPracticeController(
    ILessonPracticeGradingService grading,
    ICurrentUserService currentUser) : ControllerBase
{
    [HttpPost("{exerciseId:guid}")]
    public async Task<ActionResult<LessonPracticeResult>> Submit(
        Guid lessonId, Guid exerciseId, [FromBody] LessonPracticeSubmission submission,
        CancellationToken cancellationToken)
    {
        if (currentUser.UserId is not Guid userId || userId == Guid.Empty) return Unauthorized();
        try
        {
            return Ok(await grading.SubmitAsync(userId, lessonId, exerciseId, submission, cancellationToken));
        }
        catch (KeyNotFoundException ex) { return NotFound(new { message = ex.Message }); }
        catch (ArgumentException ex) { return BadRequest(new { message = ex.Message }); }
        catch (InvalidOperationException ex) { return Conflict(new { message = ex.Message }); }
    }
}
