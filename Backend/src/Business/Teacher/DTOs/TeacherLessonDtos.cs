using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ZhongWenHub.Business.Teacher.DTOs;

public class LessonVocabularyItemDto
{
    public string Hanzi { get; set; } = string.Empty;
    public string Pinyin { get; set; } = string.Empty;
    public string Meaning { get; set; } = string.Empty;
    public string? Example { get; set; }
}

public class LessonGrammarItemDto
{
    public string Pattern { get; set; } = string.Empty;
    public string Explanation { get; set; } = string.Empty;
    public List<string> Examples { get; set; } = new();
}

public class LessonExampleItemDto
{
    public string Zh { get; set; } = string.Empty;
    public string Pinyin { get; set; } = string.Empty;
    public string Vi { get; set; } = string.Empty;
}

public class LessonTeachingStageDto
{
    public string Stage { get; set; } = string.Empty;
    public int DurationMinutes { get; set; } = 10;
    public string TeacherActivity { get; set; } = string.Empty;
    public string StudentActivity { get; set; } = string.Empty;
}

public class LessonPracticeActivityDto
{
    public string Title { get; set; } = string.Empty;
    public string Instructions { get; set; } = string.Empty;
}

public class LessonReviewQuestionDto
{
    public string Question { get; set; } = string.Empty;
    public string Answer { get; set; } = string.Empty;
}

public class LessonCustomSectionDto
{
    public string Id { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
}

public class TeacherLessonSectionsDto
{
    public string Objectives { get; set; } = string.Empty;
    public string KeyKnowledge { get; set; } = string.Empty;
    public List<LessonVocabularyItemDto> Vocabularies { get; set; } = new();
    public List<LessonGrammarItemDto> GrammarPoints { get; set; } = new();
    public List<LessonExampleItemDto> Examples { get; set; } = new();
    public List<LessonTeachingStageDto> TeachingFlow { get; set; } = new();
    public List<LessonPracticeActivityDto> PracticeActivities { get; set; } = new();
    public List<LessonReviewQuestionDto> ReviewQuestions { get; set; } = new();
    public string Summary { get; set; } = string.Empty;
    public string NotesAndReferences { get; set; } = string.Empty;
    public List<LessonCustomSectionDto> CustomSections { get; set; } = new();
}

public class TeacherLessonFilterDto
{
    public string? Search { get; set; }
    public string HskLevelId { get; set; } = "ALL";
    public string? Topic { get; set; }
    public string Status { get; set; } = "ALL";
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 15;
}

public class TeacherLessonSummaryDto
{
    public Guid Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string HskLevelId { get; set; } = string.Empty;
    public string Topic { get; set; } = string.Empty;
    public int DurationMinutes { get; set; }
    public string Status { get; set; } = "DRAFT";
    public string SourceType { get; set; } = "MANUAL";
    public int CurrentVersion { get; set; }
    public int UsageCount { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
}

public class TeacherLessonDetailDto : TeacherLessonSummaryDto
{
    public string? AiPromptSummary { get; set; }
    public TeacherLessonSectionsDto Sections { get; set; } = new();
}

public class SaveTeacherLessonDto
{
    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string HskLevelId { get; set; } = "level-hsk-1";

    [Required]
    [MaxLength(200)]
    public string Topic { get; set; } = string.Empty;

    [Range(5, 300)]
    public int DurationMinutes { get; set; } = 45;

    [MaxLength(20)]
    public string Status { get; set; } = "DRAFT"; // DRAFT, READY, ARCHIVED

    [MaxLength(20)]
    public string SourceType { get; set; } = "MANUAL"; // MANUAL, AI, DUPLICATED

    [MaxLength(1000)]
    public string? AiPromptSummary { get; set; }

    [Required]
    public TeacherLessonSectionsDto Sections { get; set; } = new();
}

public class GenerateAILessonRequestDto
{
    [Required]
    [MaxLength(200)]
    public string Topic { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string HskLevelId { get; set; } = "level-hsk-1";

    [Range(15, 240)]
    public int DurationMinutes { get; set; } = 45;

    [MaxLength(500)]
    public string? Objectives { get; set; }

    [MaxLength(500)]
    public string? WeakAreasToReinforce { get; set; }

    [MaxLength(200)]
    public string? TargetAudience { get; set; }

    [MaxLength(1000)]
    public string? CustomInstructions { get; set; }
}

public class RegenerateLessonSectionRequestDto
{
    [Required]
    [MaxLength(50)]
    public string SectionKey { get; set; } = string.Empty; // objectives, keyKnowledge, vocabularies, grammarPoints, examples, teachingFlow, practiceActivities, reviewQuestions, summary, notesAndReferences

    [Required]
    [MaxLength(200)]
    public string Topic { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string HskLevelId { get; set; } = "level-hsk-1";

    [MaxLength(500)]
    public string? Instruction { get; set; } // e.g., "Make simpler", "Add 3 more examples"

    public string? CurrentSectionJson { get; set; }
}

public class RegenerateLessonSectionResponseDto
{
    public string SectionKey { get; set; } = string.Empty;
    public object? Value { get; set; }
    public string Provider { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
}

public class GenerateAILessonResponseDto
{
    public string Title { get; set; } = string.Empty;
    public string HskLevelId { get; set; } = string.Empty;
    public string Topic { get; set; } = string.Empty;
    public int DurationMinutes { get; set; }
    public TeacherLessonSectionsDto Sections { get; set; } = new();
    public string Provider { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public int LatencyMs { get; set; }
}
