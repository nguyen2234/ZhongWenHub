using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using ZhongWenHub.Api.Controllers;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Subscriptions;

namespace ZhongWenHub.UnitTests;

public class SubscriptionLegacyControllerTests
{
    [Fact]
    public void LegacyPurchaseActions_ReturnGoneWithoutCallingSubscriptionService()
    {
        var controller = new SubscriptionController(null!)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() }
        };
        var upgrade = Assert.IsType<ObjectResult>(controller.Upgrade(new UpgradeSubscriptionRequestDto("Premium")));
        var renew = Assert.IsType<ObjectResult>(controller.Renew(new RenewSubscriptionRequestDto()));
        Assert.Equal(410, upgrade.StatusCode);
        Assert.Equal(410, renew.StatusCode);
    }

    [Theory]
    [InlineData(nameof(SubscriptionController.Upgrade))]
    [InlineData(nameof(SubscriptionController.Renew))]
    [InlineData(nameof(SubscriptionController.Cancel))]
    public void StudentActions_RequireStudentPolicy(string action)
    {
        var method = typeof(SubscriptionController).GetMethod(action)!;
        Assert.Contains(method.GetCustomAttributes<AuthorizeAttribute>(), a => a.Policy == PolicyConstants.StudentAccess);
    }
}
