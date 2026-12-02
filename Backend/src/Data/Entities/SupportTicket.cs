using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ZhongWenHub.Data.Entities;

[Table("support_reports")]
public class SupportTicket : BaseEntity
{
    [Required]
    [MaxLength(32)]
    public string TicketCode { get; set; } = string.Empty;

    [Required]
    public Guid StudentId { get; set; }

    [ForeignKey(nameof(StudentId))]
    public ApplicationUser? Student { get; set; }

    [Required]
    [MaxLength(150)]
    public string StudentName { get; set; } = string.Empty;

    [Required]
    [MaxLength(200)]
    public string StudentEmail { get; set; } = string.Empty;

    [Required]
    [MaxLength(250)]
    public string Subject { get; set; } = string.Empty;

    [Required]
    [MaxLength(4000)]
    public string Description { get; set; } = string.Empty;

    [Required]
    [MaxLength(30)]
    public string Category { get; set; } = "OTHER"; // CONTENT, TECHNICAL, ACCOUNT, BILLING, OTHER

    [Required]
    [MaxLength(20)]
    public string Priority { get; set; } = "MEDIUM"; // URGENT, HIGH, MEDIUM, LOW

    [Required]
    [MaxLength(30)]
    public string Status { get; set; } = "NEW"; // NEW, IN_PROGRESS, WAITING_STUDENT, RESOLVED, CLOSED

    public Guid? AssigneeId { get; set; }

    [MaxLength(150)]
    public string AssigneeName { get; set; } = "Chưa phân công";

    public DateTime SlaDeadline { get; set; } = DateTime.UtcNow.AddHours(24);

    [MaxLength(64)]
    public string? ContentIssueId { get; set; }

    [MaxLength(30)]
    public string RequesterRole { get; set; } = "STUDENT";

    public DateTime? FirstResponseDeadline { get; set; }

    public DateTime? FirstRespondedAt { get; set; }

    public DateTime? ResolvedAt { get; set; }

    public DateTime? ClosedAt { get; set; }

    public DateTime? ReopenedAt { get; set; }

    public int ReopenCount { get; set; }

    [MaxLength(40)]
    public string? EscalatedToRole { get; set; }

    public Guid? EscalatedById { get; set; }

    [MaxLength(150)]
    public string? EscalatedByName { get; set; }

    [MaxLength(1000)]
    public string? EscalationReason { get; set; }

    public DateTime? EscalatedAt { get; set; }

    public int? CustomerRating { get; set; }

    [MaxLength(1000)]
    public string? CustomerFeedback { get; set; }

    public string AttachmentsJson { get; set; } = "[]";

    public DateTime? LastCustomerMessageAt { get; set; }

    public DateTime? LastStaffReplyAt { get; set; }

    public string NotesJson { get; set; } = "[]";

    public string HistoryJson { get; set; } = "[]";

    [MaxLength(4000)]
    public string? AdminResponse { get; set; }

    public DateTime? AdminResponseSentAt { get; set; }

    public Guid? AdminResponderId { get; set; }

    [MaxLength(150)]
    public string? AdminResponderName { get; set; }

    [MaxLength(30)]
    public string? ResponseDeliveryStatus { get; set; }
}
