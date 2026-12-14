using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/teaching-packages")]
[Authorize]
public class StudentTeachingPackagesController : BaseApiController
{
    private readonly ITeachingPackageService _packageService;

    public StudentTeachingPackagesController(ITeachingPackageService packageService)
    {
        _packageService = packageService;
    }

    private Guid? GetCurrentUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : null;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> GetPublished(CancellationToken cancellationToken)
    {
        return Ok(await _packageService.GetPublishedPackagesAsync(cancellationToken));
    }

    [HttpGet("{packageId:guid}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetPublishedById(Guid packageId, CancellationToken cancellationToken)
    {
        return Ok(await _packageService.GetPublishedPackageByIdAsync(packageId, cancellationToken));
    }

    [HttpPost("{packageId:guid}/enroll")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    public async Task<IActionResult> Enroll(
        Guid packageId,
        [FromBody] EnrollPackageRequestDto? dto,
        CancellationToken cancellationToken)
    {
        var studentId = GetCurrentUserId();
        if (!studentId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập để đăng ký gói dạy học.");
        var result = await _packageService.EnrollAsync(packageId, studentId.Value, dto ?? new EnrollPackageRequestDto(), cancellationToken);
        return Ok(result);
    }

    [HttpGet("my-enrollments")]
    [Authorize(Policy = PolicyConstants.StudentAccess)]
    public async Task<IActionResult> GetMyEnrollments(CancellationToken cancellationToken)
    {
        var studentId = GetCurrentUserId();
        if (!studentId.HasValue) return ProblemDetailsResult(401, "Chưa xác thực", "Vui lòng đăng nhập.");
        return Ok(await _packageService.GetMyEnrollmentsAsync(studentId.Value, cancellationToken));
    }
}
