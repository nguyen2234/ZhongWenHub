using System;
using System.Threading;
using System.Threading.Tasks;
using ZhongWenHub.Business.Teacher.DTOs;

namespace ZhongWenHub.Business.Teacher.Services;

public interface ITeacherAnalyticsService
{
    Task<StudentLearningAnalyticsDto> GetStudentAnalyticsAsync(
        Guid studentId,
        DateTime? from = null,
        DateTime? to = null,
        bool includeAi = false,
        CancellationToken cancellationToken = default);

    Task<ClassLearningAnalyticsDto> GetClassAnalyticsAsync(
        Guid classId,
        DateTime? from = null,
        DateTime? to = null,
        bool includeAi = false,
        CancellationToken cancellationToken = default);
}
