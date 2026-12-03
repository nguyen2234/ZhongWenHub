using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Threading;
using ClosedXML.Excel;

namespace ZhongWenHub.Business.Content.Excel;

public sealed record ExcelWorkbookSecurityOptions(
    long MaxFileSizeBytes = ExcelWorkbookSecurity.MaxFileSizeBytes,
    int MaxZipEntries = ExcelWorkbookSecurity.MaxZipEntries,
    long MaxUncompressedEntryBytes = ExcelWorkbookSecurity.MaxUncompressedEntryBytes,
    long MaxTotalUncompressedBytes = ExcelWorkbookSecurity.MaxTotalUncompressedBytes,
    double MaxCompressionRatio = ExcelWorkbookSecurity.MaxCompressionRatio,
    long CompressionRatioMinBytes = ExcelWorkbookSecurity.CompressionRatioMinBytes,
    int MaxWorksheets = ExcelWorkbookSecurity.MaxWorksheets,
    int MaxRows = ExcelWorkbookSecurity.MaxRows,
    int MaxColumns = ExcelWorkbookSecurity.MaxColumns,
    bool RejectFormulas = true);

public static class ExcelWorkbookSecurity
{
    public const long MaxFileSizeBytes = 10 * 1024 * 1024; // 10 MB
    public const int MaxZipEntries = 100;
    public const long MaxUncompressedEntryBytes = 15 * 1024 * 1024; // 15 MB
    public const long MaxTotalUncompressedBytes = 30 * 1024 * 1024; // 30 MB
    public const double MaxCompressionRatio = 100.0;
    public const long CompressionRatioMinBytes = 64 * 1024; // 64 KB
    public const int MaxWorksheets = 5;
    public const int MaxRows = 5000;
    public const int MaxColumns = 50;

    public static readonly ExcelWorkbookSecurityOptions DefaultOptions = new();

