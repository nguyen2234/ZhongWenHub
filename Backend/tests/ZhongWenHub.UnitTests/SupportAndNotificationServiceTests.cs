using Microsoft.EntityFrameworkCore;
using Xunit;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Support;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class SupportAndNotificationServiceTests
{
    private static ApplicationDbContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase($"sup-notif-test-{Guid.NewGuid()}")
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task CreateTicket_PersistsTicket_AndEmitsUserNotification()
    {
        await using var db = CreateInMemoryDb();
        var userId = Guid.NewGuid();
        db.Users.Add(new ApplicationUser
        {
            Id = userId,
            UserName = "student1",
            Email = "student1@example.com",
            DisplayName = "Học viên 1"
        });
        await db.SaveChangesAsync();

        var notifService = new NotificationService(db);
        var supportService = new SupportTicketService(db, notifService);

        var ticket = await supportService.CreateTicketAsync(userId, new CreateSupportTicketDto(
            "Lỗi âm thanh HSK 1",
            "Không nghe được câu 3.",
            "CONTENT",
            "HIGH"));

        Assert.Equal("NEW", ticket.Status);
        Assert.Equal("HIGH", ticket.Priority);
        Assert.Equal(userId, ticket.StudentId);

        var feed = await notifService.GetMyNotificationsAsync(userId);
        Assert.Equal(1, feed.UnreadCount);
        Assert.Single(feed.Items);
    }

    [Fact]
    public async Task MarkAsRead_EnforcesUserOwnership_AndMarkAllClearsUnread()
    {
        await using var db = CreateInMemoryDb();
        var userA = Guid.NewGuid();
        var userB = Guid.NewGuid();
        var notifService = new NotificationService(db);

        var n1 = await notifService.CreateNotificationAsync(userA, "T1", "M1");
        await notifService.CreateNotificationAsync(userA, "T2", "M2");

        // User B cannot mark User A's notification as read
        Assert.False(await notifService.MarkAsReadAsync(userB, n1.Id));
        Assert.True(await notifService.MarkAsReadAsync(userA, n1.Id));

        var feedAfterOne = await notifService.GetMyNotificationsAsync(userA);
        Assert.Equal(1, feedAfterOne.UnreadCount);

        var markedAll = await notifService.MarkAllAsReadAsync(userA);
        Assert.Equal(1, markedAll);
        Assert.Equal(0, (await notifService.GetMyNotificationsAsync(userA)).UnreadCount);
    }

    [Fact]
    public async Task ReplyAsOwnerAsync_IsIdempotent_WhenClientMessageIdRepeats()
    {
        await using var db = CreateInMemoryDb();
        var ownerId = Guid.NewGuid();
        var supportUserId = Guid.NewGuid();
        var supportRoleId = Guid.NewGuid();

        db.Users.AddRange(
            new ApplicationUser { Id = ownerId, UserName = "owner1", Email = "owner1@example.com", DisplayName = "Owner 1" },
            new ApplicationUser { Id = supportUserId, UserName = "sup1", Email = "sup1@example.com", DisplayName = "Support 1" });
        db.Roles.Add(new ApplicationRole
        {
            Id = supportRoleId,
            Name = "SUPPORT",
            NormalizedName = "SUPPORT"
        });
        db.UserRoles.Add(new Microsoft.AspNetCore.Identity.IdentityUserRole<Guid>
        {
            UserId = supportUserId,
            RoleId = supportRoleId
        });
        await db.SaveChangesAsync();

        var notifService = new NotificationService(db);
        var supportService = new SupportTicketService(db, notifService);

        var ticket = await supportService.CreateTicketAsync(ownerId, new CreateSupportTicketDto(
            "Lỗi hiển thị",
            "Nội dung ban đầu",
            "BUG",
            "MEDIUM"));

        var replyDto = new AddTicketNoteDto("Phản hồi lặp", false, "client-msg-123");
        var first = await supportService.ReplyAsOwnerAsync(ticket.Id, ownerId, "Owner 1", "TEACHER", replyDto);
        var second = await supportService.ReplyAsOwnerAsync(ticket.Id, ownerId, "Owner 1", "TEACHER", replyDto);

        Assert.Single(first.Notes);
        Assert.Single(second.Notes);
        Assert.Equal("client-msg-123", second.Notes[0].ClientMessageId);

        var replyNotifs = await db.UserNotifications
            .Where(n => n.UserId == supportUserId && n.Message.Contains("Phản hồi lặp"))
            .ToListAsync();
        Assert.Single(replyNotifs);

        // Concurrent duplicate retries with a new ClientMessageId must also produce only 1 note and 1 notification
        var concurrentDto = new AddTicketNoteDto("Phản hồi đồng thời", false, "client-msg-concurrent");
        var concurrentResults = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ =>
            supportService.ReplyAsOwnerAsync(ticket.Id, ownerId, "Owner 1", "TEACHER", concurrentDto)));

        Assert.All(concurrentResults, r => Assert.Equal(2, r.Notes.Count));
        var concurrentNotifs = await db.UserNotifications
            .Where(n => n.UserId == supportUserId && n.Message.Contains("Phản hồi đồng thời"))
            .ToListAsync();
        Assert.Single(concurrentNotifs);
    }
}
