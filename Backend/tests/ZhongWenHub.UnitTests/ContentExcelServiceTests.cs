using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using ClosedXML.Excel;
using Microsoft.EntityFrameworkCore;
using Xunit;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Business.Content.Excel;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class ContentExcelServiceTests
{
    private static ApplicationDbContext CreateDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"ContentExcelV2_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task CM05_Security_RejectsInvalidExtensionOrSignature_AndNeutralizesFormulaInjection()
    {
        await using var db = CreateDb();
        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();

        using var fakeStream = new MemoryStream(Encoding.UTF8.GetBytes("not-a-zip-file"));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            svc.PreviewImportAsync("vocabularies", fakeStream, "evil.csv", "text/csv", fakeStream.Length, "SKIP", actorId));

        fakeStream.Position = 0;
        await Assert.ThrowsAsync<ArgumentException>(() =>
            svc.PreviewImportAsync("vocabularies", fakeStream, "spoofed.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fakeStream.Length, "SKIP", actorId));

        db.Vocabularies.Add(new VocabularyEntity
        {
            Id = Guid.NewGuid(),
            Hanzi = "=CMD|'/C calc'!A0",
            Pinyin = "nǐ hǎo",
            MeaningVi = "+Xin chào",
            HskLevel = 1,
            Status = "PUBLISHED"
        });
        await db.SaveChangesAsync();

        var exported = await svc.ExportModuleAsync("vocabularies", new ContentExcelExportFilterDto());
        using var outMs = new MemoryStream(exported);
        using var wb = new XLWorkbook(outMs);
        var ws = wb.Worksheets.First();
        Assert.False(ws.Cell(2, 2).HasFormula);
        Assert.Equal(XLDataType.Text, ws.Cell(2, 2).DataType);
        Assert.False(ws.Cell(2, 5).HasFormula);
        Assert.Equal(XLDataType.Text, ws.Cell(2, 5).DataType);
    }

    [Fact]
    public async Task CM06_VocabAndGrammarAndLessons_PreviewConfirmReplayAndUnicodeWork()
    {
        await using var db = CreateDb();
        db.Courses.Add(new CourseEntity { Id = Guid.NewGuid(), Code = "HSK1", Title = "HSK 1", HskLevel = 1, Status = "PUBLISHED" });
        await db.SaveChangesAsync();

        var svc = new ContentExcelService(db, new ContentService(db));
        var actorId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();

        // 1. Vocabulary template -> preview -> confirm (DRAFT, Unicode)
        var tplBytes = svc.GenerateTemplate("vocabularies");
        using var tplMs = new MemoryStream(tplBytes);
        var preview = await svc.PreviewImportAsync(
            "vocabularies",
            tplMs,
            "vocab.xlsx",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            tplBytes.Length,
            "SKIP",
            actorId);

        Assert.True(preview.CanConfirm);
        Assert.Equal(1, preview.CreateCount);
        Assert.Empty(await db.Vocabularies.ToListAsync()); // Preview must NOT write DB

        // Wrong user cannot confirm
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, otherUserId));

        // Valid confirm writes DRAFT & preserves Unicode
        var commit = await svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, actorId);
        Assert.Equal(1, commit.CreatedCount);
        Assert.Equal("DRAFT", commit.DefaultStatus);

        var saved = await db.Vocabularies.SingleAsync();
        Assert.Equal("你好", saved.Hanzi);
        Assert.Equal("nǐ hǎo", saved.Pinyin);
        Assert.Equal("Xin chào", saved.MeaningVi);
        Assert.Equal("DRAFT", saved.Status);

        // Replay token must fail
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            svc.ConfirmImportAsync("vocabularies", new ConfirmExcelImportDto { PreviewToken = preview.PreviewToken }, actorId));

        // 2. Grammar & Lessons & Question Bank templates + export smoke check
        foreach (var mod in new[] { "grammar", "question-bank", "lessons" })
        {
            var b = svc.GenerateTemplate(mod);
            using var ms = new MemoryStream(b);
            var p = await svc.PreviewImportAsync(mod, ms, $"{mod}.xlsx", null, b.Length, "SKIP", actorId);
            Assert.True(p.CanConfirm);
            var c = await svc.ConfirmImportAsync(mod, new ConfirmExcelImportDto { PreviewToken = p.PreviewToken }, actorId);
            Assert.Equal(1, c.CreatedCount);
        }

        // 3. Reporting exports
        foreach (var exportMod in new[] { "curriculum", "exams", "moderation", "quality-metrics" })
        {
            var bytes = await svc.ExportModuleAsync(exportMod, new ContentExcelExportFilterDto());
            Assert.True(bytes.Length > 100);
        }
    }
}
