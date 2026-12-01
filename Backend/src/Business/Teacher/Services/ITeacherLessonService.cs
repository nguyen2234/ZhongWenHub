using System;
using System.Threading;
using System.Threading.Tasks;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Teacher.DTOs;

namespace ZhongWenHub.Business.Teacher.Services;

public interface ITeacherLessonService
{
    Task<PagedResponse<TeacherLessonSummaryDto>> GetLessonsAsync(
        TeacherLessonFilterDto filter,
        CancellationToken cancellationToken = default);

    Task<TeacherLessonDetailDto> GetLessonByIdAsync(
        Guid lessonId,
        CancellationToken cancellationToken = default);

    Task<TeacherLessonDetailDto> CreateLessonAsync(
        SaveTeacherLessonDto dto,
        CancellationToken cancellationToken = default);

    Task<TeacherLessonDetailDto> UpdateLessonAsync(
        Guid lessonId,
        SaveTeacherLessonDto dto,
        CancellationToken cancellationToken = default);

    Task<TeacherLessonDetailDto> UpdateStatusAsync(
        Guid lessonId,
        string status,
        CancellationToken cancellationToken = default);

    Task<TeacherLessonDetailDto> DuplicateLessonAsync(
        Guid lessonId,
        CancellationToken cancellationToken = default);

    Task<bool> DeleteOrArchiveLessonAsync(
        Guid lessonId,
        CancellationToken cancellationToken = default);

    Task<GenerateAILessonResponseDto> GenerateLessonWithAIAsync(
        GenerateAILessonRequestDto dto,
        CancellationToken cancellationToken = default);

    Task<RegenerateLessonSectionResponseDto> RegenerateSectionWithAIAsync(
        RegenerateLessonSectionRequestDto dto,
        CancellationToken cancellationToken = default);
}
