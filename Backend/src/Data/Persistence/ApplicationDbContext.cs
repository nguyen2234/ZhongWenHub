using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using ZhongWenHub.Data.Entities;
using ZhongWenHub.Data.Entities.AI;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Entities.Learning;
using ZhongWenHub.Data.Entities.Teacher;

namespace ZhongWenHub.Data.Persistence;

public class ApplicationDbContext : IdentityDbContext<ApplicationUser, ApplicationRole, Guid,
    IdentityUserClaim<Guid>, IdentityUserRole<Guid>, IdentityUserLogin<Guid>,
    IdentityRoleClaim<Guid>, IdentityUserToken<Guid>>
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<AuthAuditRecord> AuthAuditRecords => Set<AuthAuditRecord>();
    public DbSet<StudentLearningProfile> StudentLearningProfiles => Set<StudentLearningProfile>();
    public DbSet<StudentLessonProgress> StudentLessonProgresses => Set<StudentLessonProgress>();
    public DbSet<StudentPracticeAttempt> StudentPracticeAttempts => Set<StudentPracticeAttempt>();
    public DbSet<CompetencySessionSnapshot> CompetencySessionSnapshots => Set<CompetencySessionSnapshot>();
    public DbSet<StudentDailyActivity> StudentDailyActivities => Set<StudentDailyActivity>();
    public DbSet<StudentVocabularyProgress> StudentVocabularyProgresses => Set<StudentVocabularyProgress>();
    public DbSet<StudentXpTransaction> StudentXpTransactions => Set<StudentXpTransaction>();
    public DbSet<StudentLearningGoalEntity> StudentLearningGoals => Set<StudentLearningGoalEntity>();
    public DbSet<PersonalizedLearningPathEntity> PersonalizedLearningPaths => Set<PersonalizedLearningPathEntity>();
    public DbSet<LearningPathMilestoneEntity> LearningPathMilestones => Set<LearningPathMilestoneEntity>();
    public DbSet<DailyLearningTaskEntity> DailyLearningTasks => Set<DailyLearningTaskEntity>();

    // Content Management DbSets
    public DbSet<CourseEntity> Courses => Set<CourseEntity>();
    public DbSet<UnitEntity> Units => Set<UnitEntity>();
    public DbSet<LessonEntity> Lessons => Set<LessonEntity>();
    public DbSet<VocabularyEntity> Vocabularies => Set<VocabularyEntity>();
    public DbSet<LessonVocabularyEntity> LessonVocabularies => Set<LessonVocabularyEntity>();
    public DbSet<GrammarPointEntity> GrammarPoints => Set<GrammarPointEntity>();
    public DbSet<ExerciseEntity> Exercises => Set<ExerciseEntity>();
    public DbSet<HanziCharacterEntity> HanziCharacters => Set<HanziCharacterEntity>();
    public DbSet<HanziLevelRequirementEntity> HanziLevelRequirements => Set<HanziLevelRequirementEntity>();
    public DbSet<ExamEntity> Exams => Set<ExamEntity>();
    public DbSet<ExamQuestionEntity> ExamQuestions => Set<ExamQuestionEntity>();
    public DbSet<StudentExamAttempt> StudentExamAttempts => Set<StudentExamAttempt>();
    public DbSet<QuestionBankPracticeSessionEntity> QuestionBankPracticeSessions => Set<QuestionBankPracticeSessionEntity>();
    public DbSet<LearningVideo> LearningVideos => Set<LearningVideo>();
    public DbSet<VideoSubtitleSegment> VideoSubtitleSegments => Set<VideoSubtitleSegment>();
    public DbSet<VideoLearningProgress> VideoLearningProgress => Set<VideoLearningProgress>();
    public DbSet<VideoStorageCleanupJob> VideoStorageCleanupJobs => Set<VideoStorageCleanupJob>();
    public DbSet<VideoUploadAsset> VideoUploadAssets => Set<VideoUploadAsset>();
    public DbSet<ExcelImportPreviewEntity> ExcelImportPreviews => Set<ExcelImportPreviewEntity>();

    // Wallet & Subscription DbSets
    public DbSet<UserWallet> UserWallets => Set<UserWallet>();
    public DbSet<WalletTransaction> WalletTransactions => Set<WalletTransaction>();
    public DbSet<VietQrPaymentOrder> VietQrPaymentOrders => Set<VietQrPaymentOrder>();
    public DbSet<SePayTransaction> SePayTransactions => Set<SePayTransaction>();
    public DbSet<WalletWithdrawalRequest> WalletWithdrawalRequests => Set<WalletWithdrawalRequest>();
    public DbSet<UserSubscription> UserSubscriptions => Set<UserSubscription>();

    // AI Learning Engine DbSets
    public DbSet<AiConversationSession> AiConversationSessions => Set<AiConversationSession>();
    public DbSet<AiMessage> AiMessages => Set<AiMessage>();
    public DbSet<AiGeneratedExercise> AiGeneratedExercises => Set<AiGeneratedExercise>();
    public DbSet<AiExerciseAttempt> AiExerciseAttempts => Set<AiExerciseAttempt>();
    public DbSet<AiSpeakingAttempt> AiSpeakingAttempts => Set<AiSpeakingAttempt>();
    public DbSet<LearningSkillStatistic> LearningSkillStatistics => Set<LearningSkillStatistic>();
    public DbSet<AiUsageLog> AiUsageLogs => Set<AiUsageLog>();

    // Support & Notification DbSets
    public DbSet<SystemSetting> SystemSettings => Set<SystemSetting>();
    public DbSet<SupportTicket> SupportTickets => Set<SupportTicket>();
    public DbSet<SupportKnowledgeArticle> SupportKnowledgeArticles => Set<SupportKnowledgeArticle>();
    public DbSet<SupportResponseTemplate> SupportResponseTemplates => Set<SupportResponseTemplate>();
    public DbSet<SupportAuditLog> SupportAuditLogs => Set<SupportAuditLog>();
    public DbSet<UserNotification> UserNotifications => Set<UserNotification>();

    // Teacher & Class Management DbSets
    public DbSet<TeachingClass> TeachingClasses => Set<TeachingClass>();
    public DbSet<TeachingPackage> TeachingPackages => Set<TeachingPackage>();
    public DbSet<TeachingPackageEnrollment> TeachingPackageEnrollments => Set<TeachingPackageEnrollment>();
    public DbSet<TeachingClassMember> TeachingClassMembers => Set<TeachingClassMember>();
    public DbSet<TeachingClassSchedule> TeachingClassSchedules => Set<TeachingClassSchedule>();
    public DbSet<TeachingClassAttendance> TeachingClassAttendances => Set<TeachingClassAttendance>();
    public DbSet<TeachingAssignment> TeachingAssignments => Set<TeachingAssignment>();
    public DbSet<AssignmentQuestion> AssignmentQuestions => Set<AssignmentQuestion>();
    public DbSet<AssignmentTarget> AssignmentTargets => Set<AssignmentTarget>();
    public DbSet<StudentAssignmentSubmission> StudentAssignmentSubmissions => Set<StudentAssignmentSubmission>();
    public DbSet<TeacherLessonPlan> TeacherLessonPlans => Set<TeacherLessonPlan>();
    public DbSet<TeacherLessonSnapshot> TeacherLessonSnapshots => Set<TeacherLessonSnapshot>();
    public DbSet<TeacherStudentNote> TeacherStudentNotes => Set<TeacherStudentNote>();
    public DbSet<TeacherCurriculum> TeacherCurricula => Set<TeacherCurriculum>();
    public DbSet<TeacherCurriculumLesson> TeacherCurriculumLessons => Set<TeacherCurriculumLesson>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<SePayTransaction>(entity =>
        {
            entity.HasIndex(e => e.ProviderTransactionId).IsUnique();
            entity.HasIndex(e => e.VietQrPaymentOrderId);
            entity.HasIndex(e => new { e.MatchStatus, e.TransactionAt });
            entity.HasOne<VietQrPaymentOrder>().WithMany().HasForeignKey(e => e.VietQrPaymentOrderId).OnDelete(DeleteBehavior.SetNull);
        });

        builder.Entity<WalletWithdrawalRequest>(entity =>
        {
            entity.HasIndex(x => x.UserId);
            entity.HasIndex(x => x.Status);
            entity.HasIndex(x => new { x.UserId, x.IdempotencyKey }).IsUnique().HasFilter("[IdempotencyKey] IS NOT NULL");
            entity.HasIndex(x => x.PayoutTransactionReference).IsUnique().HasFilter("[PayoutTransactionReference] IS NOT NULL");
            entity.HasOne<UserWallet>().WithMany().HasForeignKey(x => x.WalletId).OnDelete(DeleteBehavior.NoAction);
            entity.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.NoAction);
        });

        builder.Entity<VietQrPaymentOrder>(entity =>
        {
            entity.HasIndex(e => e.OrderCode).IsUnique();
            entity.HasIndex(e => new { e.UserId, e.IdempotencyKey }).IsUnique().HasFilter("[IdempotencyKey] IS NOT NULL");
            entity.HasIndex(e => e.BankTransactionReference)
                .IsUnique()
                .HasFilter("[BankTransactionReference] IS NOT NULL");
            entity.HasIndex(e => e.RefundReference)
                .IsUnique()
                .HasFilter("[RefundReference] IS NOT NULL");
            entity.HasIndex(e => new { e.UserId, e.TargetType, e.TargetId })
                .IsUnique()
                .HasFilter("[Status] IN ('PENDING', 'AWAITING_VERIFICATION')");
        });

        // Customize Identity Table Names for SQL Server
        builder.Entity<ApplicationUser>(b =>
        {
            b.ToTable("users");
            b.Property(u => u.DisplayName).HasMaxLength(100).IsRequired();
            b.Property(u => u.AvatarUrl).HasColumnType("nvarchar(max)");
            b.Property(u => u.Status)
                .HasConversion(
                    v => v.ToString(),
                    v => Enum.Parse<UserStatus>(v))
                .HasMaxLength(30)
                .IsRequired();
            b.Property(u => u.LockReason).HasMaxLength(500);
            b.Property(u => u.LockedAt).HasColumnType("datetime2");
            b.Property(u => u.Notes).HasMaxLength(1000);
            b.Property(u => u.CurrentHskLevel).HasMaxLength(20).HasDefaultValue("HSK 1");
            b.Property(u => u.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(u => u.UpdatedAt).HasColumnType("datetime2");
            b.Property(u => u.LastLoginAt).HasColumnType("datetime2");
            b.Property(u => u.DeletedAt).HasColumnType("datetime2");
            b.Property(u => u.IsDeleted).HasDefaultValue(false);

            b.HasQueryFilter(u => !u.IsDeleted);
        });

        builder.Entity<ApplicationRole>(b =>
        {
            b.ToTable("roles");
            b.Property(r => r.Description).HasMaxLength(255);
        });

        builder.Entity<IdentityUserRole<Guid>>(b =>
        {
            b.ToTable("user_roles");
        });

        builder.Entity<IdentityUserClaim<Guid>>(b =>
        {
            b.ToTable("user_claims");
        });

        builder.Entity<IdentityUserLogin<Guid>>(b =>
        {
            b.ToTable("user_logins");
        });

        builder.Entity<IdentityRoleClaim<Guid>>(b =>
        {
            b.ToTable("role_claims");
        });

        builder.Entity<IdentityUserToken<Guid>>(b =>
        {
            b.ToTable("user_tokens");
        });

        // RefreshTokens Configuration
        builder.Entity<RefreshToken>(b =>
        {
            b.ToTable("refresh_tokens");
            b.HasKey(rt => rt.Id);
            b.Property(rt => rt.TokenHash).HasMaxLength(128).IsRequired();
            b.Property(rt => rt.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(rt => rt.ExpiresAt).HasColumnType("datetime2").IsRequired();
            b.Property(rt => rt.RevokedAt).HasColumnType("datetime2");
            b.Property(rt => rt.UpdatedAt).HasColumnType("datetime2");
            b.Property(rt => rt.CreatedByIp).HasMaxLength(50);
            b.Property(rt => rt.RevokedByIp).HasMaxLength(50);
            b.Property(rt => rt.RevocationReason).HasMaxLength(255);
            b.Property(rt => rt.ReplacedByTokenHash).HasMaxLength(128);

            b.HasIndex(rt => rt.TokenHash).HasDatabaseName("idx_refresh_tokens_hash");
            b.HasIndex(rt => rt.UserId).HasDatabaseName("idx_refresh_tokens_user_id");
            b.HasIndex(rt => new { rt.UserId, rt.ExpiresAt }).HasDatabaseName("idx_refresh_tokens_user_expiry");
        });

        // AuthAuditRecord Configuration
        builder.Entity<AuthAuditRecord>(b =>
        {
            b.ToTable("auth_audit_records");
            b.HasKey(a => a.Id);
            b.Property(a => a.Action).HasMaxLength(50).IsRequired();
            b.Property(a => a.Username).HasMaxLength(100);
            b.Property(a => a.IpAddress).HasMaxLength(50);
            b.Property(a => a.UserAgent).HasMaxLength(500);
            b.Property(a => a.Details).HasMaxLength(1000);
            b.Property(a => a.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(a => a.UpdatedAt).HasColumnType("datetime2");

            b.HasIndex(a => a.UserId).HasDatabaseName("idx_audit_records_user_id");
            b.HasIndex(a => a.CreatedAt).HasDatabaseName("idx_audit_records_created_at");
        });

        // StudentLearningProfile Configuration
        builder.Entity<StudentLearningProfile>(b =>
        {
            b.ToTable("student_learning_profiles");
            b.HasKey(p => p.Id);
            b.Property(p => p.CurrentLessonId).HasMaxLength(50).IsRequired();
            b.Property(p => p.LastActivityDate).HasMaxLength(10).IsRequired();
            b.Property(p => p.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(p => p.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(p => p.User)
                .WithMany()
                .HasForeignKey(p => p.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(p => p.User).IsRequired(false);

            b.HasIndex(p => p.UserId).IsUnique().HasDatabaseName("idx_student_learning_profiles_user_id");
        });

        // StudentLessonProgress Configuration
        builder.Entity<StudentLessonProgress>(b =>
        {
            b.ToTable("student_lesson_progress");
            b.HasKey(p => p.Id);
            b.Property(p => p.LessonId).HasMaxLength(50).IsRequired();
            b.Property(p => p.Status).HasMaxLength(20).IsRequired();
            b.Property(p => p.CompletedAt).HasColumnType("datetime2");
            b.Property(p => p.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(p => p.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(p => p.User)
                .WithMany()
                .HasForeignKey(p => p.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(p => p.User).IsRequired(false);

            b.HasIndex(p => new { p.UserId, p.LessonId })
                .IsUnique()
                .HasDatabaseName("idx_student_lesson_progress_user_lesson");
        });

        // StudentPracticeAttempt Configuration
        builder.Entity<StudentPracticeAttempt>(b =>
        {
            b.ToTable("student_practice_attempts");
            b.HasKey(p => p.Id);
            b.Property(p => p.ExerciseId).HasMaxLength(100).IsRequired();
            b.Property(p => p.QuestionId).HasMaxLength(100);
            b.Property(p => p.KnowledgePointId).HasMaxLength(100).IsRequired();
            b.Property(p => p.TopicTitle).HasMaxLength(200).IsRequired();
            b.Property(p => p.Category).HasMaxLength(50).IsRequired();
            b.Property(p => p.UserAnswer).HasMaxLength(500).IsRequired();
            b.Property(p => p.SessionId).HasMaxLength(80);
            b.Property(p => p.SelectionChangeCount).HasDefaultValue(0);
            b.Property(p => p.AnswerRevisionCount).HasDefaultValue(0);
            b.Property(p => p.HintOpenCount).HasDefaultValue(0);
            b.Property(p => p.WasSkipped).HasDefaultValue(false);
            b.Property(p => p.AttemptedAt).HasColumnType("datetime2").IsRequired();
            b.Property(p => p.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(p => p.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(p => p.User)
                .WithMany()
                .HasForeignKey(p => p.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(p => p.User).IsRequired(false);

            b.HasIndex(p => new { p.UserId, p.AttemptedAt })
                .HasDatabaseName("idx_practice_attempts_user_attempted");
            b.HasIndex(p => new { p.UserId, p.HskLevel, p.IsCorrect })
                .HasDatabaseName("idx_practice_attempts_user_hsk_correct");
        });

        // StudentDailyActivity Configuration
        builder.Entity<StudentDailyActivity>(b =>
        {
            b.ToTable("student_daily_activities");
            b.HasKey(a => a.Id);
            b.Property(a => a.ActivityDate).HasMaxLength(10).IsRequired();
            b.Property(a => a.CompletedLessonsJson).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(a => a.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(a => a.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(a => a.User)
                .WithMany()
                .HasForeignKey(a => a.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(a => a.User).IsRequired(false);

            b.HasIndex(a => new { a.UserId, a.ActivityDate })
                .IsUnique()
                .HasDatabaseName("idx_daily_activities_user_date");
        });

        // StudentVocabularyProgress Configuration
        builder.Entity<StudentVocabularyProgress>(b =>
        {
            b.ToTable("student_vocabulary_progress");
            b.HasKey(v => v.Id);
            b.Property(v => v.VocabularyId).HasMaxLength(100).IsRequired();
            b.Property(v => v.Hanzi).HasMaxLength(50);
            b.Property(v => v.Pinyin).HasMaxLength(100);
            b.Property(v => v.Status).HasMaxLength(20).IsRequired();
            b.Property(v => v.FirstLearnedAt).HasColumnType("datetime2").IsRequired();
            b.Property(v => v.LastReviewedAt).HasColumnType("datetime2").IsRequired();
            b.Property(v => v.NextReviewAt).HasColumnType("datetime2").IsRequired();
            b.Property(v => v.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(v => v.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(v => v.User)
                .WithMany()
                .HasForeignKey(v => v.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(v => v.User).IsRequired(false);

            b.HasIndex(v => new { v.UserId, v.VocabularyId })
                .IsUnique()
                .HasDatabaseName("idx_vocabulary_progress_user_vocab");
        });

        // StudentXpTransaction Configuration
        builder.Entity<StudentXpTransaction>(b =>
        {
            b.ToTable("student_xp_transactions");
            b.HasKey(x => x.Id);
            b.Property(x => x.EventId).HasMaxLength(150).IsRequired();
            b.Property(x => x.Source).HasMaxLength(50).IsRequired();
            b.Property(x => x.Description).HasMaxLength(255);
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(x => x.User).IsRequired(false);

            b.HasIndex(x => new { x.UserId, x.EventId })
                .IsUnique()
                .HasDatabaseName("idx_xp_transactions_user_event");
        });

        // Course Configuration
        builder.Entity<CourseEntity>(b =>
        {
            b.ToTable("courses");
            b.HasKey(c => c.Id);
            b.Property(c => c.Code).HasMaxLength(50).IsRequired();
            b.Property(c => c.Title).HasMaxLength(150).IsRequired();
            b.Property(c => c.Description).HasMaxLength(1000);
            b.Property(c => c.Status).HasMaxLength(20).IsRequired().HasDefaultValue("PUBLISHED");
            b.Property(c => c.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(c => c.UpdatedAt).HasColumnType("datetime2");

            b.HasIndex(c => c.Code).IsUnique().HasDatabaseName("idx_courses_code");
            b.HasIndex(c => c.HskLevel).HasDatabaseName("idx_courses_hsk_level");
        });

        // Unit Configuration
        builder.Entity<UnitEntity>(b =>
        {
            b.ToTable("units");
            b.HasKey(u => u.Id);
            b.Property(u => u.TitleZh).HasMaxLength(150).IsRequired();
            b.Property(u => u.TitleVi).HasMaxLength(150).IsRequired();
            b.Property(u => u.Description).HasMaxLength(1000);
            b.Property(u => u.Status).HasMaxLength(20).IsRequired().HasDefaultValue("PUBLISHED");
            b.Property(u => u.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(u => u.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(u => u.Course)
                .WithMany(c => c.Units)
                .HasForeignKey(u => u.CourseId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasIndex(u => new { u.CourseId, u.UnitNumber }).IsUnique().HasDatabaseName("idx_units_course_number");
            b.HasIndex(u => u.Status).HasDatabaseName("idx_units_status");
        });

        // Lesson Configuration
        builder.Entity<LessonEntity>(b =>
        {
            b.ToTable("lessons");
            b.HasKey(l => l.Id);
            b.Property(l => l.TitleZh).HasMaxLength(150).IsRequired();
            b.Property(l => l.TitleVi).HasMaxLength(150).IsRequired();
            b.Property(l => l.Pinyin).HasMaxLength(150);
            b.Property(l => l.Summary).HasMaxLength(1000);
            b.Property(l => l.DialogueJson).HasColumnType("nvarchar(max)");
            b.Property(l => l.ListeningJson).HasColumnType("nvarchar(max)");
            b.Property(l => l.Status).HasMaxLength(20).IsRequired().HasDefaultValue("PUBLISHED");
            b.Property(l => l.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(l => l.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(l => l.Course)
                .WithMany(c => c.Lessons)
                .HasForeignKey(l => l.CourseId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(l => l.Unit)
                .WithMany(u => u.Lessons)
                .HasForeignKey(l => l.UnitId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasIndex(l => new { l.CourseId, l.LessonNumber }).IsUnique().HasDatabaseName("idx_lessons_course_number");
            b.HasIndex(l => l.Status).HasDatabaseName("idx_lessons_status");
        });

        // Vocabulary Configuration
        builder.Entity<VocabularyEntity>(b =>
        {
            b.ToTable("vocabularies");
            b.HasKey(v => v.Id);
            b.Property(v => v.Hanzi).HasMaxLength(50).IsRequired();
            b.Property(v => v.Traditional).HasMaxLength(50);
            b.Property(v => v.Pinyin).HasMaxLength(100).IsRequired();
            b.Property(v => v.MeaningVi).HasMaxLength(255).IsRequired(false);
            b.Property(v => v.SuggestedMeaningVi).HasMaxLength(1000);
            b.Property(v => v.MeaningEn).HasMaxLength(255);
            b.Property(v => v.PartOfSpeech).HasMaxLength(50);
            b.Property(v => v.AudioUrl).HasMaxLength(500);
            b.Property(v => v.ExamplesJson).HasColumnType("nvarchar(max)");
            b.Property(v => v.Status).HasMaxLength(20).IsRequired().HasDefaultValue("PUBLISHED");
            b.Property(v => v.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(v => v.UpdatedAt).HasColumnType("datetime2");

            b.Property(v => v.SourceDataset).HasMaxLength(100);
            b.Property(v => v.SourceEntryId).HasMaxLength(50);
            b.Property(v => v.SourceId).HasMaxLength(50);
            b.Property(v => v.Entry).HasMaxLength(100);
            b.Property(v => v.Homograph).HasMaxLength(20);
            b.Property(v => v.LevelLabel).HasMaxLength(50);
            b.Property(v => v.SourcePdfPage).HasColumnType("int");
            b.Property(v => v.ReviewNotes).HasMaxLength(1000);
            b.Property(v => v.NormalizedPinyin).HasMaxLength(100).IsRequired().HasDefaultValue("");
            b.Property(v => v.NormalizedHomograph).HasMaxLength(20).IsRequired().HasDefaultValue("");

            b.HasOne(v => v.Lesson)
                .WithMany(l => l.Vocabularies)
                .HasForeignKey(v => v.LessonId)
                .OnDelete(DeleteBehavior.SetNull);

            b.HasIndex(v => v.HskLevel).HasDatabaseName("idx_vocabularies_hsk_level");
            b.HasIndex(v => v.Hanzi).HasDatabaseName("idx_vocabularies_hanzi");
            b.HasIndex(v => v.Status).HasDatabaseName("idx_vocabularies_status");
            b.HasIndex(v => v.SourceId).HasDatabaseName("idx_vocabularies_source_id");
            b.HasIndex(v => new { v.SourceDataset, v.SourceEntryId }).HasDatabaseName("idx_vocabularies_source_dataset_entry");
            b.HasIndex(v => new { v.HskLevel, v.Hanzi, v.Pinyin, v.Homograph }).HasDatabaseName("idx_vocabularies_lookup");
            b.HasIndex(v => new { v.HskLevel, v.Hanzi, v.NormalizedPinyin, v.NormalizedHomograph })
                .IsUnique()
                .HasFilter("[Status] <> N'ARCHIVED'")
                .HasDatabaseName("UQ_vocabularies_active_canonical_key");
        });

        // LessonVocabulary Many-to-Many Join Configuration
        builder.Entity<LessonVocabularyEntity>(b =>
        {
            b.ToTable("lesson_vocabularies");
            b.HasKey(lv => new { lv.LessonId, lv.VocabularyId });
            b.Property(lv => lv.SortOrder).HasDefaultValue(0);
            b.Property(lv => lv.CreatedAt).HasColumnType("datetime2").IsRequired();

            b.HasOne(lv => lv.Lesson)
                .WithMany(l => l.LessonVocabularies)
                .HasForeignKey(lv => lv.LessonId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasOne(lv => lv.Vocabulary)
                .WithMany(v => v.LessonVocabularies)
                .HasForeignKey(lv => lv.VocabularyId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasIndex(lv => lv.VocabularyId).HasDatabaseName("idx_lesson_vocabularies_vocabulary_id");
        });

        // GrammarPoint Configuration
        builder.Entity<GrammarPointEntity>(b =>
        {
            b.ToTable("grammar_points");
            b.HasKey(g => g.Id);
            b.Property(g => g.Code).HasMaxLength(50).IsRequired();
            b.Property(g => g.Title).HasMaxLength(150).IsRequired();
            b.Property(g => g.PinyinTitle).HasMaxLength(150).IsRequired();
            b.Property(g => g.Category).HasMaxLength(50).IsRequired();
            b.Property(g => g.StructureFormula).HasMaxLength(255).IsRequired();
            b.Property(g => g.Explanation).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(g => g.Difficulty).HasMaxLength(30).IsRequired();
            b.Property(g => g.ExamplesJson).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(g => g.PracticeJson).HasColumnType("nvarchar(max)");
            b.Property(g => g.Status).HasMaxLength(20).IsRequired().HasDefaultValue("PUBLISHED");
            b.Property(g => g.GrammarType).HasMaxLength(100);
            b.Property(g => g.CategoryType).HasMaxLength(100);
            b.Property(g => g.RawExplanationCn).HasColumnType("nvarchar(max)");
            b.Property(g => g.SourceDataset).HasMaxLength(100);
            b.Property(g => g.SourceEntryId).HasMaxLength(50);
            b.Property(g => g.ReviewNotes).HasMaxLength(1000);

            b.Property(g => g.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(g => g.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(g => g.Lesson)
                .WithMany(l => l.GrammarPoints)
                .HasForeignKey(g => g.LessonId)
                .OnDelete(DeleteBehavior.SetNull);

            b.HasIndex(g => g.Code).IsUnique().HasDatabaseName("idx_grammar_points_code");
            b.HasIndex(g => g.HskLevel).HasDatabaseName("idx_grammar_points_hsk_level");
            b.HasIndex(g => g.Status).HasDatabaseName("idx_grammar_points_status");
            b.HasIndex(g => new { g.SourceDataset, g.SourceEntryId }).HasDatabaseName("idx_grammar_points_source_entry");
        });

        // HanziCharacter Configuration
        builder.Entity<HanziCharacterEntity>(b =>
        {
            b.ToTable("hanzi_characters");
            b.HasKey(h => h.Id);
            b.Property(h => h.Character).HasMaxLength(10).IsRequired();
            b.Property(h => h.Pinyin).HasMaxLength(100);
            b.Property(h => h.SinoVietnamese).HasMaxLength(100);
            b.Property(h => h.MeaningVi).HasMaxLength(500);
            b.Property(h => h.Radical).HasMaxLength(10);
            b.Property(h => h.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(h => h.UpdatedAt).HasColumnType("datetime2");

            b.HasIndex(h => h.Character).IsUnique().HasDatabaseName("idx_hanzi_characters_character");
            b.HasIndex(h => h.FirstHskLevel).HasDatabaseName("idx_hanzi_characters_first_level");
        });

        // HanziLevelRequirement Configuration
        builder.Entity<HanziLevelRequirementEntity>(b =>
        {
            b.ToTable("hanzi_level_requirements");
            b.HasKey(r => r.Id);
            b.Property(r => r.Character).HasMaxLength(10).IsRequired();
            b.Property(r => r.TypeName).HasMaxLength(50).IsRequired();
            b.Property(r => r.SourceDataset).HasMaxLength(100);
            b.Property(r => r.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(r => r.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(r => r.CharacterEntity)
                .WithMany(h => h.LevelRequirements)
                .HasForeignKey(r => r.CharacterId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasIndex(r => new { r.Character, r.HskLevel, r.Type }).IsUnique().HasDatabaseName("idx_hanzi_req_char_level_type");
            b.HasIndex(r => new { r.HskLevel, r.Type }).HasDatabaseName("idx_hanzi_req_level_type");
        });

        // Exercise Configuration
        builder.Entity<ExerciseEntity>(b =>
        {
            b.ToTable("exercises");
            b.HasKey(e => e.Id);
            b.Property(e => e.Type).HasMaxLength(50).IsRequired();
            b.Property(e => e.Skill).HasMaxLength(50).IsRequired();
            b.Property(e => e.Title).HasMaxLength(255).IsRequired();
            b.Property(e => e.Instruction).HasMaxLength(500).IsRequired();
            b.Property(e => e.PromptHanzi).HasMaxLength(500);
            b.Property(e => e.PromptPinyin).HasMaxLength(500);
            b.Property(e => e.PromptVietnamese).HasMaxLength(500);
            b.Property(e => e.AudioUrl).HasMaxLength(500);
            b.Property(e => e.OptionsJson).HasColumnType("nvarchar(max)");
            b.Property(e => e.CorrectAnswer).HasMaxLength(500);
            b.Property(e => e.Explanation).HasMaxLength(1000);
            b.Property(e => e.Status).HasMaxLength(20).IsRequired().HasDefaultValue("PUBLISHED");
            b.Property(e => e.Difficulty).HasMaxLength(20).IsRequired().HasDefaultValue("MEDIUM");
            b.Property(e => e.Tags).HasMaxLength(500);
            b.Property(e => e.SourceId).HasMaxLength(200);
            b.Property(e => e.SourceLicense).HasMaxLength(100);
            b.Property(e => e.ReviewStatus).HasMaxLength(30).IsRequired().HasDefaultValue("DRAFT");
            b.Property(e => e.ContentHash).HasMaxLength(64);
            b.Property(e => e.ReviewNotes).HasMaxLength(1000);
            b.Property(e => e.ReviewedAt).HasColumnType("datetime2");
            b.Property(e => e.AdministrativeApprovalStatus).HasMaxLength(30).IsRequired().HasDefaultValue("NONE");
            b.Property(e => e.AdministrativeApprovalScope).HasMaxLength(120);
            b.Property(e => e.AdministrativeApprovalSource).HasMaxLength(120);
            b.Property(e => e.AdministrativeApprovalNotes).HasMaxLength(1000);
            b.Property(e => e.AdministrativeApprovedAt).HasColumnType("datetime2");
            b.Property(e => e.HumanAcademicReviewStatus).HasMaxLength(30).IsRequired().HasDefaultValue("NOT_REVIEWED");
            b.Property(e => e.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(e => e.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(e => e.Lesson)
                .WithMany(l => l.Exercises)
                .HasForeignKey(e => e.LessonId)
                .OnDelete(DeleteBehavior.SetNull);

            b.HasOne(e => e.GrammarPoint)
                .WithMany()
                .HasForeignKey(e => e.GrammarPointId)
                .OnDelete(DeleteBehavior.SetNull);

            b.HasOne(e => e.Vocabulary)
                .WithMany()
                .HasForeignKey(e => e.VocabularyId)
                .OnDelete(DeleteBehavior.SetNull);

            b.HasIndex(e => e.HskLevel).HasDatabaseName("idx_exercises_hsk_level");
            b.HasIndex(e => e.Skill).HasDatabaseName("idx_exercises_skill");
            b.HasIndex(e => e.Status).HasDatabaseName("idx_exercises_status");
            b.HasIndex(e => e.Type).HasDatabaseName("idx_exercises_type");
            b.HasIndex(e => e.ReviewStatus).HasDatabaseName("idx_exercises_review_status");
            b.HasIndex(e => e.VocabularyId).HasDatabaseName("idx_exercises_vocab_id");
            b.HasIndex(e => e.SourceId).HasDatabaseName("idx_exercises_source_id");
            b.HasIndex(e => e.ContentHash).HasDatabaseName("idx_exercises_content_hash");
            b.HasIndex(e => new { e.HskLevel, e.Skill, e.Difficulty, e.Status })
                .HasDatabaseName("idx_exercises_hsk_skill_diff_status");
            b.HasIndex(e => new { e.HskLevel, e.AdministrativeApprovalStatus })
                .HasDatabaseName("idx_exercises_hsk_admin_approval");
        });

        // Learning Videos Configuration
        builder.Entity<LearningVideo>(b =>
        {
            b.ToTable("learning_videos");
            b.HasKey(v => v.Id);
            b.Property(v => v.Title).HasMaxLength(250).IsRequired();
            b.Property(v => v.Description).HasMaxLength(2000);
            b.Property(v => v.SourceType).HasMaxLength(50).IsRequired().HasDefaultValue("YouTube");
            b.Property(v => v.YouTubeVideoId).HasMaxLength(50);
            b.Property(v => v.StoragePath).HasMaxLength(500);
            b.Property(v => v.ThumbnailUrl).HasMaxLength(1000).IsRequired();
            b.Property(v => v.DurationSeconds).HasDefaultValue(0);
            b.Property(v => v.HskLevel).HasDefaultValue(1);
            b.Property(v => v.Topic).HasMaxLength(100).IsRequired().HasDefaultValue("Giao tiếp hàng ngày");
            b.Property(v => v.Status).HasMaxLength(50).IsRequired().HasDefaultValue("Draft");
            b.Property(v => v.ViewCount).HasDefaultValue(0);
            b.Property(v => v.TranscriptPdfPath).HasMaxLength(500);
            b.Property(v => v.TranscriptPdfName).HasMaxLength(255);
            b.Property(v => v.TranscriptPdfSizeBytes);

            b.HasOne(v => v.Lesson)
                .WithMany()
                .HasForeignKey(v => v.LessonId)
                .OnDelete(DeleteBehavior.SetNull);

            b.HasIndex(v => v.Status).HasDatabaseName("idx_learning_videos_status");
            b.HasIndex(v => v.HskLevel).HasDatabaseName("idx_learning_videos_hsk_level");
            b.HasIndex(v => v.Topic).HasDatabaseName("idx_learning_videos_topic");
            b.HasIndex(v => v.SourceType).HasDatabaseName("idx_learning_videos_source_type");
            b.HasIndex(v => new { v.Status, v.HskLevel, v.CreatedAt })
                .HasDatabaseName("idx_learning_videos_status_hsk_created");
        });

        builder.Entity<VideoSubtitleSegment>(b =>
        {
            b.ToTable("video_subtitle_segments");
            b.HasKey(x => x.Id);
            b.Property(x => x.ChineseText).HasMaxLength(1000).IsRequired();
            b.Property(x => x.Pinyin).HasMaxLength(1000);
            b.Property(x => x.VietnameseText).HasMaxLength(1000);
            b.HasIndex(x => new { x.VideoId, x.Order }).IsUnique();
            b.HasOne(x => x.Video).WithMany().HasForeignKey(x => x.VideoId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(x => x.Vocabulary).WithMany().HasForeignKey(x => x.VocabularyId).OnDelete(DeleteBehavior.SetNull);
        });

        builder.Entity<VideoLearningProgress>(b =>
        {
            b.ToTable("video_learning_progress");
            b.HasKey(x => x.Id);
            b.HasIndex(x => new { x.UserId, x.VideoId }).IsUnique();
            b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne<LearningVideo>().WithMany().HasForeignKey(x => x.VideoId).OnDelete(DeleteBehavior.Cascade);
        });

        // Video Storage Cleanup Jobs Configuration
        builder.Entity<VideoStorageCleanupJob>(b =>
        {
            b.ToTable("video_storage_cleanup_jobs");
            b.HasKey(j => j.Id);
            b.Property(j => j.StoragePath).HasMaxLength(500).IsRequired();
            b.Property(j => j.StorageProvider).HasMaxLength(50).IsRequired().HasDefaultValue("Unknown");
            b.Property(j => j.Status).HasMaxLength(50).IsRequired().HasDefaultValue(VideoStorageCleanupStatus.Pending);
            b.Property(j => j.Reason).HasMaxLength(100).IsRequired().HasDefaultValue("VideoDeleted");
            b.Property(j => j.LastError).HasMaxLength(2000);
            b.Property(j => j.RetryCount).HasDefaultValue(0);
            b.Property(j => j.LeaseOwner).HasMaxLength(100);

            b.HasIndex(j => new { j.Status, j.NextRetryAt, j.CreatedAt })
                .HasDatabaseName("idx_cleanup_jobs_status_retry_created");
            b.HasIndex(j => j.LeaseExpiresAt)
                .HasDatabaseName("idx_cleanup_jobs_lease_expires");
        });

        // Video Upload Assets Configuration (Upload Ownership & Concurrency Protection)
        builder.Entity<VideoUploadAsset>(b =>
        {
            b.ToTable("video_upload_assets");
            b.HasKey(a => a.Id);
            b.Property(a => a.StoragePath).HasMaxLength(500).IsRequired();
            b.Property(a => a.StorageProvider).HasMaxLength(50).IsRequired().HasDefaultValue("Unknown");
            b.Property(a => a.UploadedByUserId).HasMaxLength(450).IsRequired();
            b.Property(a => a.UploadStatus).HasMaxLength(50).IsRequired().HasDefaultValue(VideoUploadAssetStatus.Completed);
            b.Property(a => a.ContentType).HasMaxLength(100);
            b.Property(a => a.OriginalFileName).HasMaxLength(255);
            b.Property(a => a.FileSizeBytes).HasDefaultValue(0L);
            b.Property(a => a.AssetType).HasMaxLength(50).IsRequired().HasDefaultValue("Video");

            b.HasOne(a => a.LinkedVideo)
                .WithMany()
                .HasForeignKey(a => a.LinkedVideoId)
                .OnDelete(DeleteBehavior.SetNull);

            b.HasIndex(a => new { a.UploadStatus, a.UploadedByUserId })
                .HasDatabaseName("idx_upload_assets_status_user");
            b.HasIndex(a => a.StoragePath)
                .HasDatabaseName("idx_upload_assets_storage_path");
            b.HasIndex(a => a.LinkedVideoId)
                .HasDatabaseName("idx_upload_assets_linked_video");
        });

        // Question Bank Practice Sessions Configuration
        builder.Entity<QuestionBankPracticeSessionEntity>(b =>
        {
            b.ToTable("question_bank_practice_sessions");
            b.HasKey(s => s.Id);
            b.Property(s => s.Skill).HasMaxLength(50);
            b.Property(s => s.Difficulty).HasMaxLength(20);
            b.Property(s => s.Mode).HasMaxLength(30).IsRequired().HasDefaultValue("random");
            b.Property(s => s.Status).HasMaxLength(20).IsRequired().HasDefaultValue("IN_PROGRESS");
            b.Property(s => s.ExerciseIdsJson).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(s => s.SelectionReasonsJson).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(s => s.AnswersJson).HasColumnType("nvarchar(max)");
            b.Property(s => s.StartedAt).HasColumnType("datetime2").IsRequired();
            b.Property(s => s.CompletedAt).HasColumnType("datetime2");
            b.Property(s => s.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(s => s.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(s => s.User)
                .WithMany()
                .HasForeignKey(s => s.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(s => s.User).IsRequired(false);

            b.HasIndex(s => new { s.UserId, s.StartedAt })
                .HasDatabaseName("idx_qb_practice_sessions_user_started");
        });

        // Wallet & Subscription Entities Configuration
        builder.Entity<UserWallet>(b =>
        {
            b.ToTable("user_wallets");
            b.HasKey(w => w.Id);
            b.Property(w => w.Balance).HasColumnType("decimal(18,2)").HasDefaultValue(0m).IsRequired();
            b.Property(w => w.ReservedBalance).HasColumnType("decimal(18,2)").HasDefaultValue(0m).IsRequired();
            b.Property(w => w.Currency).HasMaxLength(10).HasDefaultValue("VND").IsRequired();
            b.Property(w => w.RowVersion).IsRowVersion();
            b.Property(w => w.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(w => w.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(w => w.User)
                .WithOne(u => u.Wallet)
                .HasForeignKey<UserWallet>(w => w.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(w => w.User).IsRequired(false);

            b.HasIndex(w => w.UserId).IsUnique().HasDatabaseName("idx_user_wallets_user_id");
        });

        builder.Entity<WalletTransaction>(b =>
        {
            b.ToTable("wallet_transactions");
            b.HasKey(t => t.Id);
            b.Property(t => t.Amount).HasColumnType("decimal(18,2)").IsRequired();
            b.Property(t => t.BalanceBefore).HasColumnType("decimal(18,2)").IsRequired();
            b.Property(t => t.BalanceAfter).HasColumnType("decimal(18,2)").IsRequired();
            b.Property(t => t.ReservedBalanceBefore).HasColumnType("decimal(18,2)").HasDefaultValue(0m).IsRequired();
            b.Property(t => t.ReservedBalanceAfter).HasColumnType("decimal(18,2)").HasDefaultValue(0m).IsRequired();
            b.Property(t => t.TransactionType).HasMaxLength(50).IsRequired();
            b.Property(t => t.Status).HasMaxLength(30).HasDefaultValue("COMPLETED").IsRequired();
            b.Property(t => t.ReferenceCode).HasMaxLength(64);
            b.Property(t => t.IdempotencyKey).HasMaxLength(128);
            b.Property(t => t.PaymentProvider).HasMaxLength(50);
            b.Property(t => t.ProviderTransactionId).HasMaxLength(128);
            b.Property(t => t.ExpiresAt).HasColumnType("datetime2");
            b.Property(t => t.CompletedAt).HasColumnType("datetime2");
            b.Property(t => t.MetadataJson).HasColumnType("nvarchar(max)");
            b.Property(t => t.Reason).HasMaxLength(500).IsRequired();
            b.Property(t => t.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(t => t.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(t => t.Wallet)
                .WithMany(w => w.Transactions)
                .HasForeignKey(t => t.WalletId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasOne(t => t.User)
                .WithMany()
                .HasForeignKey(t => t.UserId)
                .OnDelete(DeleteBehavior.NoAction);
            b.Navigation(t => t.User).IsRequired(false);

            b.HasIndex(t => t.UserId).HasDatabaseName("idx_wallet_transactions_user_id");
            b.HasIndex(t => t.WalletId).HasDatabaseName("idx_wallet_transactions_wallet_id");
            b.HasIndex(t => t.ReferenceCode)
                .IsUnique()
                .HasFilter("[ReferenceCode] IS NOT NULL")
                .HasDatabaseName("idx_wallet_transactions_reference_code_unique");
            b.HasIndex(t => new { t.UserId, t.IdempotencyKey })
                .IsUnique()
                .HasFilter("[IdempotencyKey] IS NOT NULL")
                .HasDatabaseName("idx_wallet_transactions_user_idempotency_unique");
            b.HasIndex(t => t.ProviderTransactionId)
                .IsUnique()
                .HasFilter("[ProviderTransactionId] IS NOT NULL")
                .HasDatabaseName("idx_wallet_transactions_provider_tx_unique");
        });

        builder.Entity<UserSubscription>(b =>
        {
            b.ToTable("user_subscriptions");
            b.HasKey(s => s.Id);
            b.Property(s => s.Plan).HasMaxLength(50).HasDefaultValue("Free").IsRequired();
            b.Property(s => s.Status).HasMaxLength(20).HasDefaultValue("ACTIVE").IsRequired();
            b.Property(s => s.StartDate).HasColumnType("datetime2").IsRequired();
            b.Property(s => s.EndDate).HasColumnType("datetime2");
            b.Property(s => s.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(s => s.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(s => s.User)
                .WithOne(u => u.Subscription)
                .HasForeignKey<UserSubscription>(s => s.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(s => s.User).IsRequired(false);

            b.HasIndex(s => s.UserId).IsUnique().HasDatabaseName("idx_user_subscriptions_user_id");
        });

        // Exam Repository Configuration
        builder.Entity<ExamEntity>(b =>
        {
            b.ToTable("exams");
            b.HasKey(e => e.Id);
            b.Property(e => e.Code).HasMaxLength(64).IsRequired();
            b.Property(e => e.Title).HasMaxLength(250).IsRequired();
            b.Property(e => e.ExamType).HasMaxLength(32).HasDefaultValue("MOCK").IsRequired();
            b.Property(e => e.Description).HasMaxLength(1000);
            b.Property(e => e.Instructions).HasColumnType("nvarchar(max)");
            b.Property(e => e.Status).HasMaxLength(20).HasDefaultValue("DRAFT").IsRequired();
            b.Property(e => e.ReviewNotes).HasMaxLength(1000);
            b.Property(e => e.ReviewedAt).HasColumnType("datetime2");
            b.Property(e => e.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(e => e.UpdatedAt).HasColumnType("datetime2");

            b.HasIndex(e => e.Code).IsUnique().HasDatabaseName("idx_exams_code");
            b.HasIndex(e => new { e.HskLevel, e.Status }).HasDatabaseName("idx_exams_hsk_status");
        });

        builder.Entity<ExamQuestionEntity>(b =>
        {
            b.ToTable("exam_questions");
            b.HasKey(q => q.Id);
            b.Property(q => q.SectionName).HasMaxLength(64).HasDefaultValue("Đọc hiểu").IsRequired();
            b.Property(q => q.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(q => q.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(q => q.Exam)
                .WithMany(e => e.Questions)
                .HasForeignKey(q => q.ExamId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasOne(q => q.Exercise)
                .WithMany()
                .HasForeignKey(q => q.ExerciseId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasIndex(q => new { q.ExamId, q.ExerciseId })
                .IsUnique()
                .HasDatabaseName("idx_exam_questions_exam_exercise");
            b.HasIndex(q => new { q.ExamId, q.OrderIndex })
                .HasDatabaseName("idx_exam_questions_exam_order");
        });

        builder.Entity<StudentExamAttempt>(b =>
        {
            b.ToTable("student_exam_attempts");
            b.HasKey(a => a.Id);
            b.Property(a => a.AnswersJson).HasColumnType("nvarchar(max)");
            b.Property(a => a.FlaggedQuestionIdsJson).HasColumnType("nvarchar(max)");
            b.Property(a => a.ResultSnapshotJson).HasColumnType("nvarchar(max)");
            b.Property(a => a.Status).HasMaxLength(32).IsRequired().HasDefaultValue("IN_PROGRESS");
            b.Property(a => a.ExamContentVersion).HasMaxLength(128);
            b.Property(a => a.RowVersion).IsRowVersion();
            b.Property(a => a.StartedAt).HasColumnType("datetime2").IsRequired();
            b.Property(a => a.ExpiresAt).HasColumnType("datetime2").IsRequired();
            b.Property(a => a.SubmittedAt).HasColumnType("datetime2");
            b.Property(a => a.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(a => a.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(a => a.User)
                .WithMany()
                .HasForeignKey(a => a.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(a => a.User).IsRequired(false);

            b.HasOne(a => a.Exam)
                .WithMany()
                .HasForeignKey(a => a.ExamId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasIndex(a => new { a.ExamId, a.UserId }).HasDatabaseName("idx_student_exam_attempts_exam_user");
            b.HasIndex(a => new { a.UserId, a.ExamId })
                .IsUnique()
                .HasFilter("[Status] = 'IN_PROGRESS'")
                .HasDatabaseName("ux_student_exam_attempts_user_exam_in_progress");
        });

        // AI Learning Engine Configuration
        builder.Entity<AiConversationSession>(b =>
        {
            b.ToTable("ai_conversation_sessions");
            b.HasKey(x => x.Id);
            b.Property(x => x.SessionType).HasMaxLength(30).IsRequired();
            b.Property(x => x.ScenarioCode).HasMaxLength(80).IsRequired();
            b.Property(x => x.ScenarioTitle).HasMaxLength(200).IsRequired();
            b.Property(x => x.Status).HasMaxLength(30).IsRequired();
            b.Property(x => x.SummaryVi).HasMaxLength(1000);
            b.Property(x => x.StartedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.EndedAt).HasColumnType("datetime2");
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(x => x.User).IsRequired(false);
            b.HasIndex(x => new { x.UserId, x.StartedAt }).HasDatabaseName("idx_ai_sessions_user_started");
        });

        builder.Entity<AiMessage>(b =>
        {
            b.ToTable("ai_messages");
            b.HasKey(x => x.Id);
            b.Property(x => x.Role).HasMaxLength(20).IsRequired();
            b.Property(x => x.ContentZh).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(x => x.Pinyin).HasColumnType("nvarchar(max)");
            b.Property(x => x.ContentVi).HasColumnType("nvarchar(max)");
            b.Property(x => x.CorrectionJson).HasColumnType("nvarchar(max)");
            b.Property(x => x.StructuredPayloadJson).HasColumnType("nvarchar(max)");
            b.Property(x => x.Model).HasMaxLength(100);
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasOne(x => x.Session)
                .WithMany(s => s.Messages)
                .HasForeignKey(x => x.SessionId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasIndex(x => new { x.SessionId, x.CreatedAt }).HasDatabaseName("idx_ai_messages_session_created");
        });

        builder.Entity<AiGeneratedExercise>(b =>
        {
            b.ToTable("ai_generated_exercises");
            b.HasKey(x => x.Id);
            b.Property(x => x.SourceType).HasMaxLength(30).IsRequired();
            b.Property(x => x.ExerciseType).HasMaxLength(40).IsRequired();
            b.Property(x => x.OriginTag).HasMaxLength(40).IsRequired();
            b.Property(x => x.AcademicStatus).HasMaxLength(50).IsRequired();
            b.Property(x => x.SourceReviewNote).HasMaxLength(500);
            b.Property(x => x.PromptZh).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(x => x.PromptPinyin).HasColumnType("nvarchar(max)");
            b.Property(x => x.PromptVi).HasColumnType("nvarchar(max)");
            b.Property(x => x.OptionsJson).HasColumnType("nvarchar(max)");
            b.Property(x => x.CorrectAnswer).HasMaxLength(500);
            b.Property(x => x.ExplanationVi).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(x => x.MetadataJson).HasColumnType("nvarchar(max)");
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(x => x.User).IsRequired(false);
            b.HasIndex(x => new { x.UserId, x.HskLevel, x.CreatedAt }).HasDatabaseName("idx_ai_exercises_user_hsk");
        });

        builder.Entity<AiExerciseAttempt>(b =>
        {
            b.ToTable("ai_exercise_attempts");
            b.HasKey(x => x.Id);
            b.Property(x => x.UserAnswer).HasMaxLength(500).IsRequired();
            b.Property(x => x.SkillCategory).HasMaxLength(30).IsRequired();
            b.Property(x => x.SessionId).HasMaxLength(80);
            b.Property(x => x.SelectionChangeCount).HasDefaultValue(0);
            b.Property(x => x.AnswerRevisionCount).HasDefaultValue(0);
            b.Property(x => x.HintOpenCount).HasDefaultValue(0);
            b.Property(x => x.WasSkipped).HasDefaultValue(false);
            b.Property(x => x.AttemptedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasOne(x => x.AiExercise)
                .WithMany()
                .HasForeignKey(x => x.AiExerciseId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasIndex(x => new { x.UserId, x.AttemptedAt }).HasDatabaseName("idx_ai_exercise_attempts_user");
            b.HasIndex(x => new { x.UserId, x.AiExerciseId }).IsUnique().HasDatabaseName("idx_ai_exercise_attempts_user_exercise_unique");
        });

        builder.Entity<CompetencySessionSnapshot>(b =>
        {
            b.ToTable("competency_session_snapshots");
            b.HasKey(x => x.Id);
            b.Property(x => x.SessionId).HasMaxLength(80).IsRequired();
            b.Property(x => x.KnowledgePointId).HasMaxLength(100).IsRequired();
            b.Property(x => x.TitleVi).HasMaxLength(200).IsRequired();
            b.Property(x => x.SkillCategory).HasMaxLength(50).IsRequired();
            b.Property(x => x.EvidenceStatus).HasMaxLength(30).IsRequired();
            b.Property(x => x.AssessedAt).HasColumnType("datetime2").IsRequired();
            b.HasOne<ApplicationUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasIndex(x => new { x.UserId, x.KnowledgePointId, x.AssessedAt }).HasDatabaseName("idx_competency_snapshots_user_concept_assessed");
            b.HasIndex(x => new { x.UserId, x.SessionId, x.KnowledgePointId }).IsUnique().HasDatabaseName("idx_competency_snapshots_user_session_concept_unique");
        });

        builder.Entity<AiSpeakingAttempt>(b =>
        {
            b.ToTable("ai_speaking_attempts");
            b.HasKey(x => x.Id);
            b.Property(x => x.PracticeType).HasMaxLength(30).IsRequired();
            b.Property(x => x.TargetTextZh).HasMaxLength(500).IsRequired();
            b.Property(x => x.TargetPinyin).HasMaxLength(500);
            b.Property(x => x.TargetMeaningVi).HasMaxLength(500);
            b.Property(x => x.RecognizedTranscriptZh).HasMaxLength(1000);
            b.Property(x => x.AssessmentMethod).HasMaxLength(40).IsRequired();
            b.Property(x => x.EvaluationFeedbackVi).HasColumnType("nvarchar(max)");
            b.Property(x => x.WordBreakdownJson).HasColumnType("nvarchar(max)");
            b.Property(x => x.AudioStorageStatus).HasMaxLength(30).IsRequired();
            b.Property(x => x.AttemptedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(x => x.User).IsRequired(false);
            b.HasIndex(x => new { x.UserId, x.PracticeType, x.AttemptedAt }).HasDatabaseName("idx_ai_speaking_attempts_user_type");
        });

        builder.Entity<LearningSkillStatistic>(b =>
        {
            b.ToTable("learning_skill_statistics");
            b.HasKey(x => x.Id);
            b.Property(x => x.SkillCategory).HasMaxLength(30).IsRequired();
            b.Property(x => x.WeakTopicsJson).HasColumnType("nvarchar(max)");
            b.Property(x => x.LastAssessedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(x => x.User).IsRequired(false);
            b.HasIndex(x => new { x.UserId, x.SkillCategory }).IsUnique().HasDatabaseName("idx_learning_skill_stats_user_skill");
        });

        builder.Entity<AiUsageLog>(b =>
        {
            b.ToTable("ai_usage_logs");
            b.HasKey(x => x.Id);
            b.Property(x => x.Feature).HasMaxLength(40).IsRequired();
            b.Property(x => x.Provider).HasMaxLength(30).IsRequired();
            b.Property(x => x.Model).HasMaxLength(100).IsRequired();
            b.Property(x => x.ErrorCode).HasMaxLength(80);
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasIndex(x => new { x.UserId, x.CreatedAt }).HasDatabaseName("idx_ai_usage_logs_user_created");
        });

        // Phase 4 - Personalized Learning Path Entities
        builder.Entity<StudentLearningGoalEntity>(b =>
        {
            b.ToTable("student_learning_goals");
            b.HasKey(x => x.Id);
            b.Property(x => x.PrioritySkillsJson).HasColumnType("nvarchar(max)");
            b.Property(x => x.IntensityMode).HasMaxLength(50).IsRequired();
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(x => x.User).IsRequired(false);
            b.HasIndex(x => x.UserId).IsUnique().HasDatabaseName("idx_student_learning_goals_user");
        });

        builder.Entity<PersonalizedLearningPathEntity>(b =>
        {
            b.ToTable("personalized_learning_paths");
            b.HasKey(x => x.Id);
            b.Property(x => x.Title).HasMaxLength(250).IsRequired();
            b.Property(x => x.Status).HasMaxLength(50).IsRequired();
            b.Property(x => x.PedagogicalRationaleVi).HasColumnType("nvarchar(max)");
            b.Property(x => x.AiFocusTipsVi).HasColumnType("nvarchar(max)");
            b.Property(x => x.GeneratedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.LastReplannedAt).HasColumnType("datetime2");
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.NoAction);
            b.Navigation(x => x.User).IsRequired(false);
            b.HasOne(x => x.Goal)
                .WithMany()
                .HasForeignKey(x => x.GoalId)
                .OnDelete(DeleteBehavior.NoAction);
            b.HasIndex(x => x.UserId).HasDatabaseName("idx_personalized_learning_paths_user");
        });

        builder.Entity<LearningPathMilestoneEntity>(b =>
        {
            b.ToTable("learning_path_milestones");
            b.HasKey(x => x.Id);
            b.Property(x => x.Title).HasMaxLength(250).IsRequired();
            b.Property(x => x.Description).HasColumnType("nvarchar(max)");
            b.Property(x => x.PedagogicalGoalVi).HasColumnType("nvarchar(max)");
            b.Property(x => x.TargetSkillsJson).HasColumnType("nvarchar(max)");
            b.Property(x => x.TopicsJson).HasColumnType("nvarchar(max)");
            b.Property(x => x.LessonIdsJson).HasColumnType("nvarchar(max)");
            b.Property(x => x.CompletedAt).HasColumnType("datetime2");
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasOne(x => x.LearningPath)
                .WithMany(p => p.Milestones)
                .HasForeignKey(x => x.LearningPathId)
                .OnDelete(DeleteBehavior.Cascade);
            b.HasIndex(x => x.LearningPathId).HasDatabaseName("idx_learning_path_milestones_path");
        });

        builder.Entity<DailyLearningTaskEntity>(b =>
        {
            b.ToTable("daily_learning_tasks");
            b.HasKey(x => x.Id);
            b.Property(x => x.TaskType).HasMaxLength(50).IsRequired();
            b.Property(x => x.Title).HasMaxLength(250).IsRequired();
            b.Property(x => x.Description).HasColumnType("nvarchar(max)");
            b.Property(x => x.TargetSkill).HasMaxLength(50).IsRequired();
            b.Property(x => x.ResourceId).HasMaxLength(100);
            b.Property(x => x.DestinationRoute).HasMaxLength(250).IsRequired();
            b.Property(x => x.CompletionStatus).HasMaxLength(50).IsRequired();
            b.Property(x => x.PlanDate).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.CompletedAt).HasColumnType("datetime2");
            b.Property(x => x.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.UpdatedAt).HasColumnType("datetime2");
            b.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(x => x.User).IsRequired(false);
            b.HasOne(x => x.LearningPath)
                .WithMany()
                .HasForeignKey(x => x.LearningPathId)
                .OnDelete(DeleteBehavior.NoAction);
            b.HasIndex(x => new { x.UserId, x.PlanDate }).HasDatabaseName("idx_daily_learning_tasks_user_date");
            b.HasIndex(x => x.LearningPathId).HasDatabaseName("idx_daily_learning_tasks_path");
        });

        // Teacher & Class Management Entity Configurations
        builder.Entity<SystemSetting>(b =>
        {
            b.ToTable("system_settings");
            b.HasKey(s => s.Key);
            b.Property(s => s.Key).HasMaxLength(100).IsRequired();
            b.Property(s => s.Value).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(s => s.Description).HasMaxLength(500);
            b.Property(s => s.UpdatedAt).HasColumnType("datetime2").IsRequired();
        });

        builder.Entity<SupportTicket>(b =>
        {
            b.ToTable("support_reports");
            b.HasKey(t => t.Id);
            b.Property(t => t.TicketCode).HasMaxLength(32).IsRequired();
            b.Property(t => t.StudentName).HasMaxLength(150).IsRequired();
            b.Property(t => t.StudentEmail).HasMaxLength(200).IsRequired();
            b.Property(t => t.Subject).HasMaxLength(250).IsRequired();
            b.Property(t => t.Description).HasMaxLength(4000).IsRequired();
            b.Property(t => t.Category).HasMaxLength(30).HasDefaultValue("OTHER").IsRequired();
            b.Property(t => t.Priority).HasMaxLength(20).HasDefaultValue("MEDIUM").IsRequired();
            b.Property(t => t.Status).HasMaxLength(30).HasDefaultValue("NEW").IsRequired();
            b.Property(t => t.AssigneeName).HasMaxLength(150).HasDefaultValue("Chưa phân công").IsRequired();
            b.Property(t => t.SlaDeadline).HasColumnType("datetime2").IsRequired();
            b.Property(t => t.ContentIssueId).HasMaxLength(64);
            b.Property(t => t.RequesterRole).HasMaxLength(30).HasDefaultValue("STUDENT").IsRequired();
            b.Property(t => t.FirstResponseDeadline).HasColumnType("datetime2");
            b.Property(t => t.FirstRespondedAt).HasColumnType("datetime2");
            b.Property(t => t.ResolvedAt).HasColumnType("datetime2");
            b.Property(t => t.ClosedAt).HasColumnType("datetime2");
            b.Property(t => t.ReopenedAt).HasColumnType("datetime2");
            b.Property(t => t.ReopenCount).HasDefaultValue(0).IsRequired();
            b.Property(t => t.EscalatedToRole).HasMaxLength(40);
            b.Property(t => t.EscalatedByName).HasMaxLength(150);
            b.Property(t => t.EscalationReason).HasMaxLength(1000);
            b.Property(t => t.EscalatedAt).HasColumnType("datetime2");
            b.Property(t => t.CustomerFeedback).HasMaxLength(1000);
            b.Property(t => t.AttachmentsJson).HasColumnType("nvarchar(max)").HasDefaultValue("[]").IsRequired();
            b.Property(t => t.LastCustomerMessageAt).HasColumnType("datetime2");
            b.Property(t => t.LastStaffReplyAt).HasColumnType("datetime2");
            b.Property(t => t.NotesJson).HasColumnType("nvarchar(max)").HasDefaultValue("[]").IsRequired();
            b.Property(t => t.HistoryJson).HasColumnType("nvarchar(max)").HasDefaultValue("[]").IsRequired();
            b.Property(t => t.AdminResponse).HasMaxLength(4000);
            b.Property(t => t.AdminResponderName).HasMaxLength(150);
            b.Property(t => t.ResponseDeliveryStatus).HasMaxLength(30);
            b.Property(t => t.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(t => t.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(t => t.Student)
                .WithMany()
                .HasForeignKey(t => t.StudentId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasIndex(t => t.TicketCode).IsUnique().HasDatabaseName("idx_support_tickets_code");
            b.HasIndex(t => new { t.StudentId, t.Status }).HasDatabaseName("idx_support_tickets_student_status");
            b.HasIndex(t => new { t.Status, t.Priority }).HasDatabaseName("idx_support_tickets_status_priority");
            b.HasIndex(t => new { t.AssigneeId, t.Status }).HasDatabaseName("idx_support_tickets_assignee_status");
        });

        builder.Entity<SupportKnowledgeArticle>(b =>
        {
            b.ToTable("support_knowledge_articles");
            b.HasKey(a => a.Id);
            b.Property(a => a.Title).HasMaxLength(220).IsRequired();
            b.Property(a => a.Slug).HasMaxLength(160).IsRequired();
            b.Property(a => a.Category).HasMaxLength(40).HasDefaultValue("TECHNICAL").IsRequired();
            b.Property(a => a.Summary).HasMaxLength(500).HasDefaultValue("").IsRequired();
            b.Property(a => a.Content).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(a => a.TagsJson).HasColumnType("nvarchar(max)").HasDefaultValue("[]").IsRequired();
            b.Property(a => a.AuthorName).HasMaxLength(150).HasDefaultValue("Support Team").IsRequired();
            b.Property(a => a.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(a => a.UpdatedAt).HasColumnType("datetime2");
            b.HasIndex(a => a.Slug).IsUnique().HasDatabaseName("idx_support_kb_slug");
            b.HasIndex(a => new { a.Category, a.IsPublished }).HasDatabaseName("idx_support_kb_category_published");
        });

        builder.Entity<SupportResponseTemplate>(b =>
        {
            b.ToTable("support_response_templates");
            b.HasKey(t => t.Id);
            b.Property(t => t.Title).HasMaxLength(160).IsRequired();
            b.Property(t => t.Category).HasMaxLength(40).HasDefaultValue("TECHNICAL").IsRequired();
            b.Property(t => t.Shortcut).HasMaxLength(40);
            b.Property(t => t.Content).HasMaxLength(4000).IsRequired();
            b.Property(t => t.CreatedByName).HasMaxLength(150).HasDefaultValue("Support Team").IsRequired();
            b.Property(t => t.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(t => t.UpdatedAt).HasColumnType("datetime2");
            b.HasIndex(t => new { t.Category, t.IsActive }).HasDatabaseName("idx_support_templates_category_active");
        });

        builder.Entity<SupportAuditLog>(b =>
        {
            b.ToTable("support_audit_logs");
            b.HasKey(l => l.Id);
            b.Property(l => l.ActorName).HasMaxLength(150).IsRequired();
            b.Property(l => l.ActionType).HasMaxLength(50).IsRequired();
            b.Property(l => l.Details).HasMaxLength(1000).HasDefaultValue("").IsRequired();
            b.Property(l => l.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.HasIndex(l => new { l.ActorId, l.CreatedAt }).HasDatabaseName("idx_support_audit_actor_created");
        });

        builder.Entity<UserNotification>(b =>
        {
            b.ToTable("user_notifications");
            b.HasKey(n => n.Id);
            b.Property(n => n.Title).HasMaxLength(200).IsRequired();
            b.Property(n => n.Message).HasMaxLength(1000).IsRequired();
            b.Property(n => n.Type).HasMaxLength(30).HasDefaultValue("INFO").IsRequired();
            b.Property(n => n.LinkUrl).HasMaxLength(300);
            b.Property(n => n.EventKey).HasMaxLength(200);
            b.Property(n => n.IsRead).HasDefaultValue(false).IsRequired();
            b.Property(n => n.ReadAt).HasColumnType("datetime2");
            b.Property(n => n.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(n => n.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(n => n.User)
                .WithMany()
                .HasForeignKey(n => n.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasIndex(n => new { n.UserId, n.IsRead, n.CreatedAt }).HasDatabaseName("idx_user_notifications_user_read");
            b.HasIndex(n => new { n.UserId, n.EventKey })
                .IsUnique()
                .HasDatabaseName("idx_user_notifications_user_event_key_unique")
                .HasFilter("[EventKey] IS NOT NULL");
        });

        builder.Entity<TeachingPackage>(b =>
        {
            b.ToTable("teaching_packages");
            b.HasKey(p => p.Id);
            b.Property(p => p.Title).HasMaxLength(200).IsRequired();
            b.Property(p => p.Description).HasMaxLength(2000).IsRequired();
            b.Property(p => p.HskLevelId).HasMaxLength(50).IsRequired();
            b.Property(p => p.Status).HasMaxLength(20).HasDefaultValue("DRAFT").IsRequired();
            b.Property(p => p.Version).HasDefaultValue(1).IsRequired();
            b.Property(p => p.FeeVnd).HasColumnType("decimal(18,2)").HasDefaultValue(0m).IsRequired();
            b.Property(p => p.TotalSessions).HasDefaultValue(12).IsRequired();
            b.Property(p => p.Capacity).HasDefaultValue(30).IsRequired();
            b.Property(p => p.StartDate).HasColumnType("date");
            b.Property(p => p.EndDate).HasColumnType("date");
            b.Property(p => p.ScheduleSummary).HasMaxLength(300).HasDefaultValue("").IsRequired();
            b.Property(p => p.AssignmentTemplatesJson).HasColumnType("nvarchar(max)").HasDefaultValue("[]").IsRequired();
            b.Property(p => p.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(p => p.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(p => p.Teacher)
                .WithMany()
                .HasForeignKey(p => p.TeacherId)
                .OnDelete(DeleteBehavior.Cascade);
            b.Navigation(p => p.Teacher).IsRequired(false);

            b.HasOne(p => p.Course)
                .WithMany()
                .HasForeignKey(p => p.CourseId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(p => p.LinkedClass)
                .WithMany()
                .HasForeignKey(p => p.LinkedClassId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasIndex(p => new { p.TeacherId, p.Status }).HasDatabaseName("idx_teaching_packages_teacher_status");
        });

        builder.Entity<TeachingPackageEnrollment>(b =>
        {
            b.ToTable("teaching_package_enrollments");
            b.HasKey(e => e.Id);
            b.Property(e => e.Status).HasMaxLength(20).HasDefaultValue("PENDING").IsRequired();
            b.Property(e => e.StudentNote).HasMaxLength(500);
            b.Property(e => e.TeacherNote).HasMaxLength(500);
            b.Property(e => e.ReviewedAt).HasColumnType("datetime2");
            b.Property(e => e.CreatedAt).HasColumnType("datetime2").IsRequired();
            b.Property(e => e.UpdatedAt).HasColumnType("datetime2");

            b.HasOne(e => e.Package)
                .WithMany()
                .HasForeignKey(e => e.PackageId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasOne(e => e.Student)
                .WithMany()
                .HasForeignKey(e => e.StudentId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasOne(e => e.TargetClass)
                .WithMany()
                .HasForeignKey(e => e.TargetClassId)
                .OnDelete(DeleteBehavior.SetNull);

            b.HasIndex(e => new { e.PackageId, e.StudentId }).HasDatabaseName("idx_pkg_enrollments_pkg_student");
            b.HasIndex(e => new { e.PackageId, e.StudentId })
                .IsUnique()
                .HasDatabaseName("idx_pkg_enrollments_active_unique")
                .HasFilter("[Status] IN ('PENDING', 'APPROVED')");
            b.HasIndex(e => new { e.Status, e.CreatedAt }).HasDatabaseName("idx_pkg_enrollments_status");
        });

        builder.Entity<TeachingClass>(b =>
        {
            b.ToTable("teaching_classes");
            b.HasKey(x => x.Id);
            b.Property(x => x.Name).HasMaxLength(200).IsRequired();
            b.Property(x => x.Code).HasMaxLength(50).IsRequired();
            b.Property(x => x.Description).HasMaxLength(2000).HasDefaultValue(string.Empty);
            b.Property(x => x.HskLevelId).HasMaxLength(50).IsRequired().HasDefaultValue("level-hsk-1");
            b.Property(x => x.Status).HasMaxLength(20).IsRequired().HasDefaultValue("UPCOMING");
            b.Property(x => x.LocationType).HasMaxLength(20).IsRequired().HasDefaultValue("ONLINE");
            b.Property(x => x.MeetingUrl).HasMaxLength(500);
            b.Property(x => x.RoomLocation).HasMaxLength(200);

            b.HasOne(x => x.Teacher)
                .WithMany()
                .HasForeignKey(x => x.TeacherId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(x => x.Course)
                .WithMany()
                .HasForeignKey(x => x.CourseId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasIndex(x => x.Code).IsUnique().HasDatabaseName("idx_teaching_classes_code_unique");
            b.HasIndex(x => x.TeacherId).HasDatabaseName("idx_teaching_classes_teacher");
            b.HasIndex(x => x.Status).HasDatabaseName("idx_teaching_classes_status");
            b.HasIndex(x => x.HskLevelId).HasDatabaseName("idx_teaching_classes_hsk_level");
            b.HasIndex(x => x.IsArchived).HasDatabaseName("idx_teaching_classes_archived");
        });

        builder.Entity<TeacherCurriculum>(b =>
        {
            b.ToTable("teacher_curricula");
            b.HasKey(x => x.Id);
            b.Property(x => x.Title).HasMaxLength(200).IsRequired();
            b.Property(x => x.Description).HasMaxLength(2000).HasDefaultValue(string.Empty);
            b.Property(x => x.HskLevelId).HasMaxLength(50).IsRequired().HasDefaultValue("level-hsk-1");
            b.Property(x => x.Status).HasMaxLength(20).IsRequired().HasDefaultValue("ACTIVE");

            b.HasOne(x => x.Teacher)
                .WithMany()
                .HasForeignKey(x => x.TeacherId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(x => x.SourceSystemCourse)
                .WithMany()
                .HasForeignKey(x => x.SourceSystemCourseId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasIndex(x => x.TeacherId).HasDatabaseName("idx_teacher_curricula_teacher");
        });

        builder.Entity<TeacherCurriculumLesson>(b =>
        {
            b.ToTable("teacher_curriculum_lessons");
            b.HasKey(x => x.Id);
            b.Property(x => x.UnitTitle).HasMaxLength(200);
            b.Property(x => x.Title).HasMaxLength(200).IsRequired();
            b.Property(x => x.PinyinTitle).HasMaxLength(200);
            b.Property(x => x.VietnameseTitle).HasMaxLength(200);
            b.Property(x => x.ContentSummary).HasMaxLength(4000);

            b.HasOne(x => x.Curriculum)
                .WithMany(c => c.Lessons)
                .HasForeignKey(x => x.CurriculumId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasIndex(x => x.CurriculumId).HasDatabaseName("idx_teacher_curriculum_lessons_curriculum");
        });

        builder.Entity<TeachingClassMember>(b =>
        {
            b.ToTable("teaching_class_members");
            b.HasKey(x => x.Id);
            b.Property(x => x.Status).HasMaxLength(20).IsRequired().HasDefaultValue("ACTIVE");
            b.Property(x => x.Notes).HasMaxLength(500);

            b.HasOne(x => x.TeachingClass)
                .WithMany(c => c.Members)
                .HasForeignKey(x => x.ClassId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(x => x.Student)
                .WithMany()
                .HasForeignKey(x => x.StudentId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasIndex(x => new { x.ClassId, x.StudentId }).IsUnique().HasDatabaseName("idx_teaching_class_members_class_student_unique");
            b.HasIndex(x => x.StudentId).HasDatabaseName("idx_teaching_class_members_student");
            b.HasIndex(x => x.Status).HasDatabaseName("idx_teaching_class_members_status");
        });

        builder.Entity<TeachingClassSchedule>(b =>
        {
            b.ToTable("teaching_class_schedules");
            b.HasKey(x => x.Id);
            b.Property(x => x.DayOfWeek).HasMaxLength(20).IsRequired().HasDefaultValue("MONDAY");
            b.Property(x => x.StartTime).HasMaxLength(10).IsRequired().HasDefaultValue("19:00");
            b.Property(x => x.EndTime).HasMaxLength(10).IsRequired().HasDefaultValue("20:30");
            b.Property(x => x.Timezone).HasMaxLength(50).IsRequired().HasDefaultValue("Asia/Ho_Chi_Minh");
            b.Property(x => x.LocationType).HasMaxLength(20).IsRequired().HasDefaultValue("ONLINE");
            b.Property(x => x.MeetingUrl).HasMaxLength(500);
            b.Property(x => x.RoomLocation).HasMaxLength(200);
            b.Property(x => x.Status).HasMaxLength(20).IsRequired().HasDefaultValue("SCHEDULED");
            b.Property(x => x.Topic).HasMaxLength(200);
            b.Property(x => x.Notes).HasMaxLength(1000);
            b.Property(x => x.CancelledReason).HasMaxLength(500);

            b.HasOne(x => x.TeachingClass)
                .WithMany(c => c.Schedules)
                .HasForeignKey(x => x.ClassId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(x => x.LessonPlan)
                .WithMany()
                .HasForeignKey(x => x.LessonPlanId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasIndex(x => x.ClassId).HasDatabaseName("idx_teaching_class_schedules_class");
            b.HasIndex(x => x.SessionDate).HasDatabaseName("idx_teaching_class_schedules_session_date");
            b.HasIndex(x => new { x.ClassId, x.SessionDate, x.StartTime })
                .IsUnique()
                .HasDatabaseName("idx_teaching_class_schedules_class_date_start_unique")
                .HasFilter("[SessionDate] IS NOT NULL");
        });

        builder.Entity<TeachingClassAttendance>(b =>
        {
            b.ToTable("teaching_class_attendances");
            b.HasKey(x => x.Id);
            b.Property(x => x.Status).HasMaxLength(20).IsRequired().HasDefaultValue("PRESENT");
            b.Property(x => x.Notes).HasMaxLength(500);

            b.HasOne(x => x.TeachingClass)
                .WithMany(c => c.Attendances)
                .HasForeignKey(x => x.ClassId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasOne(x => x.Schedule)
                .WithMany()
                .HasForeignKey(x => x.ScheduleId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasOne(x => x.Student)
                .WithMany()
                .HasForeignKey(x => x.StudentId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(x => x.RecordedByTeacher)
                .WithMany()
                .HasForeignKey(x => x.RecordedByTeacherId)
                .OnDelete(DeleteBehavior.Restrict);

            b.Navigation(x => x.Student).IsRequired(false);
            b.Navigation(x => x.RecordedByTeacher).IsRequired(false);

            b.HasIndex(x => new { x.ClassId, x.StudentId, x.ScheduleId })
                .IsUnique()
                .HasDatabaseName("idx_teaching_class_attendances_class_student_schedule_unique")
                .HasFilter("[ScheduleId] IS NOT NULL");
            b.HasIndex(x => new { x.ClassId, x.StudentId, x.AttendanceDate })
                .IsUnique()
                .HasDatabaseName("idx_teaching_class_attendances_class_student_date_legacy_unique")
                .HasFilter("[ScheduleId] IS NULL");
            b.HasIndex(x => new { x.ClassId, x.AttendanceDate }).HasDatabaseName("idx_teaching_class_attendances_class_date");
            b.HasIndex(x => x.StudentId).HasDatabaseName("idx_teaching_class_attendances_student");
        });

        builder.Entity<TeachingAssignment>(b =>
        {
            b.ToTable("teaching_assignments");
            b.HasKey(x => x.Id);
            b.Property(x => x.Title).HasMaxLength(200).IsRequired();
            b.Property(x => x.Description).HasMaxLength(2000).HasDefaultValue(string.Empty);
            b.Property(x => x.HskLevelId).HasMaxLength(50).IsRequired().HasDefaultValue("level-hsk-1");
            b.Property(x => x.Status).HasMaxLength(20).IsRequired().HasDefaultValue("DRAFT");
            b.Property(x => x.RetakePolicy).HasMaxLength(30).IsRequired().HasDefaultValue("HIGHEST_SCORE");

            b.HasOne(x => x.Teacher)
                .WithMany()
                .HasForeignKey(x => x.TeacherId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(x => x.Lesson)
                .WithMany()
                .HasForeignKey(x => x.LessonId)
                .OnDelete(DeleteBehavior.SetNull);

            b.HasOne(x => x.TeacherLessonPlan)
                .WithMany()
                .HasForeignKey(x => x.TeacherLessonPlanId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasOne(x => x.TeacherLessonSnapshot)
                .WithMany()
                .HasForeignKey(x => x.TeacherLessonSnapshotId)
                .OnDelete(DeleteBehavior.NoAction);

            b.Navigation(x => x.Teacher).IsRequired(false);

            b.HasIndex(x => x.TeacherId).HasDatabaseName("idx_teaching_assignments_teacher");
            b.HasIndex(x => x.Status).HasDatabaseName("idx_teaching_assignments_status");
            b.HasIndex(x => x.HskLevelId).HasDatabaseName("idx_teaching_assignments_hsk_level");
            b.HasIndex(x => x.LessonId).HasDatabaseName("idx_teaching_assignments_lesson");
            b.HasIndex(x => x.TeacherLessonPlanId).HasDatabaseName("idx_teaching_assignments_teacher_lesson");
        });

        builder.Entity<TeacherLessonPlan>(b =>
        {
            b.ToTable("teacher_lesson_plans");
            b.HasKey(x => x.Id);
            b.Property(x => x.Title).HasMaxLength(200).IsRequired();
            b.Property(x => x.HskLevelId).HasMaxLength(50).IsRequired().HasDefaultValue("level-hsk-1");
            b.Property(x => x.Topic).HasMaxLength(200).IsRequired();
            b.Property(x => x.Status).HasMaxLength(20).IsRequired().HasDefaultValue("DRAFT");
            b.Property(x => x.SourceType).HasMaxLength(20).IsRequired().HasDefaultValue("MANUAL");
            b.Property(x => x.SectionsJson).IsRequired().HasDefaultValue("{}");

            b.HasOne(x => x.Teacher)
                .WithMany()
                .HasForeignKey(x => x.TeacherId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasIndex(x => new { x.TeacherId, x.Status }).HasDatabaseName("idx_teacher_lesson_plans_teacher_status");
            b.HasIndex(x => x.HskLevelId).HasDatabaseName("idx_teacher_lesson_plans_hsk");
        });

        builder.Entity<TeacherLessonSnapshot>(b =>
        {
            b.ToTable("teacher_lesson_snapshots");
            b.HasKey(x => x.Id);
            b.Property(x => x.Title).HasMaxLength(200).IsRequired();
            b.Property(x => x.HskLevelId).HasMaxLength(50).IsRequired();
            b.Property(x => x.Topic).HasMaxLength(200).IsRequired();
            b.Property(x => x.SectionsJson).IsRequired();

            b.HasOne(x => x.LessonPlan)
                .WithMany(p => p.Snapshots)
                .HasForeignKey(x => x.LessonPlanId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasIndex(x => new { x.LessonPlanId, x.Version }).HasDatabaseName("idx_teacher_lesson_snapshots_plan_version");
        });

        builder.Entity<TeacherStudentNote>(b =>
        {
            b.ToTable("teacher_student_notes");
            b.HasKey(x => x.Id);
            b.Property(x => x.Category).HasMaxLength(30).IsRequired().HasDefaultValue("GENERAL");
            b.Property(x => x.Note).HasMaxLength(2000).IsRequired();

            b.HasOne(x => x.Teacher)
                .WithMany()
                .HasForeignKey(x => x.TeacherId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasOne(x => x.Student)
                .WithMany()
                .HasForeignKey(x => x.StudentId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasOne(x => x.TeachingClass)
                .WithMany()
                .HasForeignKey(x => x.ClassId)
                .OnDelete(DeleteBehavior.SetNull);

            b.HasIndex(x => new { x.TeacherId, x.StudentId }).HasDatabaseName("idx_teacher_student_notes_teacher_student");
        });

        builder.Entity<AssignmentQuestion>(b =>
        {
            b.ToTable("assignment_questions");
            b.HasKey(x => x.Id);
            b.Property(x => x.Prompt).HasMaxLength(4000).IsRequired();
            b.Property(x => x.QuestionType).HasMaxLength(30).IsRequired().HasDefaultValue("SINGLE_CHOICE");
            b.Property(x => x.OptionsJson).HasMaxLength(4000);
            b.Property(x => x.CorrectAnswer).HasMaxLength(2000).IsRequired();
            b.Property(x => x.Explanation).HasMaxLength(2000);

            b.HasOne(x => x.Assignment)
                .WithMany(a => a.Questions)
                .HasForeignKey(x => x.AssignmentId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasIndex(x => new { x.AssignmentId, x.OrderIndex }).HasDatabaseName("idx_assignment_questions_assignment_order");
        });

        builder.Entity<AssignmentTarget>(b =>
        {
            b.ToTable("assignment_targets");
            b.HasKey(x => x.Id);

            b.HasOne(x => x.Assignment)
                .WithMany(a => a.Targets)
                .HasForeignKey(x => x.AssignmentId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasOne(x => x.TeachingClass)
                .WithMany(c => c.AssignmentTargets)
                .HasForeignKey(x => x.ClassId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(x => x.Student)
                .WithMany()
                .HasForeignKey(x => x.StudentId)
                .OnDelete(DeleteBehavior.NoAction);

            b.HasIndex(x => new { x.AssignmentId, x.ClassId })
                .IsUnique()
                .HasDatabaseName("idx_assignment_targets_class_wide_unique")
                .HasFilter("[StudentId] IS NULL");
            b.HasIndex(x => new { x.AssignmentId, x.ClassId, x.StudentId })
                .IsUnique()
                .HasDatabaseName("idx_assignment_targets_individual_unique")
                .HasFilter("[StudentId] IS NOT NULL");
            b.HasIndex(x => x.ClassId).HasDatabaseName("idx_assignment_targets_class");
            b.HasIndex(x => x.StudentId).HasDatabaseName("idx_assignment_targets_student");
        });

        builder.Entity<StudentAssignmentSubmission>(b =>
        {
            b.ToTable("student_assignment_submissions");
            b.HasKey(x => x.Id);
            b.Property(x => x.Status).HasMaxLength(20).IsRequired().HasDefaultValue("IN_PROGRESS");
            b.Property(x => x.StudentAnswersJson).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(x => x.FeedbackNote).HasMaxLength(2000);
            b.Property(x => x.RowVersion).IsRowVersion();

            b.HasIndex(x => new { x.AssignmentId, x.StudentId })
                .IsUnique()
                .HasFilter("[Status] = 'IN_PROGRESS'")
                .HasDatabaseName("ux_student_assignment_submissions_assignment_student_in_progress");

            b.HasOne(x => x.Assignment)
                .WithMany(a => a.Submissions)
                .HasForeignKey(x => x.AssignmentId)
                .OnDelete(DeleteBehavior.Cascade);

            b.HasOne(x => x.Student)
                .WithMany()
                .HasForeignKey(x => x.StudentId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(x => x.TeachingClass)
                .WithMany()
                .HasForeignKey(x => x.ClassId)
                .OnDelete(DeleteBehavior.Restrict);

            b.HasOne(x => x.GradedByTeacher)
                .WithMany()
                .HasForeignKey(x => x.GradedByTeacherId)
                .OnDelete(DeleteBehavior.Restrict);

            b.Navigation(x => x.Student).IsRequired(false);
            b.Navigation(x => x.GradedByTeacher).IsRequired(false);

            b.HasIndex(x => new { x.AssignmentId, x.StudentId, x.AttemptNumber }).IsUnique().HasDatabaseName("idx_student_submissions_assignment_student_attempt_unique");
            b.HasIndex(x => new { x.ClassId, x.Status }).HasDatabaseName("idx_student_submissions_class_status");
            b.HasIndex(x => x.StudentId).HasDatabaseName("idx_student_submissions_student");
            b.HasIndex(x => x.Status).HasDatabaseName("idx_student_submissions_status");
        });

        // ExcelImportPreview Configuration
        builder.Entity<ExcelImportPreviewEntity>(b =>
        {
            b.ToTable("excel_import_previews");
            b.HasKey(x => x.Id);
            b.Property(x => x.Token).HasMaxLength(64).IsRequired();
            b.Property(x => x.Module).HasMaxLength(50).IsRequired();
            b.Property(x => x.DuplicateStrategy).HasMaxLength(20).IsRequired();
            b.Property(x => x.PayloadHash).HasMaxLength(64).IsRequired();
            b.Property(x => x.PayloadJson).HasColumnType("nvarchar(max)").IsRequired();
            b.Property(x => x.ExpiresAtUtc).HasColumnType("datetime2").IsRequired();
            b.Property(x => x.ConsumedAtUtc).HasColumnType("datetime2");
            b.Property(x => x.CreatedAtUtc).HasColumnType("datetime2").IsRequired();

            b.HasIndex(x => x.Token).IsUnique().HasDatabaseName("idx_excel_import_previews_token");
            b.HasIndex(x => x.ExpiresAtUtc).HasDatabaseName("idx_excel_import_previews_expires_at");
        });
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        foreach (var entry in ChangeTracker.Entries<BaseEntity>())
        {
            if (entry.State == EntityState.Added)
            {
                entry.Entity.CreatedAt = DateTime.UtcNow;
            }
            else if (entry.State == EntityState.Modified)
            {
                entry.Entity.UpdatedAt = DateTime.UtcNow;
            }
        }

        foreach (var entry in ChangeTracker.Entries<ApplicationUser>())
        {
            if (entry.State == EntityState.Added)
            {
                entry.Entity.CreatedAt = DateTime.UtcNow;
            }
            else if (entry.State == EntityState.Modified)
            {
                entry.Entity.UpdatedAt = DateTime.UtcNow;
            }
        }

        foreach (var entry in ChangeTracker.Entries<VocabularyEntity>())
        {
            if (entry.State == EntityState.Added || entry.State == EntityState.Modified)
            {
                entry.Entity.Hanzi = VocabularyKeyNormalizer.NormalizeHanzi(entry.Entity.Hanzi);
                entry.Entity.Pinyin = (entry.Entity.Pinyin ?? string.Empty).Trim();
                entry.Entity.Homograph = string.IsNullOrWhiteSpace(entry.Entity.Homograph)
                    ? null
                    : entry.Entity.Homograph.Trim();
                entry.Entity.NormalizedPinyin = VocabularyKeyNormalizer.NormalizePinyin(entry.Entity.Pinyin);
                entry.Entity.NormalizedHomograph = VocabularyKeyNormalizer.NormalizeHomograph(entry.Entity.Homograph);
            }
        }

        return base.SaveChangesAsync(cancellationToken);
    }
}
