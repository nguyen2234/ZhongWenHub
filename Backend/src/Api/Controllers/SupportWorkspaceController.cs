using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Support;
using ZhongWenHub.Data.Constants;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/support")]
[Authorize]
public class SupportWorkspaceController : BaseApiController
{
    private readonly ISupportTicketService _ticketService;
    private readonly ISupportWorkspaceService _workspaceService;

    public SupportWorkspaceController(
        ISupportTicketService ticketService,
        ISupportWorkspaceService workspaceService)
    {
        _ticketService = ticketService;
        _workspaceService = workspaceService;
    }

    private Guid? GetCurrentUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    private string GetCurrentActorName() =>
        User.FindFirstValue("displayName")
        ?? User.FindFirstValue(ClaimTypes.Name)
        ?? User.Identity?.Name
        ?? "Support Staff";

    private bool IsSupportOrAdmin() =>
        User.IsInRole(RoleConstants.Support) || User.IsInRole(RoleConstants.Admin);

    [HttpGet("inbox")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> GetInbox(
        [FromQuery] string? filter = null,
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _ticketService.GetInboxThreadsAsync(userId.Value, filter, search, cancellationToken));
    }

    [HttpGet("analytics")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> GetAnalytics(
        [FromQuery] DateTime? fromDate = null,
        [FromQuery] DateTime? toDate = null,
        [FromQuery] string scope = "all",
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        var isAdmin = User.IsInRole(RoleConstants.Admin);
        return Ok(await _ticketService.GetAnalyticsAsync(userId.Value, isAdmin, fromDate, toDate, scope, cancellationToken));
    }

    [HttpGet("users")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> SearchUsers([FromQuery] string? search = null, CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _workspaceService.SearchUsersAsync(userId.Value, GetCurrentActorName(), search, cancellationToken));
    }

    [HttpGet("users/{id:guid}")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> GetUserDetail(Guid id, CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _workspaceService.GetUserDetailAsync(userId.Value, GetCurrentActorName(), id, cancellationToken));
    }

    [HttpGet("knowledge-base")]
    public async Task<IActionResult> GetKnowledgeBase(
        [FromQuery] string? category = null,
        [FromQuery] string? search = null,
        [FromQuery] bool includeUnpublished = false,
        CancellationToken cancellationToken = default)
    {
        var allowUnpublished = includeUnpublished && IsSupportOrAdmin();
        return Ok(await _workspaceService.GetKnowledgeArticlesAsync(category, search, allowUnpublished, cancellationToken));
    }

    [HttpPost("knowledge-base")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> CreateKnowledgeArticle([FromBody] UpsertKnowledgeArticleDto dto, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        var canPublish = User.IsInRole(RoleConstants.Admin) || User.IsInRole(RoleConstants.Support);
        return Ok(await _workspaceService.UpsertKnowledgeArticleAsync(null, userId.Value, GetCurrentActorName(), canPublish, dto, cancellationToken));
    }

    [HttpPut("knowledge-base/{id:guid}")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> UpdateKnowledgeArticle(Guid id, [FromBody] UpsertKnowledgeArticleDto dto, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        var canPublish = User.IsInRole(RoleConstants.Admin) || User.IsInRole(RoleConstants.Support);
        return Ok(await _workspaceService.UpsertKnowledgeArticleAsync(id, userId.Value, GetCurrentActorName(), canPublish, dto, cancellationToken));
    }

    [HttpPatch("knowledge-base/{id:guid}/publish")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> SetArticlePublished(Guid id, [FromQuery] bool isPublished = true, CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _workspaceService.SetArticlePublishedAsync(id, userId.Value, GetCurrentActorName(), isPublished, cancellationToken));
    }

    [HttpGet("templates")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> GetTemplates(
        [FromQuery] string? category = null,
        [FromQuery] string? search = null,
        [FromQuery] bool includeInactive = false,
        CancellationToken cancellationToken = default)
    {
        return Ok(await _workspaceService.GetResponseTemplatesAsync(category, search, includeInactive, cancellationToken));
    }

    [HttpPost("templates")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> CreateTemplate([FromBody] UpsertResponseTemplateDto dto, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _workspaceService.UpsertResponseTemplateAsync(null, userId.Value, GetCurrentActorName(), dto, cancellationToken));
    }

    [HttpPut("templates/{id:guid}")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> UpdateTemplate(Guid id, [FromBody] UpsertResponseTemplateDto dto, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _workspaceService.UpsertResponseTemplateAsync(id, userId.Value, GetCurrentActorName(), dto, cancellationToken));
    }

    [HttpPost("tickets/{id:guid}/ai-assist")]
    [Authorize(Policy = PolicyConstants.SupportAccess)]
    public async Task<IActionResult> GenerateTicketAssistance(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _workspaceService.GenerateTicketAssistanceAsync(id, userId.Value, cancellationToken));
    }
}