    private static readonly HashSet<string> AllowedMimeTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/octet-stream",
        "application/zip"
    };

    private static readonly string[] ForbiddenPathFragments =
    [
        "vbaproject",
        "vbadata",
        "macrosheets/",
        "externallinks/",
        "externallink",
        "embeddings/",
        "activex/",
        "oleobject",
        "ctrlprops/"
    ];

    public static void ValidateFileMetadata(string? fileName, string? contentType, long length, long maxFileSizeBytes = MaxFileSizeBytes)
    {
        if (length <= 0)
        {
            throw new ArgumentException("Tệp Excel rỗng hoặc không có dữ liệu.");
        }

        if (length > maxFileSizeBytes)
        {
            throw new ArgumentException($"Dung lượng tệp Excel vượt quá giới hạn cho phép ({maxFileSizeBytes / (1024 * 1024)} MB).");
        }

        if (string.IsNullOrWhiteSpace(fileName) || !fileName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("Chỉ chấp nhận tệp định dạng .xlsx.");
        }

        if (!string.IsNullOrWhiteSpace(contentType) && !AllowedMimeTypes.Contains(contentType))
        {
            throw new ArgumentException("MIME type của tệp không hợp lệ đối với định dạng .xlsx.");
        }
    }

    public static MemoryStream ValidateAndBufferXlsxStream(
        Stream input,
        ExcelWorkbookSecurityOptions? options = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(input);
        var opts = options ?? DefaultOptions;

        var ms = new MemoryStream();
        try
        {
            var buffer = new byte[8192];
            long totalRead = 0;
            int read;
            while ((read = input.Read(buffer, 0, buffer.Length)) > 0)
            {
                cancellationToken.ThrowIfCancellationRequested();
                totalRead += read;
                if (totalRead > opts.MaxFileSizeBytes)
                {
                    throw new ArgumentException($"Dung lượng tệp Excel vượt quá giới hạn cho phép ({opts.MaxFileSizeBytes / (1024 * 1024)} MB).");
                }

                ms.Write(buffer, 0, read);
            }

            if (ms.Length < 4)
            {
                throw new ArgumentException("Kích thước tệp .xlsx không hợp lệ.");
            }

            var buf = ms.GetBuffer();
            // ZIP / .xlsx magic signature: PK\x03\x04
            if (buf[0] != 0x50 || buf[1] != 0x4B || buf[2] != 0x03 || buf[3] != 0x04)
            {
                throw new ArgumentException("Chữ ký nhị phân của tệp không phải định dạng .xlsx hợp lệ.");
            }

            ms.Position = 0;
            ValidateXlsxArchive(ms, opts, cancellationToken);
            ms.Position = 0;
            return ms;
        }
        catch
        {
            ms.Dispose();
            throw;
        }
    }

    public static void ValidateXlsxArchive(
        Stream stream,
        ExcelWorkbookSecurityOptions? options = null,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(stream);
        var opts = options ?? DefaultOptions;

        if (!stream.CanSeek)
        {
            throw new ArgumentException("Luồng dữ liệu .xlsx không hợp lệ.");
        }

        stream.Position = 0;
        if (stream.Length < 4 || stream.Length > opts.MaxFileSizeBytes)
        {
            throw new ArgumentException("Kích thước tệp .xlsx không hợp lệ.");
        }

        Span<byte> magic = stackalloc byte[4];
        var magicRead = stream.Read(magic);
        if (magicRead < 4 || magic[0] != 0x50 || magic[1] != 0x4B || magic[2] != 0x03 || magic[3] != 0x04)
        {
            throw new ArgumentException("Chữ ký nhị phân của tệp không phải định dạng .xlsx hợp lệ.");
        }

        stream.Position = 0;
        ZipArchive archive;
        try
        {
            archive = new ZipArchive(stream, ZipArchiveMode.Read, leaveOpen: true);
        }
        catch (Exception ex) when (ex is InvalidDataException or ArgumentException)
        {
            throw new ArgumentException("Tệp .xlsx không phải cấu trúc ZIP hợp lệ hoặc bị hỏng.", ex);
        }

        using (archive)
        {
            int entryCount;
            try
            {
                entryCount = archive.Entries.Count;
            }
            catch (Exception ex) when (ex is InvalidDataException or OverflowException)
            {
                throw new ArgumentException("Tệp .xlsx có cấu trúc ZIP bị hỏng.", ex);
            }

            if (entryCount == 0 || entryCount > opts.MaxZipEntries)
            {
                throw new ArgumentException($"Số lượng thành phần trong tệp .xlsx không hợp lệ (tối đa {opts.MaxZipEntries}).");
            }

            bool hasContentTypes = false;
            bool hasWorkbookXml = false;
            bool hasWorksheetXml = false;
            long totalActualUncompressed = 0;
            var scratch = new byte[8192];

            foreach (var entry in archive.Entries)
            {
                cancellationToken.ThrowIfCancellationRequested();

                var rawName = entry.FullName ?? string.Empty;
                var normalized = rawName.Replace('\\', '/').TrimStart('/');
                if (rawName.StartsWith('/') || rawName.StartsWith('\\') || normalized.Contains("..", StringComparison.Ordinal))
                {
                    throw new ArgumentException("Tệp .xlsx chứa đường dẫn nội bộ không hợp lệ.");
                }

                var lower = normalized.ToLowerInvariant();
                if (string.IsNullOrEmpty(lower) || lower.EndsWith('/'))
                {
                    continue;
                }

                foreach (var forbidden in ForbiddenPathFragments)
                {
                    if (lower.Contains(forbidden, StringComparison.Ordinal))
                    {
                        throw new ArgumentException("Tệp .xlsx chứa thành phần không được phép (macro, liên kết ngoài hoặc đối tượng nhúng).");
                    }
                }

                if (lower.EndsWith(".bin", StringComparison.Ordinal) ||
                    lower.EndsWith(".exe", StringComparison.Ordinal) ||
                    lower.EndsWith(".dll", StringComparison.Ordinal))
                {
                    throw new ArgumentException("Tệp .xlsx chứa tệp nhị phân không được phép.");
                }

                if (lower == "[content_types].xml") hasContentTypes = true;
                else if (lower == "xl/workbook.xml") hasWorkbookXml = true;
                else if (lower.StartsWith("xl/worksheets/sheet", StringComparison.Ordinal) && lower.EndsWith(".xml", StringComparison.Ordinal)) hasWorksheetXml = true;

                // Fast-fail on declared metadata if absurdly large, but never trust it as the only check.
                if (entry.Length > opts.MaxUncompressedEntryBytes)
                {
                    throw new ArgumentException("Kích thước giải nén của một thành phần trong tệp .xlsx vượt quá giới hạn cho phép.");
                }

                long entryActualBytes = 0;
                bool inspectRels = lower.EndsWith(".rels", StringComparison.Ordinal);
                using var relsBuffer = inspectRels ? new MemoryStream() : null;

                try
                {
                    using var entryStream = entry.Open();
                    int read;
                    while ((read = entryStream.Read(scratch, 0, scratch.Length)) > 0)
                    {
                        cancellationToken.ThrowIfCancellationRequested();
                        entryActualBytes += read;
                        totalActualUncompressed += read;

                        if (entryActualBytes > opts.MaxUncompressedEntryBytes)
                        {
                            throw new ArgumentException("Kích thước giải nén thực tế của thành phần trong tệp .xlsx vượt quá giới hạn cho phép.");
                        }

                        if (totalActualUncompressed > opts.MaxTotalUncompressedBytes)
                        {
                            throw new ArgumentException("Tổng dung lượng giải nén của tệp .xlsx vượt quá giới hạn an toàn.");
                        }

                        if (relsBuffer != null)
                        {
                            relsBuffer.Write(scratch, 0, read);
                        }
                    }
                }
                catch (ArgumentException)
                {
                    throw;
                }
                catch (Exception ex) when (ex is InvalidDataException or IOException or NotSupportedException)
                {
                    throw new ArgumentException("Không thể giải nén thành phần bên trong tệp .xlsx. Tệp có thể bị hỏng.", ex);
                }

                if (entryActualBytes > opts.CompressionRatioMinBytes)
                {
                    var compressed = entry.CompressedLength;
                    if (compressed <= 0 || (double)entryActualBytes / compressed > opts.MaxCompressionRatio)
                    {
                        throw new ArgumentException("Tỷ lệ nén của tệp .xlsx bất thường (nghi ngờ ZIP bomb).");
                    }
                }

                if (relsBuffer != null)
                {
                    var relsText = Encoding.UTF8.GetString(relsBuffer.GetBuffer(), 0, (int)relsBuffer.Length);
                    if (relsText.Contains("TargetMode=\"External\"", StringComparison.OrdinalIgnoreCase) ||
                        relsText.Contains("TargetMode='External'", StringComparison.OrdinalIgnoreCase) ||
                        relsText.Contains("externalLink", StringComparison.OrdinalIgnoreCase))
                    {
                        throw new ArgumentException("Tệp .xlsx chứa liên kết ngoài (external link) không được phép.");
                    }
                }
            }

            if (!hasContentTypes || !hasWorkbookXml || !hasWorksheetXml)
            {
                throw new ArgumentException("Tệp .xlsx thiếu cấu trúc workbook hợp lệ.");
            }
        }

        stream.Position = 0;
    }

    public static XLWorkbook OpenValidatedWorkbook(
        Stream validatedStream,
        ExcelWorkbookSecurityOptions? options = null,
        CancellationToken cancellationToken = default)
    {
        var opts = options ?? DefaultOptions;
        ValidateXlsxArchive(validatedStream, opts, cancellationToken);

        XLWorkbook wb;
        try
        {
            wb = new XLWorkbook(validatedStream);
        }
        catch (Exception ex)
        {
            throw new ArgumentException("Không thể đọc tệp Excel (.xlsx). Tệp có thể bị hỏng hoặc sai cấu trúc.", ex);
        }

        try
        {
            if (wb.Worksheets.Count == 0 || wb.Worksheets.Count > opts.MaxWorksheets)
            {
                throw new ArgumentException($"Số lượng sheet phải từ 1 đến {opts.MaxWorksheets}.");
            }

            var firstUsed = wb.Worksheets.First().RangeUsed();
            if (firstUsed == null)
            {
                throw new ArgumentException("Sheet dữ liệu đầu tiên không có dữ liệu.");
            }

            foreach (var ws in wb.Worksheets)
            {
                cancellationToken.ThrowIfCancellationRequested();
                var used = ws.RangeUsed();
                if (used == null) continue;

                if (used.RowCount() > opts.MaxRows ||
                    used.ColumnCount() > opts.MaxColumns ||
                    used.LastRow().RowNumber() > opts.MaxRows ||
                    used.LastColumn().ColumnNumber() > opts.MaxColumns)
                {
                    throw new ArgumentException($"Dữ liệu tại sheet '{ws.Name}' vượt quá giới hạn cho phép ({opts.MaxRows} dòng, {opts.MaxColumns} cột).");
                }

                if (opts.RejectFormulas && used.CellsUsed(c => c.HasFormula).Any())
                {
                    throw new ArgumentException($"Sheet '{ws.Name}' chứa công thức Excel không được phép trong tệp import.");
                }
            }

            return wb;
        }
        catch
        {
            wb.Dispose();
            throw;
        }
    }

    public static string SanitizeForExcelExport(string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return string.Empty;
        }

        var first = value[0];
        if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r')
        {
            return "'" + value;
        }

        return value;
    }

    public static byte[] BuildWorkbookBytes(string sheetName, IReadOnlyList<string> headers, IEnumerable<IReadOnlyList<string?>> rows)
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add(sheetName);

        for (int c = 0; c < headers.Count; c++)
        {
            var cell = ws.Cell(1, c + 1);
            cell.Value = headers[c];
            cell.Style.Font.Bold = true;
            cell.Style.Fill.BackgroundColor = XLColor.FromHtml("#F7EDF0");
        }

        int rIdx = 2;
        foreach (var row in rows)
        {
            for (int c = 0; c < row.Count; c++)
            {
                ws.Cell(rIdx, c + 1).Value = SanitizeForExcelExport(row[c]);
            }
            rIdx++;
        }

        ws.Columns().AdjustToContents(1, 50);
        using var outMs = new MemoryStream();
        wb.SaveAs(outMs);
        return outMs.ToArray();
    }
}
