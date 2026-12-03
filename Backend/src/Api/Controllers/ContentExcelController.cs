using System;
using System.Collections.Generic;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Content.Excel;

namespace ZhongWenHub.Api.Controllers;

[ApiController]
[Route("api/v1/content/excel")]
[Authorize(Policy = PolicyConstants.ContentManagementAccess)]
public class ContentExcelController : BaseApiController
{
    private const string XlsxContentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    private readonly IContentExcelService _excelService;

    public ContentExcelController(IContentExcelService excelService)
    {
        _excelService = excelService;
    }

    private Guid GetCurrentUserId()
    {
        var raw = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(raw, out var id) ? id : throw new UnauthorizedAccessException("Không xác định được người dùng.");
    }

    [HttpGet("{module}/template")]
    public IActionResult DownloadTemplate(string module)
    {
        try
        {
            var bytes = _excelService.GenerateTemplate(module);
            return File(bytes, XlsxContentType, $"{module}-template.xlsx");
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("{module}/preview")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(ExcelWorkbookSecurity.MaxFileSizeBytes)]
    public async Task<IActionResult> PreviewImport(
        string module,
        IFormFile file,
        [FromQuery] string duplicateStrategy = "SKIP",
        CancellationToken cancellationToken = default)
    {
        if (file == null) return BadRequest(new { message = "Vui lòng chọn tệp .xlsx." });
        try
        {
            await using var stream = file.OpenReadStream();
            var preview = await _excelService.PreviewImportAsync(
                module,
                stream,
                file.FileName,
                file.ContentType,
                file.Length,
                duplicateStrategy,
                GetCurrentUserId(),
                cancellationToken);
            return Ok(preview);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("{module}/confirm")]
    public async Task<IActionResult> ConfirmImport(
        string module,
        [FromBody] ConfirmExcelImportDto dto,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var res = await _excelService.ConfirmImportAsync(module, dto, GetCurrentUserId(), cancellationToken);
            return Ok(res);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (Exception ex) when (ex is ArgumentException || ex is InvalidOperationException)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpGet("{module}/export")]
    public async Task<IActionResult> ExportGet(
        string module,
        [FromQuery] int? hskLevel = null,
        [FromQuery] string? contentType = null,
        [FromQuery] string? status = null,
        [FromQuery] string? search = null,
        [FromQuery] DateTime? from = null,
        [FromQuery] DateTime? to = null,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var bytes = await _excelService.ExportModuleAsync(module, new ContentExcelExportFilterDto
            {
                HskLevel = hskLevel,
                ContentType = contentType,
                Status = status,
                Search = search,
                From = from,
                To = to
            }, cancellationToken);
            return File(bytes, XlsxContentType, $"{module}-export-{DateTime.UtcNow:yyyyMMdd}.xlsx");
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("{module}/export")]
    public async Task<IActionResult> ExportPost(
        string module,
        [FromBody] ContentExcelExportFilterDto? filter,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var bytes = await _excelService.ExportModuleAsync(module, filter ?? new ContentExcelExportFilterDto(), cancellationToken);
            return File(bytes, XlsxContentType, $"{module}-export-{DateTime.UtcNow:yyyyMMdd}.xlsx");
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
