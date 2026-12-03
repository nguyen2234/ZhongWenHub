using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;

namespace ZhongWenHub.Business.Content.Excel;

public interface IContentExcelService
{
    byte[] GenerateTemplate(string module);

    Task<ExcelImportPreviewDto> PreviewImportAsync(
        string module,
        Stream fileStream,
        string? fileName,
        string? contentType,
        long fileLength,
        string duplicateStrategy,
        Guid actorUserId,
        CancellationToken cancellationToken = default);

    Task<ExcelImportCommitResultDto> ConfirmImportAsync(
        string module,
        ConfirmExcelImportDto dto,
        Guid actorUserId,
        CancellationToken cancellationToken = default);

    Task<byte[]> ExportModuleAsync(
        string module,
        ContentExcelExportFilterDto filter,
        CancellationToken cancellationToken = default);
}
