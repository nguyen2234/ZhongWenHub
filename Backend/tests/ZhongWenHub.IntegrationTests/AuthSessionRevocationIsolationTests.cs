using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using ZhongWenHub.Business.Authentication.DTOs;
using Xunit;

namespace ZhongWenHub.IntegrationTests;

public sealed class AuthSessionRevocationIsolationTests
{
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    [SqlServerFact]
    public async Task LockAndRoleChange_RejectExistingAccessAndRefreshTokens()
    {
        var anchor = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated migration verification anchor is required.");
        await using var database = await IsolatedIntegrationDatabase.CreateAsync(anchor);
        await using var factory = new CustomWebApplicationFactory(database.ConnectionString);
        await factory.InitializeAsync();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });

        async Task<(LoginResponseDto Auth, string Refresh)> Login(string email, string password)
        {
            using var response = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequestDto
            {
                UsernameOrEmail = email, Password = password
            });
            response.EnsureSuccessStatusCode();
            var auth = (await response.Content.ReadFromJsonAsync<LoginResponseDto>(Json))!;
            var cookie = response.Headers.GetValues("Set-Cookie").Single(c => c.Contains("refreshToken="));
            var refresh = cookie.Split(';')[0].Split('=', 2)[1];
            return (auth, refresh);
        }

        async Task<HttpResponseMessage> Send(HttpMethod method, string path, string token, object? body = null)
        {
            using var request = new HttpRequestMessage(method, path);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            if (body != null) request.Content = JsonContent.Create(body);
            return await client.SendAsync(request);
        }

        async Task AssertRevoked(string access, string refresh)
        {
            using var profile = await Send(HttpMethod.Get, "/api/v1/auth/me", access);
            Assert.Equal(HttpStatusCode.Unauthorized, profile.StatusCode);
            using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/refresh");
            request.Headers.Add("Cookie", $"refreshToken={refresh}");
            using var result = await client.SendAsync(request);
            Assert.Contains(result.StatusCode, new[] { HttpStatusCode.Unauthorized, HttpStatusCode.Forbidden });
        }

        var admin = await Login("admin@gmail.com", "admin");
        foreach (var (email, password, role, endpoint) in new[]
        {
            ("admin@gmail.com", "admin", "ADMIN", "admin-test"),
            ("contentmanager@zhongwenhub.edu.vn", "ContentManager123!", "CONTENT_MANAGER", "content-manager-test"),
            ("teacher@zhongwenhub.edu.vn", "TeacherPassword123!", "TEACHER", "teacher-test"),
            ("student@zhongwenhub.edu.vn", "StudentPassword123!", "STUDENT", "student-test")
        })
        {
            var login = await Login(email, password);
            Assert.Equal(new[] { role }, login.Auth.User.Roles);
            using var own = await Send(HttpMethod.Get, $"/api/v1/system/{endpoint}", login.Auth.AccessToken);
            Assert.Equal(HttpStatusCode.OK, own.StatusCode);
            if (role != "ADMIN")
            {
                using var forbidden = await Send(HttpMethod.Get, "/api/v1/system/admin-test", login.Auth.AccessToken);
                Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
            }
        }
        foreach (var changeRole in new[] { false, true })
        {
            var email = $"auth-qa-{Guid.NewGuid():N}@example.test";
            const string password = "SyntheticPass123!";
            using var registration = await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequestDto
            {
                FullName = "Synthetic Auth QA", Email = email, Username = $"qa_{Guid.NewGuid():N}"[..18],
                Password = password, ConfirmPassword = password
            });
            Assert.Equal(HttpStatusCode.Created, registration.StatusCode);
            var registered = (await registration.Content.ReadFromJsonAsync<LoginResponseDto>(Json))!;
            var session = await Login(email, password);
            Assert.Equal(new[] { "STUDENT" }, session.Auth.User.Roles);
            using var before = await Send(HttpMethod.Get, "/api/v1/auth/me", session.Auth.AccessToken);
            Assert.Equal(HttpStatusCode.OK, before.StatusCode);
            using var mutation = changeRole
                ? await Send(HttpMethod.Put, $"/api/v1/admin/users/{registered.User.Id}/roles", admin.Auth.AccessToken, new { roles = new[] { "TEACHER" } })
                : await Send(HttpMethod.Post, $"/api/v1/admin/users/{registered.User.Id}/lock", admin.Auth.AccessToken, new { reason = "Synthetic QA" });
            Assert.Equal(HttpStatusCode.OK, mutation.StatusCode);
            await AssertRevoked(session.Auth.AccessToken, session.Refresh);
            using var login = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequestDto { UsernameOrEmail = email, Password = password });
            if (changeRole)
            {
                Assert.Equal(HttpStatusCode.OK, login.StatusCode);
                var updated = (await login.Content.ReadFromJsonAsync<LoginResponseDto>(Json))!;
                Assert.Equal(new[] { "TEACHER" }, updated.User.Roles);
                using var teacher = await Send(HttpMethod.Get, "/api/v1/system/teacher-test", updated.AccessToken);
                Assert.Equal(HttpStatusCode.OK, teacher.StatusCode);
            }
            else Assert.Equal(HttpStatusCode.Unauthorized, login.StatusCode);
        }
    }
}
