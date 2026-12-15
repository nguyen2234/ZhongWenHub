using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.AILearning.Services.Companion;
using ZhongWenHub.Business.Authorization;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/ai-companion")]
[Authorize(Policy = PolicyConstants.StudentAccess)]
public class AILearningCompanionController : BaseApiController
{
    private readonly IAILearningCompanionService _companionService;

    public AILearningCompanionController(IAILearningCompanionService companionService)
    {
        _companionService = companionService;
    }

    [HttpGet("recommendations")]
    [ProducesResponseType(typeof(LearningCompanionResponseDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetRecommendations(CancellationToken cancellationToken)
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!Guid.TryParse(raw, out var userId))
        {
            return Unauthorized();
        }

        return Ok(await _companionService.GetRecommendationsAsync(userId, cancellationToken));
    }
}
