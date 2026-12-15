using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Admin;
using ZhongWenHub.Business.Admin.DTOs;
using ZhongWenHub.Data.Constants;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/content-manager/courses")]
[Authorize(Roles = RoleConstants.ContentManager)]
public sealed class ContentManagerCoursesController : BaseApiController
{
    private readonly IAdminOperationsService _operations;

    public ContentManagerCoursesController(IAdminOperationsService operations) => _operations = operations;

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken) =>
        Ok(await _operations.GetAdminTeachingPackagesAsync(cancellationToken));

    [HttpPost("{packageId:guid}/approve")]
    public async Task<IActionResult> Approve(Guid packageId, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub"), out var reviewerId))
            return Unauthorized(new { message = "Không xác định được Content Manager." });

        try
        {
            var result = await _operations.ApproveTeachingPackageAsync(packageId, reviewerId, cancellationToken);
            return result is null ? NotFound(new { message = "Không tìm thấy khóa học." }) : Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return ProblemDetailsResult(400, "Bad Request", ex.Message);
        }
    }

    [HttpPost("{packageId:guid}/reject")]
    public async Task<IActionResult> Reject(Guid packageId, [FromBody] RejectAdminTeachingPackageDto dto, CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub"), out var reviewerId))
            return Unauthorized(new { message = "Không xác định được Content Manager." });

        var result = await _operations.RejectTeachingPackageAsync(packageId, reviewerId, dto?.Reason ?? string.Empty, cancellationToken);
        return result is null ? NotFound(new { message = "Không tìm thấy khóa học." }) : Ok(result);
    }
}
