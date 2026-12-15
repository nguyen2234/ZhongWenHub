using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Support;
using ZhongWenHub.Data.Constants;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/support/tickets")]
[Authorize]
public class SupportTicketsController : BaseApiController
{
    private readonly ISupportTicketService _supportTicketService;

    public SupportTicketsController(ISupportTicketService supportTicketService)
    {
        _supportTicketService = supportTicketService;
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

    private bool IsSupportOrAdmin() => User.IsInRole(RoleConstants.Admin);

    private string GetCurrentActorRole() =>
        User.IsInRole(RoleConstants.Admin) ? RoleConstants.Admin
        : User.IsInRole(RoleConstants.Teacher) ? RoleConstants.Teacher
        : User.IsInRole(RoleConstants.ContentManager) ? RoleConstants.ContentManager
        : RoleConstants.Student;

    [HttpPost]
    public async Task<IActionResult> CreateTicket([FromBody] CreateSupportTicketDto dto, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        var created = await _supportTicketService.CreateTicketAsync(userId.Value, dto, cancellationToken);
        return Created($"/api/v1/support/tickets/{created.Id}", created);
    }

    [HttpGet("me")]
    public async Task<IActionResult> GetMyTickets(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _supportTicketService.GetMyTicketsAsync(userId.Value, cancellationToken));
    }

    [HttpGet]
    [Authorize(Roles = RoleConstants.Admin)]
    public async Task<IActionResult> GetAllTickets(
        [FromQuery] string? status = null,
        [FromQuery] string? priority = null,
        [FromQuery] string? category = null,
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        return Ok(await _supportTicketService.GetAllTicketsAsync(status, priority, category, search, cancellationToken));
    }

