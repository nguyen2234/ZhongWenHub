using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using ZhongWenHub.Business.Teacher.DTOs;

namespace ZhongWenHub.Business.Teacher.Services;

public interface ITeacherCurriculumService
{
    Task<IReadOnlyList<SystemCurriculumSummaryDto>> GetSystemCurriculaAsync(CancellationToken cancellationToken = default);
    Task<SystemCurriculumDetailDto> GetSystemCurriculumByIdAsync(Guid courseId, CancellationToken cancellationToken = default);
    Task<TeacherCurriculumDto> CopySystemCurriculumAsync(Guid courseId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<TeacherCurriculumDto>> GetMyCurriculaAsync(CancellationToken cancellationToken = default);
    Task<TeacherCurriculumDto> GetMyCurriculumByIdAsync(Guid curriculumId, CancellationToken cancellationToken = default);
    Task<TeacherCurriculumDto> CreatePersonalCurriculumAsync(SaveTeacherCurriculumDto dto, CancellationToken cancellationToken = default);
    Task<TeacherCurriculumDto> UpdatePersonalCurriculumAsync(Guid curriculumId, SaveTeacherCurriculumDto dto, CancellationToken cancellationToken = default);
    Task<TeacherCurriculumLessonDto> AddLessonAsync(Guid curriculumId, SaveTeacherCurriculumLessonDto dto, CancellationToken cancellationToken = default);
    Task<TeacherCurriculumLessonDto> UpdateLessonAsync(Guid curriculumId, Guid lessonId, SaveTeacherCurriculumLessonDto dto, CancellationToken cancellationToken = default);
    Task<bool> DeleteLessonAsync(Guid curriculumId, Guid lessonId, CancellationToken cancellationToken = default);
}
