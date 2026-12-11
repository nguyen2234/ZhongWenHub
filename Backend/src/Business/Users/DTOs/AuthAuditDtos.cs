using ZhongWenHub.Business.Common.DTOs;

namespace ZhongWenHub.Business.Users.DTOs;

public sealed class AuthAuditFilterDto
{
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 25;
    public Guid? UserId { get; set; }
    public string? Action { get; set; }
    public bool? Success { get; set; }
}

public sealed record AuthAuditRecordDto(Guid Id, Guid? UserId, string? Username, string Action, string? IpAddress, bool Success, string? Details, DateTime CreatedAt);
