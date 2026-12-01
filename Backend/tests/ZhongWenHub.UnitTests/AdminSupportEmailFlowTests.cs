using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using ZhongWenHub.Business.Admin;
using ZhongWenHub.Business.Support;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class AdminSupportEmailFlowTests
{
    private sealed class MockEmailSender : IAdminSupportEmailSender
    {
        public bool ShouldFail { get; set; }
        public List<(string To, string Subject, string Body)> SentEmails { get; } = new();

        public Task<string?> SendAsync(string toEmail, string subject, string response, CancellationToken cancellationToken = default)
        {
            if (ShouldFail)
            {
                throw new InvalidOperationException("SMTP delivery failed");
            }
            SentEmails.Add((toEmail, subject, response));
            return Task.FromResult<string?>(null);
        }
    }

    private static ApplicationDbContext CreateDbContext()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"AdminSupportEmailFlow_{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    private static AdminOperationsService CreateService(ApplicationDbContext db, IAdminSupportEmailSender emailSender)
    {
        UserManager<ApplicationUser> nullUserManager = null!;
        return new AdminOperationsService(
            db,
            nullUserManager,
            NullLogger<AdminOperationsService>.Instance,
            supportEmailSender: emailSender);
    }

    [Fact]
    public async Task SendAdminSupportResponse_Success_Failure_Retry_And_AntiDuplicate()
    {
        using var db = CreateDbContext();
        var ticket = new SupportTicket
        {
            Id = Guid.NewGuid(),
            TicketCode = "SUP-1001",
            StudentId = Guid.NewGuid(),
            StudentName = "Hoc Vien A",
            StudentEmail = "student.a@zhongwenhub.edu.vn",
            Subject = "Khong mo duoc bai hoc",
            Description = "Chi tiet loi",
            Status = "NEW",
            Priority = "HIGH",
            Category = "TECHNICAL",
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };
        db.SupportTickets.Add(ticket);
        await db.SaveChangesAsync();

        var mockSender = new MockEmailSender { ShouldFail = true };
        var service = CreateService(db, mockSender);
        var adminId = Guid.NewGuid();

        // 1. Failure: should throw, mark FAILED, and NOT mark as responded/RESOLVED
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.SendAdminSupportResponseAsync(ticket.Id, adminId, "Admin", new SendAdminSupportResponseDto("Da xu ly")));

        var afterFail = await db.SupportTickets.FindAsync(ticket.Id);
        Assert.NotNull(afterFail);
        Assert.Null(afterFail!.AdminResponseSentAt);
        Assert.Equal("NEW", afterFail.Status);
        Assert.Equal("FAILED", afterFail.ResponseDeliveryStatus);
        Assert.Empty(mockSender.SentEmails);

        // 2. Retry with success: should mark RESOLVED/SENT and send to exact recipient email
        mockSender.ShouldFail = false;
        var res = await service.SendAdminSupportResponseAsync(ticket.Id, adminId, "Admin", new SendAdminSupportResponseDto("Da xu ly xong"));
        Assert.Equal("RESOLVED", res.Status);
        Assert.Equal("SENT", res.ResponseDeliveryStatus);
        Assert.NotNull(res.AdminResponseSentAt);
        Assert.Single(mockSender.SentEmails);
        Assert.Equal("student.a@zhongwenhub.edu.vn", mockSender.SentEmails[0].To);

        // 3. Anti-duplicate: if already responded, should not send a second email
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.SendAdminSupportResponseAsync(ticket.Id, adminId, "Admin", new SendAdminSupportResponseDto("Gui lai lan 2")));
        Assert.Single(mockSender.SentEmails);
    }
}
