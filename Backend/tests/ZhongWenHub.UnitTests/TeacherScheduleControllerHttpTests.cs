using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
using ZhongWenHub.Api.Controllers;
using ZhongWenHub.Business.Common.DTOs;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Exceptions;
using ZhongWenHub.Business.Teacher.Services;

namespace ZhongWenHub.UnitTests;

public class TeacherScheduleControllerHttpTests
{
    private sealed class StubTeacherClassService : ITeacherClassService
    {
        public Func<Guid, UpdateTeachingClassDto, Task<TeachingClassDto>>? OnUpdateClass { get; set; }
        public Func<Guid, List<ClassScheduleDto>, Task<IReadOnlyList<ClassScheduleDto>>>? OnUpdateSchedules { get; set; }
        public Func<Guid, Task<IReadOnlyList<ClassScheduleDto>>>? OnConfirmSchedule { get; set; }

        public Task<PagedResponse<ClassSummaryDto>> GetClassesAsync(ClassFilterDto filter, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<ClassDetailDto> GetClassByIdAsync(Guid classId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<TeachingClassDto> CreateClassAsync(CreateTeachingClassDto dto, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<TeachingClassDto> UpdateClassAsync(Guid classId, UpdateTeachingClassDto dto, CancellationToken cancellationToken = default)
            => OnUpdateClass!(classId, dto);
        public Task<bool> ArchiveClassAsync(Guid classId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<ClassMemberViewDto>> GetClassMembersAsync(Guid classId, string? search = null, string? statusFilter = null, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<ClassMemberViewDto> AddMemberAsync(Guid classId, AddClassMemberDto dto, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<bool> RemoveMemberAsync(Guid classId, Guid studentId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<ClassScheduleDto>> GetClassSchedulesAsync(Guid classId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<ClassScheduleDto>> UpdateClassSchedulesAsync(Guid classId, List<ClassScheduleDto> schedules, CancellationToken cancellationToken = default)
            => OnUpdateSchedules!(classId, schedules);
        public Task<IReadOnlyList<ClassScheduleDto>> GenerateOfficialScheduleAsync(Guid classId, CancellationToken cancellationToken = default)
            => OnConfirmSchedule!(classId);
        public Task<TeacherDashboardDto> GetDashboardAsync(TeacherDashboardFilterDto? filter = null, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<TeacherClassStatsDto> GetClassStatsAsync(CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<StudentEnrolledClassDto>> GetMyEnrolledClassesAsync(CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<StudentEnrolledClassDto?> GetMyEnrolledClassByIdAsync(Guid classId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<ClassCurriculumDto> GetClassCurriculumAsync(Guid classId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<ClassCurriculumDto> GetStudentClassCurriculumAsync(Guid classId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<bool> SetClassCurriculumAsync(Guid classId, SetClassCurriculumDto dto, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<ClassPerformanceDto> GetClassPerformanceAsync(Guid classId, CancellationToken cancellationToken = default) => throw new NotImplementedException();
    }

    private sealed class StubTeacherCalendarService : ITeacherCalendarService
    {
        public Func<CreateCalendarSessionDto, Task<IReadOnlyList<CalendarSessionItemDto>>>? OnCreateSession { get; set; }
        public Func<Guid, UpdateCalendarSessionDto, Task<CalendarSessionItemDto>>? OnUpdateSession { get; set; }
        public Func<Guid, UpdateCalendarSessionStatusDto, Task<CalendarSessionItemDto>>? OnUpdateSessionStatus { get; set; }

        public Task<IReadOnlyList<CalendarSessionItemDto>> GetTeacherCalendarAsync(DateTime? from, DateTime? to, Guid? classId = null, string? status = null, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<CalendarSessionItemDto>> GetStudentCalendarAsync(DateTime? from, DateTime? to, CancellationToken cancellationToken = default) => throw new NotImplementedException();
        public Task<IReadOnlyList<CalendarSessionItemDto>> CreateSessionAsync(CreateCalendarSessionDto dto, CancellationToken cancellationToken = default)
            => OnCreateSession!(dto);
        public Task<CalendarSessionItemDto> UpdateSessionAsync(Guid sessionId, UpdateCalendarSessionDto dto, CancellationToken cancellationToken = default)
            => OnUpdateSession!(sessionId, dto);
        public Task<CalendarSessionItemDto> UpdateSessionStatusAsync(Guid sessionId, UpdateCalendarSessionStatusDto dto, CancellationToken cancellationToken = default)
            => OnUpdateSessionStatus!(sessionId, dto);
    }

    private static void AttachHttpContext(ControllerBase controller)
    {
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext()
        };
    }

    [Fact]
    public async Task UpdateClass_ScheduleConflict_Returns409Conflict()
    {
        var svc = new StubTeacherClassService
        {
            OnUpdateClass = (_, _) => throw new ScheduleConflictException("Locked")
        };
        var controller = new TeacherClassesController(svc, NullLogger<TeacherClassesController>.Instance);
        AttachHttpContext(controller);

        var result = await controller.UpdateClass(Guid.NewGuid(), new UpdateTeachingClassDto(), CancellationToken.None);
        var objectResult = Assert.IsType<ObjectResult>(result);
        Assert.Equal(StatusCodes.Status409Conflict, objectResult.StatusCode);
    }

    [Fact]
    public async Task UpdateClass_NonScheduleInvalidOperation_Returns400BadRequest()
    {
        var svc = new StubTeacherClassService
        {
            OnUpdateClass = (_, _) => throw new InvalidOperationException("Duplicate code")
        };
        var controller = new TeacherClassesController(svc, NullLogger<TeacherClassesController>.Instance);
        AttachHttpContext(controller);

        var result = await controller.UpdateClass(Guid.NewGuid(), new UpdateTeachingClassDto(), CancellationToken.None);
        var objectResult = Assert.IsType<ObjectResult>(result);
        Assert.Equal(StatusCodes.Status400BadRequest, objectResult.StatusCode);
    }

    [Fact]
    public async Task UpdateClassSchedules_ScheduleConflict_Returns409Conflict()
    {
        var svc = new StubTeacherClassService
        {
            OnUpdateSchedules = (_, _) => throw new ScheduleConflictException("Locked")
        };
        var controller = new TeacherClassesController(svc, NullLogger<TeacherClassesController>.Instance);
        AttachHttpContext(controller);

        var result = await controller.UpdateClassSchedules(Guid.NewGuid(), new List<ClassScheduleDto>(), CancellationToken.None);
        var objectResult = Assert.IsType<ObjectResult>(result);
        Assert.Equal(StatusCodes.Status409Conflict, objectResult.StatusCode);
    }

    [Fact]
    public async Task ConfirmOfficialSchedule_ConcurrentConflict_Returns409Conflict()
    {
        var svc = new StubTeacherClassService
        {
            OnConfirmSchedule = _ => throw new ScheduleConflictException("Concurrent confirm")
        };
        var controller = new TeacherClassesController(svc, NullLogger<TeacherClassesController>.Instance);
        AttachHttpContext(controller);

        var result = await controller.ConfirmOfficialSchedule(Guid.NewGuid(), CancellationToken.None);
        var objectResult = Assert.IsType<ObjectResult>(result);
        Assert.Equal(StatusCodes.Status409Conflict, objectResult.StatusCode);
    }

    [Fact]
    public void CalendarController_IsReadOnly_ExposesOnlyGetEndpoints()
    {
        var methods = typeof(TeacherCalendarController)
            .GetMethods(System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.DeclaredOnly)
            .Select(m => m.Name)
            .OrderBy(n => n)
            .ToList();

        Assert.Equal(new[] { nameof(TeacherCalendarController.GetStudentCalendar), nameof(TeacherCalendarController.GetTeacherCalendar) }, methods);
    }
}
