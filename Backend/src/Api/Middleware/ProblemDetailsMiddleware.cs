using System.Net;
using System.Text.Json;
using ZhongWenHub.Business.Common.DTOs;

namespace ZhongWenHub.Api.Middleware;

public class ProblemDetailsMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<ProblemDetailsMiddleware> _logger;
    private readonly IWebHostEnvironment _env;

    public ProblemDetailsMiddleware(RequestDelegate next, ILogger<ProblemDetailsMiddleware> logger, IWebHostEnvironment env)
    {
        _next = next;
        _logger = logger;
        _env = env;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            _logger.LogDebug("Yêu cầu đã bị hủy bởi client: {Path}", context.Request.Path);
            if (!context.Response.HasStarted)
            {
                context.Response.StatusCode = 499;
            }
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Đã xảy ra ngoại lệ không được xử lý (TraceId: {TraceId}): {Message}", context.TraceIdentifier, ex.Message);
            await HandleExceptionAsync(context, ex);
        }
    }

    private Task HandleExceptionAsync(HttpContext context, Exception exception)
    {
        if (context.Response.HasStarted)
        {
            _logger.LogWarning("Không thể ghi ProblemDetails vì response đã bắt đầu gửi (TraceId: {TraceId}).", context.TraceIdentifier);
            return Task.CompletedTask;
        }

        context.Response.ContentType = "application/problem+json";

        var options = new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            WriteIndented = false
        };

        if (exception is ArgumentException)
        {
            context.Response.StatusCode = (int)HttpStatusCode.BadRequest;
            var badRequestDetails = new ApiProblemDetailsDto
            {
                Type = "https://tools.ietf.org/html/rfc7231#section-6.5.1",
                Title = "Yêu cầu không hợp lệ",
                Status = StatusCodes.Status400BadRequest,
                Detail = exception.Message,
                Instance = context.Request.Path,
                TraceId = context.TraceIdentifier
            };
            return context.Response.WriteAsync(JsonSerializer.Serialize(badRequestDetails, options));
        }

        if (exception is KeyNotFoundException)
        {
            context.Response.StatusCode = (int)HttpStatusCode.NotFound;
            var notFoundDetails = new ApiProblemDetailsDto
            {
                Type = "https://tools.ietf.org/html/rfc7231#section-6.5.4",
                Title = "Không tìm thấy tài nguyên",
                Status = StatusCodes.Status404NotFound,
                Detail = exception.Message,
                Instance = context.Request.Path,
                TraceId = context.TraceIdentifier
            };
            return context.Response.WriteAsync(JsonSerializer.Serialize(notFoundDetails, options));
        }

        context.Response.StatusCode = (int)HttpStatusCode.InternalServerError;

        var detail = _env.IsDevelopment()
            ? exception.Message
            : "Đã xảy ra lỗi nội bộ trên hệ thống máy chủ. Vui lòng liên hệ bộ phận hỗ trợ.";

        var problemDetails = new ApiProblemDetailsDto
        {
            Type = "https://tools.ietf.org/html/rfc7231#section-6.6.1",
            Title = "Lỗi máy chủ nội bộ",
            Status = StatusCodes.Status500InternalServerError,
            Detail = detail,
            Instance = context.Request.Path,
            TraceId = context.TraceIdentifier
        };

        return context.Response.WriteAsync(JsonSerializer.Serialize(problemDetails, options));
    }
}
