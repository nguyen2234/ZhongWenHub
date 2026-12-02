using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ZhongWenHub.Business.Teacher.DTOs;

public class CalendarSessionItemDto
{
    public Guid Id { get; set; }
    public Guid ClassId { get; set; }
    public string ClassName { get; set; } = string.Empty;
    public string ClassCode { get; set; } = string.Empty;
    public string HskLevelId { get; set; } = string.Empty;
    public string SessionDate { get; set; } = string.Empty; // yyyy-MM-dd (Asia/Ho_Chi_Minh)
    public string DayOfWeek { get; set; } = string.Empty;
    public string StartTime { get; set; } = "19:00";
    public string EndTime { get; set; } = "20:30";
    public string Timezone { get; set; } = "Asia/Ho_Chi_Minh";
    public string Status { get; set; } = "SCHEDULED"; // SCHEDULED, COMPLETED, CANCELLED
    public string LocationType { get; set; } = "ONLINE";
    public string? MeetingUrl { get; set; }
    public string? RoomLocation { get; set; }
    public string? Topic { get; set; }
    public string? Notes { get; set; }
    public Guid? LessonPlanId { get; set; }
    public string? LessonPlanTitle { get; set; }
    public Guid? RecurrenceGroupId { get; set; }
    public Guid? RescheduledFromId { get; set; }
    public string? CancelledReason { get; set; }
    public int EnrolledStudentsCount { get; set; }
    public int AttendanceRecordedCount { get; set; }
    public int RelatedAssignmentsCount { get; set; }
    public bool IsRecurringTemplate { get; set; }
}

public class CreateCalendarSessionDto
{
    [Required]
    public Guid ClassId { get; set; }

    [Required]
    public DateTime SessionDate { get; set; }

    [Required]
    [RegularExpression(@"^([01]?[0-9]|2[0-3]):[0-5][0-9]$")]
    public string StartTime { get; set; } = "19:00";

    [Required]
    [RegularExpression(@"^([01]?[0-9]|2[0-3]):[0-5][0-9]$")]
    public string EndTime { get; set; } = "20:30";

    [MaxLength(20)]
    public string? LocationType { get; set; }

    [MaxLength(500)]
    public string? MeetingUrl { get; set; }

    [MaxLength(200)]
    public string? RoomLocation { get; set; }

    [MaxLength(200)]
    public string? Topic { get; set; }

    [MaxLength(1000)]
    public string? Notes { get; set; }

    public Guid? LessonPlanId { get; set; }

    // Optional recurring weekly creation
    public List<string>? RepeatDaysOfWeek { get; set; }
    public DateTime? RepeatUntilDate { get; set; }

    // Optional override of a legacy weekly template occurrence
    public Guid? SourceTemplateId { get; set; }
    public DateTime? OriginalSessionDate { get; set; }
}

public class UpdateCalendarSessionDto
{
    [Required]
    public DateTime SessionDate { get; set; }

    [Required]
    [RegularExpression(@"^([01]?[0-9]|2[0-3]):[0-5][0-9]$")]
    public string StartTime { get; set; } = "19:00";

    [Required]
    [RegularExpression(@"^([01]?[0-9]|2[0-3]):[0-5][0-9]$")]
    public string EndTime { get; set; } = "20:30";

    [MaxLength(20)]
    public string? LocationType { get; set; }

    [MaxLength(500)]
    public string? MeetingUrl { get; set; }

    [MaxLength(200)]
    public string? RoomLocation { get; set; }

    [MaxLength(200)]
    public string? Topic { get; set; }

    [MaxLength(1000)]
    public string? Notes { get; set; }

    public Guid? LessonPlanId { get; set; }

    public bool ApplyToFutureInSeries { get; set; } = false;
}

public class UpdateCalendarSessionStatusDto
{
    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "SCHEDULED"; // SCHEDULED, COMPLETED, CANCELLED

    [MaxLength(500)]
    public string? CancelledReason { get; set; }
}
