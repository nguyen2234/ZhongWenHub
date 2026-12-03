using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Threading;
using ClosedXML.Excel;
using Xunit;
using ZhongWenHub.Business.Content.Excel;

namespace ZhongWenHub.UnitTests;

public class ExcelWorkbookSecurityTests
{
    private static byte[] BuildMinimalValidXlsx(Action<XLWorkbook>? configure = null)
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("Sheet1");
        ws.Cell(1, 1).Value = "Hanzi";
        ws.Cell(1, 2).Value = "Pinyin";
        ws.Cell(1, 3).Value = "MeaningVi";
        ws.Cell(2, 1).Value = "你好";
        ws.Cell(2, 2).Value = "nǐ hǎo";
        ws.Cell(2, 3).Value = "Xin chào";
        configure?.Invoke(wb);
        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    private static byte[] InjectZipEntry(byte[] xlsxBytes, string entryName, byte[] content, CompressionLevel level = CompressionLevel.Optimal)
    {
        using var ms = new MemoryStream();
        ms.Write(xlsxBytes, 0, xlsxBytes.Length);
        ms.Position = 0;
        using (var archive = new ZipArchive(ms, ZipArchiveMode.Update, leaveOpen: true))
        {
            var entry = archive.CreateEntry(entryName, level);
            using var es = entry.Open();
            es.Write(content, 0, content.Length);
        }

        return ms.ToArray();
    }

    [Fact]
    public void RF01_ValidUnicodeWorkbook_PassesSecurityAndPreservesText()
    {
        var bytes = BuildMinimalValidXlsx();
        ExcelWorkbookSecurity.ValidateFileMetadata("hsk1.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", bytes.Length);
        using var input = new MemoryStream(bytes);
        using var buffered = ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(input);
        using var wb = ExcelWorkbookSecurity.OpenValidatedWorkbook(buffered);

        var ws = wb.Worksheets.First();
        Assert.Equal("你好", ws.Cell(2, 1).GetString());
        Assert.Equal("nǐ hǎo", ws.Cell(2, 2).GetString());
        Assert.Equal("Xin chào", ws.Cell(2, 3).GetString());
    }