    [HttpGet("query")]
    [Authorize(Roles = RoleConstants.Admin)]
    public async Task<IActionResult> QueryTickets(
        [FromQuery] SupportTicketQueryDto query,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _supportTicketService.QueryTicketsAsync(query, userId.Value, cancellationToken));
    }

    [HttpGet("metrics")]
    [Authorize(Roles = RoleConstants.Admin)]
    public async Task<IActionResult> GetMetrics(CancellationToken cancellationToken)
    {
        return Ok(await _supportTicketService.GetMetricsAsync(cancellationToken));
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetTicketById(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        try
        {
            return Ok(await _supportTicketService.GetTicketByIdAsync(id, userId.Value, IsSupportOrAdmin(), cancellationToken));
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }

    [HttpPatch("{id:guid}/status")]
    [Authorize(Roles = RoleConstants.Admin)]
    public async Task<IActionResult> UpdateStatus(Guid id, [FromBody] UpdateTicketStatusDto dto, CancellationToken cancellationToken)
    {
        return Ok(await _supportTicketService.UpdateStatusAsync(id, GetCurrentActorName(), dto, cancellationToken));
    }

    [HttpPost("{id:guid}/notes")]
    [Authorize(Roles = RoleConstants.Admin)]
    public async Task<IActionResult> AddNote(Guid id, [FromBody] AddTicketNoteDto dto, CancellationToken cancellationToken)
    {
        var role = RoleConstants.Admin;
        return Ok(await _supportTicketService.AddNoteAsync(id, GetCurrentActorName(), role, dto, cancellationToken));
    }

    [HttpPost("{id:guid}/replies")]
    public async Task<IActionResult> ReplyAsOwner(Guid id, [FromBody] AddTicketNoteDto dto, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        try
        {
            return Ok(await _supportTicketService.ReplyAsOwnerAsync(id, userId.Value, GetCurrentActorName(), GetCurrentActorRole(), dto, cancellationToken));
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }

    [HttpPatch("{id:guid}/assign")]
    [Authorize(Roles = RoleConstants.Admin)]
    public async Task<IActionResult> AssignTicket(Guid id, [FromBody] AssignTicketDto dto, CancellationToken cancellationToken)
    {
        return Ok(await _supportTicketService.AssignTicketAsync(id, GetCurrentActorName(), dto, cancellationToken));
    }

    [HttpPost("{id:guid}/claim")]
    [Authorize(Roles = RoleConstants.Admin)]
    public async Task<IActionResult> ClaimTicket(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        try
        {
            return Ok(await _supportTicketService.ClaimTicketAsync(id, userId.Value, GetCurrentActorName(), cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return ProblemDetailsResult(409, "Xung đột tiếp nhận", ex.Message);
        }
    }

    [HttpPost("{id:guid}/escalate")]
    [Authorize(Roles = RoleConstants.Admin)]
    public async Task<IActionResult> EscalateTicket(Guid id, [FromBody] EscalateTicketDto dto, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _supportTicketService.EscalateTicketAsync(id, userId.Value, GetCurrentActorName(), dto, cancellationToken));
    }

    [HttpPost("{id:guid}/resolution-response")]
    public async Task<IActionResult> RespondToResolution(Guid id, [FromBody] CustomerResolutionResponseDto dto, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        try
        {
            return Ok(await _supportTicketService.RespondToResolutionAsync(id, userId.Value, GetCurrentActorName(), GetCurrentActorRole(), dto, cancellationToken));
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }

    [HttpPost("{id:guid}/attachments")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    public async Task<IActionResult> UploadAttachment(Guid id, IFormFile? file, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        if (file == null || file.Length == 0)
        {
            return ProblemDetailsResult(400, "Tệp không hợp lệ", "Vui lòng chọn tệp đính kèm.");
        }

        await using var ms = new MemoryStream();
        await file.CopyToAsync(ms, cancellationToken);

        try
        {
            return Ok(await _supportTicketService.AddAttachmentAsync(
                id, userId.Value, IsSupportOrAdmin(), GetCurrentActorName(), GetCurrentActorRole(),
                file.FileName, file.ContentType, ms.ToArray(), cancellationToken));
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }

    [HttpGet("{id:guid}/attachments/{attachmentId}")]
    public async Task<IActionResult> DownloadAttachment(Guid id, string attachmentId, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        try
        {
            var file = await _supportTicketService.GetAttachmentAsync(
                id, attachmentId, userId.Value, GetCurrentActorName(), IsSupportOrAdmin(), cancellationToken, GetCurrentActorRole());
            return File(file.Content, file.ContentType, file.FileName);
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }

    [HttpGet("escalated/content-manager")]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    public async Task<IActionResult> GetContentManagerEscalations(
        [FromQuery] string? status = null,
        [FromQuery] string? priority = null,
        [FromQuery] string? search = null,
        CancellationToken cancellationToken = default)
    {
        return Ok(await _supportTicketService.GetEscalatedTicketsForRoleAsync(
            RoleConstants.ContentManager, status, priority, search, cancellationToken));
    }

    [HttpPost("escalated/content-manager/{id:guid}/claim")]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    public async Task<IActionResult> ClaimContentManagerEscalation(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        try
        {
            return Ok(await _supportTicketService.ClaimEscalatedTicketAsync(
                id, RoleConstants.ContentManager, userId.Value, GetCurrentActorName(), cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return ProblemDetailsResult(404, "Không tìm thấy", ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return ProblemDetailsResult(409, "Xung đột", ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }

    [HttpPost("escalated/content-manager/{id:guid}/resolve")]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    public async Task<IActionResult> ResolveContentManagerEscalation(
        Guid id,
        [FromBody] ContentIssueActionDto dto,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        try
        {
            return Ok(await _supportTicketService.ResolveEscalatedTicketAsync(
                id,
                RoleConstants.ContentManager,
                userId.Value,
                GetCurrentActorName(),
                dto.ResolutionNotes ?? string.Empty,
                dto.FeedbackToSupport ?? string.Empty,
                cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return ProblemDetailsResult(404, "Không tìm thấy", ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return ProblemDetailsResult(409, "Xung đột", ex.Message);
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

    [HttpPost("escalated/content-manager/{id:guid}/reopen")]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    public async Task<IActionResult> ReopenContentManagerEscalation(
        Guid id,
        [FromBody] ContentIssueActionDto? dto,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        try
        {
            return Ok(await _supportTicketService.UpdateEscalatedTicketStatusAsync(
                id, RoleConstants.ContentManager, userId.Value, GetCurrentActorName(), "REOPENED", dto?.Reason, cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return ProblemDetailsResult(404, "Không tìm thấy", ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return ProblemDetailsResult(409, "Xung đột", ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }

    [HttpPost("escalated/content-manager/{id:guid}/close")]
    [Authorize(Policy = PolicyConstants.ContentManagementAccess)]
    public async Task<IActionResult> CloseContentManagerEscalation(Guid id, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (!userId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        try
        {
            return Ok(await _supportTicketService.UpdateEscalatedTicketStatusAsync(
                id, RoleConstants.ContentManager, userId.Value, GetCurrentActorName(), "CLOSED", null, cancellationToken));
        }
        catch (KeyNotFoundException ex)
        {
            return ProblemDetailsResult(404, "Không tìm thấy", ex.Message);
        }
        catch (InvalidOperationException ex)
        {
            return ProblemDetailsResult(409, "Xung đột", ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            return ProblemDetailsResult(403, "Không có quyền", ex.Message);
        }
    }
}
