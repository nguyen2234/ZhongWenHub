using System.Net;
using System.Net.Mail;
using System.Net.Sockets;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using ZhongWenHub.Business.Admin;
using ZhongWenHub.Business.Support;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class AdminSupportSmtpSandboxTests
{
    private sealed class SmtpSandbox : IAsyncDisposable
    {
        private readonly TcpListener _listener = new(IPAddress.Loopback, 0);
        private readonly CancellationTokenSource _stop = new(TimeSpan.FromSeconds(20));
        public List<string> Received { get; } = [];
        public Task Run { get; }
        public int Port => ((IPEndPoint)_listener.LocalEndpoint).Port;

        public SmtpSandbox()
        {
            _listener.Start();
            Run = ReceiveAsync();
        }

        private async Task ReceiveAsync()
        {
            for (var attempt = 0; attempt < 2; attempt++)
            {
                using var client = await _listener.AcceptTcpClientAsync(_stop.Token);
                using var stream = client.GetStream();
                using var reader = new StreamReader(stream, Encoding.UTF8, leaveOpen: true);
                using var writer = new StreamWriter(stream, Encoding.ASCII, leaveOpen: true) { AutoFlush = true, NewLine = "\r\n" };
                await writer.WriteLineAsync("220 localhost sandbox");
                var inData = false;
                while (await reader.ReadLineAsync(_stop.Token) is { } line)
                {
                    Received.Add(line);
                    if (inData)
                    {
                        if (line != ".") continue;
                        inData = false;
                        await writer.WriteLineAsync(attempt == 0 ? "451 Temporary failure" : "250 Message accepted");
                    }
                    else if (line.StartsWith("EHLO", StringComparison.OrdinalIgnoreCase))
                        await writer.WriteLineAsync("250 localhost");
                    else if (line.Equals("DATA", StringComparison.OrdinalIgnoreCase))
                    {
                        inData = true;
                        await writer.WriteLineAsync("354 Send message");
                    }
                    else if (line.Equals("QUIT", StringComparison.OrdinalIgnoreCase))
                    {
                        await writer.WriteLineAsync("221 Bye");
                        break;
                    }
                    else await writer.WriteLineAsync("250 OK");
                }
            }
        }

        public async ValueTask DisposeAsync()
        {
            _stop.Cancel();
            _listener.Stop();
            try { await Run; } catch (OperationCanceledException) { }
            catch (SocketException) when (_stop.IsCancellationRequested) { }
            _stop.Dispose();
        }
    }

    [Fact]
    public async Task Response_RetriesTemporarySmtpFailure_AndPreventsDuplicate()
    {
        await using var smtp = new SmtpSandbox();
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["PasswordReset:MailHost"] = "127.0.0.1",
            ["PasswordReset:MailPort"] = smtp.Port.ToString(),
            ["PasswordReset:EnableSsl"] = "false",
            ["PasswordReset:From"] = "sandbox@example.test"
        }).Build();
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"SupportSmtp_{Guid.NewGuid():N}").Options;
        await using var db = new ApplicationDbContext(options);
        var ticket = new SupportTicket
        {
            Id = Guid.NewGuid(), TicketCode = "SMTP-SANDBOX", StudentId = Guid.NewGuid(),
            StudentName = "Sandbox", StudentEmail = "student@example.test",
            Subject = "Sandbox support", Description = "Fixture", Category = "TECHNICAL",
            Priority = "MEDIUM", Status = "NEW", CreatedAt = DateTime.UtcNow
        };
        db.SupportTickets.Add(ticket);
        await db.SaveChangesAsync();
        var service = new AdminOperationsService(db, null!, NullLogger<AdminOperationsService>.Instance,
            supportEmailSender: new AdminSupportEmailSender(configuration));
        var admin = Guid.NewGuid();
        var reply = new SendAdminSupportResponseDto("Sandbox reply");
        await Assert.ThrowsAnyAsync<SmtpException>(() => service.SendAdminSupportResponseAsync(ticket.Id, admin, "Admin", reply));
        Assert.Equal("FAILED", ticket.ResponseDeliveryStatus);
        Assert.Equal("NEW", ticket.Status);
        Assert.Null(ticket.AdminResponseSentAt);
        var result = await service.SendAdminSupportResponseAsync(ticket.Id, admin, "Admin", reply);
        Assert.Equal("SENT", result.ResponseDeliveryStatus);
        Assert.Equal("RESOLVED", result.Status);
        await Assert.ThrowsAsync<InvalidOperationException>(() => service.SendAdminSupportResponseAsync(ticket.Id, admin, "Admin", reply));
        await smtp.Run.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal(2, smtp.Received.Count(line => line.Equals("RCPT TO:<student@example.test>", StringComparison.OrdinalIgnoreCase)));
        Assert.Contains("Sandbox reply", smtp.Received);
    }
}
