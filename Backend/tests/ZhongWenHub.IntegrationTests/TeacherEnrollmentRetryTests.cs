using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using ZhongWenHub.Business.Teacher.DTOs;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities.Teacher;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class TeacherEnrollmentRetryTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    public TeacherEnrollmentRetryTests(CustomWebApplicationFactory factory) => _factory = factory;

    private sealed class TeacherUser(Guid id) : ICurrentUserService
    {
        public Guid? UserId => id;
        public string? Username => "teacher_test";
        public string? Email => "teacher@zhongwenhub.edu.vn";
        public bool IsAuthenticated => true;
        public IReadOnlyList<string> Roles => new[] { RoleConstants.Teacher };
    }

    [Fact]
    public async Task AddMember_WithSqlRetryEnabled_EnrolsOnce()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer(_factory.TestConnectionString, sql => sql.EnableRetryOnFailure()).Options;
        await using var db = new ApplicationDbContext(options);
        var teacher = await db.Users.SingleAsync(u => u.Email == "teacher@zhongwenhub.edu.vn");
        var student = await db.Users.SingleAsync(u => u.Email == "student@zhongwenhub.edu.vn");
        var teachingClass = new TeachingClass
        {
            Id = Guid.NewGuid(), TeacherId = teacher.Id, Name = "Retry enrollment test",
            Code = Guid.NewGuid().ToString("N"), StartDate = DateTime.UtcNow, Capacity = 10
        };
        db.TeachingClasses.Add(teachingClass);
        await db.SaveChangesAsync();
        try
        {
            var service = new TeacherClassService(db, new TeacherUser(teacher.Id), NullLogger<TeacherClassService>.Instance);
            var member = await service.AddMemberAsync(teachingClass.Id, new AddClassMemberDto { StudentIdentifier = student.Email! });
            Assert.Equal(student.Id, member.StudentId);
            await Assert.ThrowsAsync<InvalidOperationException>(() => service.AddMemberAsync(teachingClass.Id, new AddClassMemberDto { StudentIdentifier = student.Email! }));
            Assert.Equal(1, await db.TeachingClassMembers.CountAsync(m => m.ClassId == teachingClass.Id && m.Status == "ACTIVE"));
        }
        finally
        {
            // Use a fresh context so tracked navigation state from the service
            // cannot sever the required member relationship during cleanup.
            await using var cleanupDb = new ApplicationDbContext(options);
            var members = await cleanupDb.TeachingClassMembers
                .Where(m => m.ClassId == teachingClass.Id)
                .ToListAsync();
            cleanupDb.TeachingClassMembers.RemoveRange(members);
            await cleanupDb.SaveChangesAsync();

            var cleanupClass = await cleanupDb.TeachingClasses
                .SingleOrDefaultAsync(c => c.Id == teachingClass.Id);
            if (cleanupClass is not null)
            {
                cleanupDb.TeachingClasses.Remove(cleanupClass);
                await cleanupDb.SaveChangesAsync();
            }
        }
    }
}
