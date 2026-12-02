using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using ZhongWenHub.Business.Teacher.DTOs;

namespace ZhongWenHub.Business.Teacher.Services;

public interface ITeacherCalendarService
{
    Task<IReadOnlyList<CalendarSessionItemDto>> GetTeacherCalendarAsync(
        DateTime? from,
        DateTime? to,
        Guid? classId = null,
        string? status = null,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<CalendarSessionItemDto>> CreateSessionAsync(
        CreateCalendarSessionDto dto,
        CancellationToken cancellationToken = default);

    Task<CalendarSessionItemDto> UpdateSessionAsync(
        Guid sessionId,
        UpdateCalendarSessionDto dto,
        CancellationToken cancellationToken = default);

    Task<CalendarSessionItemDto> UpdateSessionStatusAsync(
        Guid sessionId,
        UpdateCalendarSessionStatusDto dto,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<CalendarSessionItemDto>> GetStudentCalendarAsync(
        DateTime? from,
        DateTime? to,
        CancellationToken cancellationToken = default);
}
