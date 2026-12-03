using System;
using System.Threading;
using System.Threading.Tasks;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Teacher.DTOs;

namespace ZhongWenHub.Business.Teacher.Services;

public interface ITeacherStudentService
{
    Task<PagedResponse<TeacherStudentListItemDto>> GetStudentsAsync(
        TeacherStudentFilterDto filter,
        CancellationToken cancellationToken = default);

    Task<TeacherStudentDetailDto> GetStudentDetailAsync(
        Guid studentId,
        CancellationToken cancellationToken = default);

    Task<TeacherStudentNoteDto> AddStudentNoteAsync(
        Guid studentId,
        CreateTeacherStudentNoteDto dto,
        CancellationToken cancellationToken = default);

    Task<TeacherStudentClassMembershipDto> SuspendStudentInClassAsync(
        Guid studentId,
        Guid classId,
        string reason,
        CancellationToken cancellationToken = default);

    Task<TeacherStudentClassMembershipDto> RestoreStudentInClassAsync(
        Guid studentId,
        Guid classId,
        CancellationToken cancellationToken = default);
}
