using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ZhongWenHub.Business.Teacher.DTOs;

public class SystemCurriculumSummaryDto
{
    public Guid Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int HskLevel { get; set; }
    public int UnitCount { get; set; }
    public int LessonCount { get; set; }
}

public class SystemCurriculumDetailDto
{
    public Guid Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public int HskLevel { get; set; }
    public List<ClassCurriculumUnitDto> Units { get; set; } = new();
}

public class TeacherCurriculumLessonDto
{
    public Guid Id { get; set; }
    public Guid CurriculumId { get; set; }
    public Guid? SourceSystemLessonId { get; set; }
    public int UnitNumber { get; set; }
    public string UnitTitle { get; set; } = string.Empty;
    public int LessonNumber { get; set; }
    public string Title { get; set; } = string.Empty;
    public string PinyinTitle { get; set; } = string.Empty;
    public string VietnameseTitle { get; set; } = string.Empty;
    public string ContentSummary { get; set; } = string.Empty;
    public Guid? TeacherLessonPlanId { get; set; }
}

public class TeacherCurriculumDto
{
    public Guid Id { get; set; }
    public Guid TeacherId { get; set; }
    public Guid? SourceSystemCourseId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string HskLevelId { get; set; } = "level-hsk-1";
    public int Version { get; set; }
    public string Status { get; set; } = "ACTIVE";
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public List<TeacherCurriculumLessonDto> Lessons { get; set; } = new();
}

public class SaveTeacherCurriculumDto
{
    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string? Description { get; set; }

    [MaxLength(50)]
    public string HskLevelId { get; set; } = "level-hsk-1";
}

public class SaveTeacherCurriculumLessonDto
{
    public int UnitNumber { get; set; } = 1;

    [MaxLength(200)]
    public string? UnitTitle { get; set; }

    public int LessonNumber { get; set; } = 1;

    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(200)]
    public string? PinyinTitle { get; set; }

    [MaxLength(200)]
    public string? VietnameseTitle { get; set; }

    [MaxLength(4000)]
    public string? ContentSummary { get; set; }

    public Guid? TeacherLessonPlanId { get; set; }
}
