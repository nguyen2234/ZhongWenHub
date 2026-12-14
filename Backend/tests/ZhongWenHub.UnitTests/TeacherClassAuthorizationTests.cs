using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using ZhongWenHub.Api.Controllers;
using ZhongWenHub.Business.Authorization;

namespace ZhongWenHub.UnitTests;

public class TeacherClassAuthorizationTests
{
    [Theory]
    [InlineData(nameof(TeacherClassesController.CreateClass), PolicyConstants.TeacherAccess)]
    [InlineData(nameof(TeacherClassesController.AddMember), PolicyConstants.TeacherAccess)]
    [InlineData(nameof(TeacherClassesController.RemoveMember), PolicyConstants.TeacherAccess)]
    [InlineData(nameof(TeacherClassesController.ArchiveClass), PolicyConstants.TeacherAccess)]
    [InlineData(nameof(TeacherClassesController.GetMyEnrolledClasses), PolicyConstants.StudentAccess)]
    [InlineData(nameof(TeacherClassesController.GetMyEnrolledClassById), PolicyConstants.StudentAccess)]
    [InlineData(nameof(TeacherClassesController.GetStudentClassCurriculum), PolicyConstants.StudentAccess)]
    public void SensitiveClassEndpoint_RequiresItsRolePolicy(string actionName, string expectedPolicy)
    {
        var action = typeof(TeacherClassesController).GetMethod(actionName);

        Assert.NotNull(action);
        var authorize = action!.GetCustomAttribute<AuthorizeAttribute>();
        Assert.NotNull(authorize);
        Assert.Equal(expectedPolicy, authorize!.Policy);
        Assert.NotEmpty(action.GetCustomAttributes<HttpMethodAttribute>());
    }

    [Fact]
    public void TeacherClassController_RequiresAuthenticationByDefault()
    {
        var authorize = typeof(TeacherClassesController).GetCustomAttribute<AuthorizeAttribute>();

        Assert.NotNull(authorize);
        Assert.Null(authorize!.Policy);
    }
}
