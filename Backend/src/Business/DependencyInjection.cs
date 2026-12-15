using ZhongWenHub.Business.Content.Services.Storage;
using ZhongWenHub.Business.Wallet.SePay;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using ZhongWenHub.Business.AILearning;
using ZhongWenHub.Business.AILearning.Services.Competency;
using ZhongWenHub.Business.AILearning.Services.Diagnostic;
using ZhongWenHub.Business.AILearning.Services.Recommendation;
using ZhongWenHub.Business.AILearning.Services.Speech;
using ZhongWenHub.Business.Admin;
using ZhongWenHub.Business.AITutor;
using ZhongWenHub.Business.Authentication;
using ZhongWenHub.Business.Authorization;
using ZhongWenHub.Business.Common;
using ZhongWenHub.Business.Content;
using ZhongWenHub.Business.Exams;
using ZhongWenHub.Business.QuestionBank;
using ZhongWenHub.Business.Learning;
using ZhongWenHub.Business.Notifications;
using ZhongWenHub.Business.Subscriptions;
using ZhongWenHub.Business.Support;
using ZhongWenHub.Business.Teacher.Services;
using ZhongWenHub.Business.Users;
using ZhongWenHub.Data.Constants;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.Business;

public static class DependencyInjection
{
    public static IServiceCollection AddBusiness(this IServiceCollection services, IConfiguration configuration)
    {
        // Configure JWT Settings
        var jwtSettings = new JwtSettings();
        configuration.GetSection(JwtSettings.SectionName).Bind(jwtSettings);
        if (string.IsNullOrWhiteSpace(jwtSettings.Secret) || jwtSettings.Secret.Length < 32)
        {
            throw new InvalidOperationException(
                "Cấu hình 'JwtSettings:Secret' là bắt buộc và phải có độ dài tối thiểu 32 ký tự (256-bit). " +
                "Vui lòng cấu hình qua .NET User Secrets (Development) hoặc biến môi trường JwtSettings__Secret (Production/Testing). " +
                "Không được đặt secret thật trong appsettings.json.");
        }
        services.Configure<JwtSettings>(options =>
        {
            options.Secret = jwtSettings.Secret;
            options.Issuer = jwtSettings.Issuer;
            options.Audience = jwtSettings.Audience;
            options.AccessTokenExpirationMinutes = jwtSettings.AccessTokenExpirationMinutes;
            options.RefreshTokenExpirationDays = jwtSettings.RefreshTokenExpirationDays;
            options.RefreshTokenExpirationDaysRememberMe = jwtSettings.RefreshTokenExpirationDaysRememberMe;
        });

        // Configure Authentication
        var key = Encoding.UTF8.GetBytes(jwtSettings.Secret);
        services.AddAuthentication(options =>
        {
            options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
            options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
        })
        .AddJwtBearer(options =>
        {
            options.RequireHttpsMetadata = false;
            options.SaveToken = true;
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = new SymmetricSecurityKey(key),
                ValidateIssuer = true,
                ValidIssuer = jwtSettings.Issuer,
                ValidateAudience = true,
                ValidAudience = jwtSettings.Audience,
                ValidateLifetime = true,
                ClockSkew = TimeSpan.Zero
            };
            options.Events = new JwtBearerEvents
            {
                OnTokenValidated = async context =>
                {
                    var userIdStr = context.Principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value
                        ?? context.Principal?.FindFirst("sub")?.Value;

                    if (!Guid.TryParse(userIdStr, out var userId))
                    {
                        context.Fail("Mã người dùng không hợp lệ trong token.");
                        return;
                    }

                    var dbContext = context.HttpContext.RequestServices.GetRequiredService<ApplicationDbContext>();
                    var user = await dbContext.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);

                    if (user == null || user.IsDeleted || user.Status != UserStatus.ACTIVE)
                    {
                        context.Fail("Tài khoản đã bị xóa, khóa hoặc không hoạt động.");
                        return;
                    }

                    var tokenStamp = context.Principal?.FindFirst("security_stamp")?.Value;
                    if (string.IsNullOrWhiteSpace(user.SecurityStamp) ||
                        string.IsNullOrWhiteSpace(tokenStamp) ||
                        !string.Equals(tokenStamp, user.SecurityStamp, StringComparison.Ordinal))
                    {
                        context.Fail("Phiên làm việc đã bị hủy do thay đổi trạng thái hoặc quyền tài khoản.");
                        return;
                    }

                    // Dynamically synchronize current active roles from database
                    var currentRoles = await (from ur in dbContext.UserRoles.AsNoTracking()
                                              join r in dbContext.Roles.AsNoTracking() on ur.RoleId equals r.Id
                                              where ur.UserId == userId
                                              select r.Name).ToListAsync();

                    var allowedRoles = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
                    {
                        RoleConstants.Admin, RoleConstants.ContentManager, RoleConstants.Teacher, RoleConstants.Student
                    };
                    if (currentRoles.Count != 1 || currentRoles[0] is null || !allowedRoles.Contains(currentRoles[0]))
                    {
                        context.Fail("Tài khoản phải có chính xác một vai trò hợp lệ.");
                        return;
                    }

                    if (context.Principal?.Identity is ClaimsIdentity identity)
                    {
                        var existingRoleClaims = identity.FindAll(ClaimTypes.Role)
                            .Concat(identity.FindAll("role"))
                            .Concat(identity.FindAll("roles"))
                            .ToList();

                        foreach (var rc in existingRoleClaims)
                        {
                            identity.RemoveClaim(rc);
                        }

                        foreach (var r in currentRoles)
                        {
                            if (r != null)
                            {
                                identity.AddClaim(new Claim(ClaimTypes.Role, r));
                                identity.AddClaim(new Claim("role", r));
                                identity.AddClaim(new Claim("roles", r));
                            }
                        }
                    }
                }
            };
        });

        // Configure Policy-Based Authorization
        services.AddAuthorization(options =>
        {
            options.AddPolicy(PolicyConstants.AdminAccess, policy =>
                policy.RequireRole(RoleConstants.Admin));

            options.AddPolicy(PolicyConstants.ContentManagementAccess, policy =>
                policy.RequireRole(RoleConstants.ContentManager));

            options.AddPolicy(PolicyConstants.TeacherAccess, policy =>
                policy.RequireRole(RoleConstants.Teacher));

            options.AddPolicy(PolicyConstants.StudentAccess, policy =>
                policy.RequireRole(RoleConstants.Student));

            options.AddPolicy(PolicyConstants.SystemSettingsManage, policy =>
                policy.RequireRole(RoleConstants.Admin));

            options.AddPolicy(PolicyConstants.UserManagementAccess, policy =>
                policy.RequireRole(RoleConstants.Admin));

            options.AddPolicy(PolicyConstants.QuestionBankReadAccess, policy =>
                policy.RequireRole(RoleConstants.ContentManager, RoleConstants.Teacher));
        });

        // Business Services
        services.AddHttpContextAccessor();
        services.AddScoped<IJwtTokenService, JwtTokenService>();
        services.AddScoped<IPasswordResetEmailSender, PasswordResetEmailSender>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IAdminUserService, AdminUserService>();
        services.AddScoped<IAdminOperationsService, AdminOperationsService>();
        services.AddScoped<IAdminSupportEmailSender, AdminSupportEmailSender>();
        services.AddScoped<ICurrentUserService, CurrentUserService>();
        services.AddScoped<ILearningService, LearningService>();
        services.AddScoped<ISubscriptionService, SubscriptionService>();
        services.AddScoped<ZhongWenHub.Business.Wallet.IWalletService, ZhongWenHub.Business.Wallet.WalletService>();
        services.AddScoped<ZhongWenHub.Business.Wallet.IVietQrPaymentService, ZhongWenHub.Business.Wallet.VietQrPaymentService>();
        services.AddScoped<ZhongWenHub.Business.AILearning.Services.Companion.IAILearningCompanionService, ZhongWenHub.Business.AILearning.Services.Companion.AILearningCompanionService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<ISupportTicketService, SupportTicketService>();
        services.AddScoped<ISupportWorkspaceService, SupportWorkspaceService>();
        services.AddScoped<IContentService, ContentService>();
        services.AddScoped<ILessonPracticeGradingService, LessonPracticeGradingService>();
        services.AddScoped<ZhongWenHub.Business.Content.Excel.IContentExcelService, ZhongWenHub.Business.Content.Excel.ContentExcelService>();
        services.AddScoped<IExamService, ExamService>();
        services.AddScoped<IQuestionBankService, QuestionBankService>();
        services.AddScoped<ITeacherClassService, TeacherClassService>();
        services.AddScoped<ITeacherCalendarService, TeacherCalendarService>();
        services.AddScoped<ITeacherStudentService, TeacherStudentService>();
        services.AddScoped<ITeacherLessonService, TeacherLessonService>();
        services.AddScoped<ITeacherCurriculumService, TeacherCurriculumService>();
        services.AddScoped<ITeacherAnalyticsService, TeacherAnalyticsService>();
        services.AddScoped<ITeachingPackageService, TeachingPackageService>();
        services.AddScoped<ITeacherAttendanceService, TeacherAttendanceService>();
        services.AddScoped<ITeacherAssignmentService, TeacherAssignmentService>();
        services.AddScoped<IStudentHomeworkService, StudentHomeworkService>();
        services.Configure<VideoStorageOptions>(configuration.GetSection(VideoStorageOptions.SectionName));
        services.AddHttpClient<VideoStorageService>();
        services.AddScoped<IVideoStorageService, VideoStorageService>();
        services.AddScoped<IUploadAssetService, UploadAssetService>();
        services.AddScoped<IStorageCleanupService, StorageCleanupService>();
        services.AddScoped<ILearningVideoService, LearningVideoService>();
        services.AddHostedService<VideoStorageCleanupWorker>();
        services.AddSingleton<IDateTimeProvider, DateTimeProvider>();

        // AI Tutor, Provider Layer & AI Learning Engine V1
        services.Configure<GeminiOptions>(configuration.GetSection(GeminiOptions.SectionName));
        services.AddHttpClient<GeminiProvider>()
            .ConfigurePrimaryHttpMessageHandler(() => AiEndpointSafetyGuard.CreatePinnedPublicHttpHandler());
        services.AddHttpClient<OpenAICompatibleProvider>()
            .ConfigurePrimaryHttpMessageHandler(() => AiEndpointSafetyGuard.CreatePinnedPublicHttpHandler());
        services.AddSingleton<MockAIProvider>();
        services.AddScoped<IAIProvider, ConfigurableAIProvider>();
        services.AddScoped<IAIUsageLogger, EfAIUsageLogger>();
        services.AddScoped<IAITutorContextVerifier, EfAITutorContextVerifier>();
        services.AddScoped<IAITutorService, AITutorService>();
        services.AddScoped<IAIConversationService, AIConversationService>();
        services.AddScoped<IAIExerciseService, AIExerciseService>();
        services.AddScoped<IAIErrorAnalysisService, AIErrorAnalysisService>();
        services.AddScoped<IPersonalizedLearningService, PersonalizedLearningService>();
        services.AddScoped<ICompetencyProfileService, CompetencyProfileService>();
        services.AddScoped<IRecommendationEngineV2, RecommendationEngineV2>();
        services.AddScoped<IDiagnosticAssessmentService, DiagnosticAssessmentService>();
        services.AddScoped<ZhongWenHub.Business.AILearning.Services.LearningPath.ILearningPathService, ZhongWenHub.Business.AILearning.Services.LearningPath.LearningPathService>();
        services.AddScoped<SpeechProviderProfileResolver>();
        services.AddSingleton<IYouTubeTranscriptImportService, YouTubeTranscriptImportService>();
        services.AddHttpClient<ISpeechRecognitionService, GeminiSpeechRecognitionService>();
        services.AddHttpClient<IVideoSubtitleGenerationService, GeminiVideoSubtitleGenerationService>()
            .ConfigureHttpClient(client => client.Timeout = Timeout.InfiniteTimeSpan)
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
        services.AddHttpClient<ITextToSpeechService, GeminiTextToSpeechService>();
        services.AddScoped<IAIPronunciationService, AIPronunciationService>();
        services.AddScoped<IAISpeakingService, AISpeakingService>();

        services.AddScoped<ZhongWenHub.Business.Wallet.IVietQrPaymentService, ZhongWenHub.Business.Wallet.VietQrPaymentService>();
        services.Configure<SePayOptions>(configuration.GetSection(SePayOptions.SectionName));
        services.AddHttpClient<ISePayTransactionClient, SePayTransactionClient>((provider, client) =>
        {
            var cfg = provider.GetRequiredService<Microsoft.Extensions.Options.IOptions<SePayOptions>>().Value;
            client.Timeout = TimeSpan.FromSeconds(Math.Clamp(cfg.RequestTimeoutSeconds, 5, 60));
        });
        services.AddScoped<ISePayPollingService, SePayPollingService>();
        services.AddHostedService<SePayPollingWorker>();

        return services;
    }
}

