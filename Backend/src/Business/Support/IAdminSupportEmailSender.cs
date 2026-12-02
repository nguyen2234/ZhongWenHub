namespace ZhongWenHub.Business.Support;

public interface IAdminSupportEmailSender
{
    Task<string?> SendAsync(string toEmail, string subject, string response, CancellationToken cancellationToken = default);
}
