namespace ZhongWenHub.Business.Support;

public sealed record AdminSupportRequestDto(Guid Id, string TicketCode, string RequesterName, string RequesterEmail,
    string Subject, string Description, string Category, string Priority, string Status, DateTime CreatedAt,
    string? AdminResponse, DateTime? AdminResponseSentAt, string? AdminResponderName, string? ResponseDeliveryStatus);

public sealed record SendAdminSupportResponseDto(string Message);
