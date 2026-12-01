using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Configuration;

namespace ZhongWenHub.Business.Support;

public sealed class AdminSupportEmailSender : IAdminSupportEmailSender
{
    private readonly IConfiguration _configuration;

    public AdminSupportEmailSender(IConfiguration configuration) => _configuration = configuration;

    public async Task<string?> SendAsync(string toEmail, string subject, string response, CancellationToken cancellationToken = default)
    {
        var host = Get("MailHost");
        if (string.IsNullOrWhiteSpace(host)) throw new InvalidOperationException("Dịch vụ email chưa được cấu hình.");
        var port = int.TryParse(Get("MailPort"), out var configuredPort) ? configuredPort : 587;
        var from = Get("From") ?? "no-reply@zhongwenhub.edu.vn";
        var username = Get("MailUsername");
        var password = Get("MailPassword");
        var ssl = bool.TryParse(Get("EnableSsl"), out var configuredSsl) ? configuredSsl : port is 587 or 465;
        using var message = new MailMessage(new MailAddress(from, "ZhongWenHub Support"), new MailAddress(toEmail))
        {
            Subject = $"[ZhongWenHub] {subject}",
            Body = response,
            IsBodyHtml = false
        };
        using var client = new SmtpClient(host, port) { EnableSsl = ssl };
        if (!string.IsNullOrWhiteSpace(username) && !string.IsNullOrWhiteSpace(password))
        {
            client.UseDefaultCredentials = false;
            client.Credentials = new NetworkCredential(username, password);
        }
        await client.SendMailAsync(message, cancellationToken);
        return null;
    }

    private string? Get(string key) => _configuration[$"PasswordReset:{key}"] ?? _configuration[$"PasswordReset__{key}"];
}
