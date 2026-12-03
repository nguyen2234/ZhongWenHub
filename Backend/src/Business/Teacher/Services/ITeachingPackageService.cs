using ZhongWenHub.Business.Teacher.DTOs;

namespace ZhongWenHub.Business.Teacher.Services;

public interface ITeachingPackageService
{
    Task<IReadOnlyList<TeachingPackageDto>> GetMyPackagesAsync(Guid teacherId, CancellationToken cancellationToken = default);
    Task<TeachingPackageDto> GetPackageByIdAsync(Guid packageId, Guid teacherId, CancellationToken cancellationToken = default);
    Task<TeachingPackageDto> CreatePackageAsync(Guid teacherId, CreateTeachingPackageDto dto, CancellationToken cancellationToken = default);
    Task<TeachingPackageDto> UpdatePackageAsync(Guid packageId, Guid teacherId, UpdateTeachingPackageDto dto, CancellationToken cancellationToken = default);
    Task<TeachingPackageDto> SubmitForApprovalAsync(Guid packageId, Guid teacherId, CancellationToken cancellationToken = default);
    Task<TeachingPackageDto> PublishPackageAsync(Guid packageId, Guid teacherId, CancellationToken cancellationToken = default);
    Task<TeachingPackageDto> ArchivePackageAsync(Guid packageId, Guid teacherId, CancellationToken cancellationToken = default);
    Task<ApplyTeachingPackageResultDto> ApplyToClassAsync(Guid packageId, Guid classId, Guid teacherId, ApplyTeachingPackageDto dto, CancellationToken cancellationToken = default);

    // Student browse & enroll + Teacher approve/reject
    Task<IReadOnlyList<TeachingPackageDto>> GetPublishedPackagesAsync(CancellationToken cancellationToken = default);
    Task<TeachingPackageDto> GetPublishedPackageByIdAsync(Guid packageId, CancellationToken cancellationToken = default);
    Task<TeachingPackageEnrollmentDto> EnrollAsync(Guid packageId, Guid studentId, EnrollPackageRequestDto dto, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<TeachingPackageEnrollmentDto>> GetMyEnrollmentsAsync(Guid studentId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<TeachingPackageEnrollmentDto>> GetTeacherEnrollmentsAsync(Guid teacherId, CancellationToken cancellationToken = default);
    Task<TeachingPackageEnrollmentDto> ApproveEnrollmentAsync(Guid enrollmentId, Guid teacherId, ReviewPackageEnrollmentDto dto, CancellationToken cancellationToken = default);
    Task<TeachingPackageEnrollmentDto> RejectEnrollmentAsync(Guid enrollmentId, Guid teacherId, ReviewPackageEnrollmentDto dto, CancellationToken cancellationToken = default);
}
