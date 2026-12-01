using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Data.Constants;

namespace ZhongWenHub.UnitTests;

public class PolicyConstantsTests
{
    [Fact]
    public void AllRoles_ContainsExpectedFourRoles()
    {
        Assert.Equal(4, RoleConstants.AllRoles.Count);
        Assert.Contains(RoleConstants.Admin, RoleConstants.AllRoles);
        Assert.Contains(RoleConstants.ContentManager, RoleConstants.AllRoles);
        Assert.Contains(RoleConstants.Teacher, RoleConstants.AllRoles);
        Assert.Contains(RoleConstants.Student, RoleConstants.AllRoles);
        Assert.DoesNotContain(RoleConstants.Support, RoleConstants.AllRoles);
    }

    [Fact]
    public void PolicyConstants_DefinesRequiredPolicies()
    {
        Assert.Equal("AdminAccess", PolicyConstants.AdminAccess);
        Assert.Equal("ContentManagementAccess", PolicyConstants.ContentManagementAccess);
        Assert.Equal("TeacherAccess", PolicyConstants.TeacherAccess);
        Assert.Equal("StudentAccess", PolicyConstants.StudentAccess);
        Assert.Equal("SystemSettingsManage", PolicyConstants.SystemSettingsManage);
        Assert.Equal("UserManagementAccess", PolicyConstants.UserManagementAccess);
        Assert.Equal("QuestionBankReadAccess", PolicyConstants.QuestionBankReadAccess);
    }
}
