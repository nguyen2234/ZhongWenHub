using System;
using System.Collections.Generic;

namespace ZhongWenHub.Business.Content.Excel;

public sealed class ExcelImportRowPreviewDto
{
    public int RowNumber { get; set; }
    public string Action { get; set; } = "CREATE"; // CREATE, UPDATE, SKIP, ERROR
    public string KeySummary { get; set; } = string.Empty;
    public List<string> Errors { get; set; } = new();
}

public sealed class ExcelImportPreviewDto
{
    public string Module { get; set; } = string.Empty;
    public string PreviewToken { get; set; } = string.Empty;
    public DateTime ExpiresAtUtc { get; set; }
    public string DuplicateStrategy { get; set; } = "SKIP";
    public int TotalRows { get; set; }
    public int CreateCount { get; set; }
    public int UpdateCount { get; set; }
    public int SkipCount { get; set; }
    public int ErrorCount { get; set; }
    public bool CanConfirm { get; set; }
    public string? ErrorWorkbookBase64 { get; set; }
    public List<ExcelImportRowPreviewDto> Rows { get; set; } = new();
}

public sealed class ConfirmExcelImportDto
{
    public string PreviewToken { get; set; } = string.Empty;
    public string? DuplicateStrategy { get; set; } // Optional; if supplied, must match preview's strategy (SKIP | UPDATE)
}

public sealed class ExcelImportCommitResultDto
{
    public string Module { get; set; } = string.Empty;
    public int CreatedCount { get; set; }
    public int UpdatedCount { get; set; }
    public int SkippedCount { get; set; }
    public string DefaultStatus { get; set; } = "DRAFT";
    public DateTime CommittedAtUtc { get; set; }
}

public sealed class ContentExcelExportFilterDto
{
    public int? HskLevel { get; set; }
    public string? ContentType { get; set; }
    public string? Status { get; set; }
    public string? Search { get; set; }
    public DateTime? From { get; set; }
    public DateTime? To { get; set; }
    public List<Guid>? SelectedIds { get; set; }
}
