using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using ClosedXML.Excel;

namespace ZhongWenHub.Business.Content.Excel;

public static class ExcelWorkbookSecurity
{
    public const long MaxFileSizeBytes = 10 * 1024 * 1024; // 10 MB
    public const int MaxWorksheets = 5;
    public const int MaxRows = 5000;
    public const int MaxColumns = 50;

    private static readonly HashSet<string> AllowedMimeTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/octet-stream",
        "application/zip"
    };

    public static void ValidateFileMetadata(string? fileName, string? contentType, long length)
    {
        if (length <= 0)
        {
            throw new ArgumentException("Tệp Excel rỗng hoặc không có dữ liệu.");
        }

        if (length > MaxFileSizeBytes)
        {
            throw new ArgumentException($"Dung lượng tệp Excel vượt quá giới hạn cho phép ({MaxFileSizeBytes / (1024 * 1024)} MB).");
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

    public static MemoryStream ValidateAndBufferXlsxStream(Stream input)
    {
        var ms = new MemoryStream();
        input.CopyTo(ms);
        if (ms.Length < 4 || ms.Length > MaxFileSizeBytes)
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
        return ms;
    }

    public static XLWorkbook OpenValidatedWorkbook(Stream validatedStream)
    {
        XLWorkbook wb;
        try
        {
            wb = new XLWorkbook(validatedStream);
        }
        catch (Exception ex)
        {
            throw new ArgumentException("Không thể đọc tệp Excel (.xlsx). Tệp có thể bị hỏng hoặc sai cấu trúc.", ex);
        }

        if (wb.Worksheets.Count == 0 || wb.Worksheets.Count > MaxWorksheets)
        {
            wb.Dispose();
            throw new ArgumentException($"Số lượng sheet phải từ 1 đến {MaxWorksheets}.");
        }

        var ws = wb.Worksheets.First();
        var used = ws.RangeUsed();
        if (used == null)
        {
            wb.Dispose();
            throw new ArgumentException("Sheet dữ liệu đầu tiên không có dữ liệu.");
        }

        if (used.RowCount() > MaxRows || used.ColumnCount() > MaxColumns)
        {
            wb.Dispose();
            throw new ArgumentException($"Dữ liệu vượt quá giới hạn cho phép ({MaxRows} dòng, {MaxColumns} cột).");
        }

        return wb;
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
