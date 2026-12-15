using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/teacher/packages")]
[Authorize(Policy = PolicyConstants.TeacherAccess)]
public class TeacherPackagesController : BaseApiController
{
    private readonly ITeachingPackageService _packageService;

    public TeacherPackagesController(ITeachingPackageService packageService)
    {
        _packageService = packageService;
    }

    private Guid? GetCurrentUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    [HttpGet]
    public async Task<IActionResult> GetMyPackages(CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        return Ok(await _packageService.GetMyPackagesAsync(teacherId.Value, cancellationToken));
    }

    [HttpGet("{packageId:guid}")]
    public async Task<IActionResult> GetById(Guid packageId, CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        return Ok(await _packageService.GetPackageByIdAsync(packageId, teacherId.Value, cancellationToken));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateTeachingPackageDto dto, CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        var created = await _packageService.CreatePackageAsync(teacherId.Value, dto, cancellationToken);
        return CreatedAtAction(nameof(GetById), new { packageId = created.Id }, created);
    }

    [HttpPut("{packageId:guid}")]
    public async Task<IActionResult> Update(Guid packageId, [FromBody] UpdateTeachingPackageDto dto, CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        try { return Ok(await _packageService.UpdatePackageAsync(packageId, teacherId.Value, dto, cancellationToken)); }
        catch (InvalidOperationException ex) { return ProblemDetailsResult(400, "Bad Request", ex.Message); }
        catch (UnauthorizedAccessException ex) { return ProblemDetailsResult(403, "Forbidden", ex.Message); }
    }

    [HttpPost("{packageId:guid}/submit-approval")]
    public async Task<IActionResult> SubmitForApproval(Guid packageId, CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        return Ok(await _packageService.SubmitForApprovalAsync(packageId, teacherId.Value, cancellationToken));
    }

    [HttpPost("{packageId:guid}/archive")]
    public async Task<IActionResult> Archive(Guid packageId, CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        try { return Ok(await _packageService.ArchivePackageAsync(packageId, teacherId.Value, cancellationToken)); }
        catch (InvalidOperationException ex) { return ProblemDetailsResult(400, "Bad Request", ex.Message); }
        catch (UnauthorizedAccessException ex) { return ProblemDetailsResult(403, "Forbidden", ex.Message); }
    }

}
