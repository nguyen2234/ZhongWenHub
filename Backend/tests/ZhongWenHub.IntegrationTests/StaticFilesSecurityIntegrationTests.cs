using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ZhongWenHub.Business.Authentication.DTOs;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class StaticFilesSecurityIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly JsonSerializerOptions _jsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public StaticFilesSecurityIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private async Task<string> LoginAndGetTokenAsync(HttpClient client, string email, string password)
    {
        var res = await client.PostAsJsonAsync("/api/v1/auth/login", new { email, password });
        res.EnsureSuccessStatusCode();
        using var doc = await JsonDocument.ParseAsync(await res.Content.ReadAsStreamAsync());
        return doc.RootElement.GetProperty("accessToken").GetString()!;
    }

    private string GetContentRoot() =>
        _factory.Services.GetRequiredService<IWebHostEnvironment>().ContentRootPath;

    [Fact]
    public async Task Wwwroot_IsNotPubliclyExposed_And_AvatarsScopeIsAccessible()
    {
        var client = _factory.CreateClient();
        var wwwroot = Path.Combine(GetContentRoot(), "wwwroot");
        var secretFile = Path.Combine(wwwroot, "secret-probe.txt");
        var examAudioDir = Path.Combine(wwwroot, "uploads", "exam-audio");
        var examAudioFile = Path.Combine(examAudioDir, "probe.mp3");
        var avatarDir = Path.Combine(wwwroot, "uploads", "avatars", "security-test");
        var avatarFile = Path.Combine(avatarDir, "avatar.png");

        Directory.CreateDirectory(wwwroot);
        Directory.CreateDirectory(examAudioDir);
        Directory.CreateDirectory(avatarDir);

        await File.WriteAllTextAsync(secretFile, "top-secret");
        await File.WriteAllBytesAsync(examAudioFile, new byte[] { 0x49, 0x44, 0x33 });
        await File.WriteAllBytesAsync(avatarFile, Convert.FromBase64String(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="));

        try
        {
            var secretRes = await client.GetAsync("/secret-probe.txt");
            Assert.Equal(HttpStatusCode.NotFound, secretRes.StatusCode);

            var audioRes = await client.GetAsync("/uploads/exam-audio/probe.mp3");
            Assert.Equal(HttpStatusCode.NotFound, audioRes.StatusCode);

            var avatarRes = await client.GetAsync("/uploads/avatars/security-test/avatar.png");
            Assert.Equal(HttpStatusCode.OK, avatarRes.StatusCode);
        }
        finally
        {
            if (File.Exists(secretFile)) File.Delete(secretFile);
            if (File.Exists(examAudioFile)) File.Delete(examAudioFile);
            if (File.Exists(avatarFile)) File.Delete(avatarFile);
            if (Directory.Exists(avatarDir)) Directory.Delete(avatarDir, recursive: true);
        }
    }

    [Theory]
    [InlineData("Draft")]
    [InlineData("PENDING_REVIEW")]
    public async Task NonPublished_VideoThumbnailTranscript_BlocksUnauthorizedUsers_AllowsStaff(string status)
    {
        var anonClient = _factory.CreateClient();
        var studentClient = _factory.CreateClient();
        var adminClient = _factory.CreateClient();

        var studentToken = await LoginAndGetTokenAsync(studentClient, "student@zhongwenhub.edu.vn", "StudentPassword123!");
        var adminToken = await LoginAndGetTokenAsync(adminClient, "admin@gmail.com", "admin");
        studentClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);

        var id = Guid.NewGuid();
        var videoRel = $"videos/202612/video_{id:N}.mp4";
        var thumbRel = $"thumbnails/202612/thumb_{id:N}.png";
        var transcriptRel = $"transcripts/videos/202612/transcript_{id:N}.pdf";

        var uploadsRoot = Path.Combine(GetContentRoot(), "wwwroot", "uploads");
        var videoPath = Path.Combine(uploadsRoot, videoRel.Replace('/', Path.DirectorySeparatorChar));
        var thumbPath = Path.Combine(uploadsRoot, thumbRel.Replace('/', Path.DirectorySeparatorChar));
        var transcriptPath = Path.Combine(uploadsRoot, transcriptRel.Replace('/', Path.DirectorySeparatorChar));

        Directory.CreateDirectory(Path.GetDirectoryName(videoPath)!);
        Directory.CreateDirectory(Path.GetDirectoryName(thumbPath)!);
        Directory.CreateDirectory(Path.GetDirectoryName(transcriptPath)!);

        await File.WriteAllBytesAsync(videoPath, new byte[] { 0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70 });
        await File.WriteAllBytesAsync(thumbPath, Convert.FromBase64String(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="));
        await File.WriteAllBytesAsync(transcriptPath, "%PDF-1.4\n"u8.ToArray());

        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            db.LearningVideos.Add(new LearningVideo
            {
                Id = id,
                Title = $"Security Probe {status}",
                SourceType = "Uploaded",
                StoragePath = $"local://{videoRel}",
                ThumbnailUrl = $"/uploads/{thumbRel}",
                TranscriptPdfPath = $"local://{transcriptRel}",
                Status = status,
                Topic = "Giao tiếp hàng ngày",
                HskLevel = 1,
            });
            await db.SaveChangesAsync();
        }

        try
        {
            foreach (var url in new[] { $"/uploads/{videoRel}", $"/uploads/{thumbRel}", $"/uploads/{transcriptRel}" })
            {
                var anonRes = await anonClient.GetAsync(url);
                Assert.Equal(HttpStatusCode.Unauthorized, anonRes.StatusCode);

                var studentRes = await studentClient.GetAsync(url);
                Assert.Equal(HttpStatusCode.Forbidden, studentRes.StatusCode);

                var adminRes = await adminClient.GetAsync(url);
                Assert.Equal(HttpStatusCode.OK, adminRes.StatusCode);
            }
        }
        finally
        {
            using (var scope = _factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                await db.LearningVideos.Where(v => v.Id == id).ExecuteDeleteAsync();
            }
            if (File.Exists(videoPath)) File.Delete(videoPath);
            if (File.Exists(thumbPath)) File.Delete(thumbPath);
            if (File.Exists(transcriptPath)) File.Delete(transcriptPath);
        }
    }

    [Fact]
    public async Task Published_VideoThumbnailTranscript_IsAccessibleToStudent()
    {
        var studentClient = _factory.CreateClient();
        var studentToken = await LoginAndGetTokenAsync(studentClient, "student@zhongwenhub.edu.vn", "StudentPassword123!");
        studentClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", studentToken);

        var id = Guid.NewGuid();
        var videoRel = $"videos/202612/video_{id:N}.mp4";
        var thumbRel = $"thumbnails/202612/thumb_{id:N}.png";
        var transcriptRel = $"transcripts/videos/202612/transcript_{id:N}.pdf";

        var uploadsRoot = Path.Combine(GetContentRoot(), "wwwroot", "uploads");
        var videoPath = Path.Combine(uploadsRoot, videoRel.Replace('/', Path.DirectorySeparatorChar));
        var thumbPath = Path.Combine(uploadsRoot, thumbRel.Replace('/', Path.DirectorySeparatorChar));
        var transcriptPath = Path.Combine(uploadsRoot, transcriptRel.Replace('/', Path.DirectorySeparatorChar));

        Directory.CreateDirectory(Path.GetDirectoryName(videoPath)!);
        Directory.CreateDirectory(Path.GetDirectoryName(thumbPath)!);
        Directory.CreateDirectory(Path.GetDirectoryName(transcriptPath)!);

        await File.WriteAllBytesAsync(videoPath, new byte[] { 0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70 });
        await File.WriteAllBytesAsync(thumbPath, Convert.FromBase64String(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="));
        await File.WriteAllBytesAsync(transcriptPath, "%PDF-1.4\n"u8.ToArray());

        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            db.LearningVideos.Add(new LearningVideo
            {
                Id = id,
                Title = "Security Probe Published",
                SourceType = "Uploaded",
                StoragePath = $"local://{videoRel}",
                ThumbnailUrl = $"/uploads/{thumbRel}",
                TranscriptPdfPath = $"local://{transcriptRel}",
                Status = "Published",
                Topic = "Giao tiếp hàng ngày",
                HskLevel = 1,
            });
            await db.SaveChangesAsync();
        }

        try
        {
            foreach (var url in new[] { $"/uploads/{videoRel}", $"/uploads/{thumbRel}", $"/uploads/{transcriptRel}" })
            {
                var studentRes = await studentClient.GetAsync(url);
                Assert.Equal(HttpStatusCode.OK, studentRes.StatusCode);
            }
        }
        finally
        {
            using (var scope = _factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                await db.LearningVideos.Where(v => v.Id == id).ExecuteDeleteAsync();
            }
            if (File.Exists(videoPath)) File.Delete(videoPath);
            if (File.Exists(thumbPath)) File.Delete(thumbPath);
            if (File.Exists(transcriptPath)) File.Delete(transcriptPath);
        }
    }
}