    [Theory]
    [InlineData(null, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 100)]
    [InlineData("vocab.csv", "text/csv", 100)]
    [InlineData("vocab.xls", "application/vnd.ms-excel", 100)]
    [InlineData("vocab.xlsx", "text/plain", 100)]
    [InlineData("vocab.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 0)]
    [InlineData("vocab.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ExcelWorkbookSecurity.MaxFileSizeBytes + 1)]
    public void RF01_InvalidMetadata_IsRejected(string? fileName, string? contentType, long length)
    {
        Assert.Throws<ArgumentException>(() =>
            ExcelWorkbookSecurity.ValidateFileMetadata(fileName, contentType, length));
    }

    [Fact]
    public void RF01_StreamExceedingCompressedLimit_IsRejectedWithoutFullBuffering()
    {
        var opts = ExcelWorkbookSecurity.DefaultOptions with { MaxFileSizeBytes = 512 };
        var payload = new byte[1024];
        payload[0] = 0x50;
        payload[1] = 0x4B;
        payload[2] = 0x03;
        payload[3] = 0x04;
        using var ms = new MemoryStream(payload);

        Assert.Throws<ArgumentException>(() => ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(ms, opts));
    }

    [Fact]
    public void RF01_SmallCompressedHighRatioZipBomb_IsRejectedBeforeClosedXml()
    {
        // 300 KB of repeated ASCII compresses to < 1 KB (ratio > 300x), small and safe for tests.
        var baseXlsx = BuildMinimalValidXlsx();
        var bombData = Encoding.ASCII.GetBytes(new string('A', 300 * 1024));
        var bombXlsx = InjectZipEntry(baseXlsx, "xl/junk.xml", bombData, CompressionLevel.SmallestSize);

        Assert.True(bombXlsx.Length < 50 * 1024, "Test fixture itself must stay tiny.");

        using var ms = new MemoryStream(bombXlsx);
        var ex = Assert.Throws<ArgumentException>(() => ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(ms));
        Assert.Contains("ZIP bomb", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void RF01_ExceedingTotalUncompressedLimit_IsRejected()
    {
        var baseXlsx = BuildMinimalValidXlsx();
        var opts = ExcelWorkbookSecurity.DefaultOptions with
        {
            MaxUncompressedEntryBytes = 50_000,
            MaxTotalUncompressedBytes = 10_000,
            MaxCompressionRatio = 1000
        };

        using var ms = new MemoryStream(baseXlsx);
        Assert.Throws<ArgumentException>(() => ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(ms, opts));
    }

    [Fact]
    public void RF01_ExceedingZipEntryLimit_IsRejected()
    {
        var baseXlsx = BuildMinimalValidXlsx();
        var opts = ExcelWorkbookSecurity.DefaultOptions with { MaxZipEntries = 3 };

        using var ms = new MemoryStream(baseXlsx);
        Assert.Throws<ArgumentException>(() => ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(ms, opts));
    }

    [Fact]
    public void RF01_MalformedOrMissingStructureXlsx_IsRejected()
    {
        using var notZip = new MemoryStream(Encoding.UTF8.GetBytes("PK\x03\x04corrupted-zip-body"));
        Assert.Throws<ArgumentException>(() => ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(notZip));

        // Valid ZIP but missing xl/workbook.xml and worksheets
        using var zipMs = new MemoryStream();
        using (var archive = new ZipArchive(zipMs, ZipArchiveMode.Create, leaveOpen: true))
        {
            var e = archive.CreateEntry("hello.txt");
            using var w = new StreamWriter(e.Open());
            w.Write("not an xlsx");
        }

        zipMs.Position = 0;
        Assert.Throws<ArgumentException>(() => ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(zipMs));
    }

    [Theory]
    [InlineData("xl/vbaProject.bin")]
    [InlineData("xl/externalLinks/externalLink1.xml")]
    [InlineData("xl/embeddings/oleObject1.bin")]
    [InlineData("xl/activeX/activeX1.xml")]
    [InlineData("../evil.xml")]
    public void RF01_ForbiddenParts_MacroExternalLinkEmbeddedTraversal_AreRejected(string entryPath)
    {
        var baseXlsx = BuildMinimalValidXlsx();
        var evil = InjectZipEntry(baseXlsx, entryPath, Encoding.UTF8.GetBytes("<dummy/>"));

        using var ms = new MemoryStream(evil);
        Assert.Throws<ArgumentException>(() => ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(ms));
    }

    [Fact]
    public void RF01_ExternalRelationshipInRels_IsRejected()
    {
        var baseXlsx = BuildMinimalValidXlsx();
        var rels = Encoding.UTF8.GetBytes("<Relationships><Relationship Id=\"rId9\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLinkPath\" Target=\"https://evil.example/payload.xlsx\" TargetMode=\"External\"/></Relationships>");
        var evil = InjectZipEntry(baseXlsx, "xl/_rels/extra.xml.rels", rels);

        using var ms = new MemoryStream(evil);
        Assert.Throws<ArgumentException>(() => ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(ms));
    }

    [Fact]
    public void RF01_FormulaCellsAndOversizedSecondarySheet_AreRejected()
    {
        var formulaXlsx = BuildMinimalValidXlsx(wb =>
        {
            wb.Worksheets.First().Cell(2, 4).FormulaA1 = "=1+1";
        });
        using (var ms = new MemoryStream(formulaXlsx))
        using (var buf = ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(ms))
        {
            Assert.Throws<ArgumentException>(() => ExcelWorkbookSecurity.OpenValidatedWorkbook(buf));
        }

        var bigSecondSheet = BuildMinimalValidXlsx(wb =>
        {
            var ws2 = wb.Worksheets.Add("Extra");
            ws2.Cell(12, 1).Value = "too-many-rows";
        });
        var opts = ExcelWorkbookSecurity.DefaultOptions with { MaxRows = 10 };
        using (var ms2 = new MemoryStream(bigSecondSheet))
        using (var buf2 = ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(ms2, opts))
        {
            Assert.Throws<ArgumentException>(() => ExcelWorkbookSecurity.OpenValidatedWorkbook(buf2, opts));
        }
    }

    [Fact]
    public void RF01_CancellationToken_AbortsValidation()
    {
        var bytes = BuildMinimalValidXlsx();
        using var cts = new CancellationTokenSource();
        cts.Cancel();
        using var ms = new MemoryStream(bytes);

        Assert.Throws<OperationCanceledException>(() =>
            ExcelWorkbookSecurity.ValidateAndBufferXlsxStream(ms, cancellationToken: cts.Token));
    }
}
