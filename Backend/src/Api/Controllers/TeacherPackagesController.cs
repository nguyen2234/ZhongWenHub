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
        return Ok(await _packageService.UpdatePackageAsync(packageId, teacherId.Value, dto, cancellationToken));
    }

    [HttpPost("{packageId:guid}/submit-approval")]
    public async Task<IActionResult> SubmitForApproval(Guid packageId, CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        return Ok(await _packageService.SubmitForApprovalAsync(packageId, teacherId.Value, cancellationToken));
    }

    [HttpPost("{packageId:guid}/publish")]
    public async Task<IActionResult> Publish(Guid packageId, CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        return Ok(await _packageService.PublishPackageAsync(packageId, teacherId.Value, cancellationToken));
    }

    [HttpPost("{packageId:guid}/archive")]
    public async Task<IActionResult> Archive(Guid packageId, CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        return Ok(await _packageService.ArchivePackageAsync(packageId, teacherId.Value, cancellationToken));
    }

    [HttpPost("{packageId:guid}/apply/{classId:guid}")]
    public async Task<IActionResult> ApplyToClass(
        Guid packageId,
        Guid classId,
        [FromBody] ApplyTeachingPackageDto? dto,
        CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        var result = await _packageService.ApplyToClassAsync(packageId, classId, teacherId.Value, dto ?? new ApplyTeachingPackageDto(), cancellationToken);
        return Ok(result);
    }

    [HttpGet("enrollments")]
    public async Task<IActionResult> GetTeacherEnrollments(CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        return Ok(await _packageService.GetTeacherEnrollmentsAsync(teacherId.Value, cancellationToken));
    }

    [HttpPost("enrollments/{enrollmentId:guid}/approve")]
    public async Task<IActionResult> ApproveEnrollment(
        Guid enrollmentId,
        [FromBody] ReviewPackageEnrollmentDto? dto,
        CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        return Ok(await _packageService.ApproveEnrollmentAsync(enrollmentId, teacherId.Value, dto ?? new ReviewPackageEnrollmentDto(), cancellationToken));
    }

    [HttpPost("enrollments/{enrollmentId:guid}/reject")]
    public async Task<IActionResult> RejectEnrollment(
        Guid enrollmentId,
        [FromBody] ReviewPackageEnrollmentDto? dto,
        CancellationToken cancellationToken)
    {
        var teacherId = GetCurrentUserId();
        if (!teacherId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Không xác định được giảng viên.");
        return Ok(await _packageService.RejectEnrollmentAsync(enrollmentId, teacherId.Value, dto ?? new ReviewPackageEnrollmentDto(), cancellationToken));
    }
}
