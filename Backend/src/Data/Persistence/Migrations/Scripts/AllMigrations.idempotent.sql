IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE TABLE [auth_audit_records] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NULL,
        [Username] nvarchar(100) NULL,
        [Action] nvarchar(50) NOT NULL,
        [IpAddress] nvarchar(50) NULL,
        [UserAgent] nvarchar(500) NULL,
        [Success] bit NOT NULL,
        [Details] nvarchar(1000) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_auth_audit_records] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE TABLE [refresh_tokens] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [TokenHash] nvarchar(128) NOT NULL,
        [ExpiresAt] datetime2 NOT NULL,
        [RevokedAt] datetime2 NULL,
        [ReplacedByTokenHash] nvarchar(128) NULL,
        [CreatedByIp] nvarchar(50) NULL,
        [RevokedByIp] nvarchar(50) NULL,
        [RevocationReason] nvarchar(255) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_refresh_tokens] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE TABLE [roles] (
        [Id] uniqueidentifier NOT NULL,
        [Description] nvarchar(255) NULL,
        [Name] nvarchar(256) NULL,
        [NormalizedName] nvarchar(256) NULL,
        [ConcurrencyStamp] nvarchar(max) NULL,
        CONSTRAINT [PK_roles] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE TABLE [users] (
        [Id] uniqueidentifier NOT NULL,
        [DisplayName] nvarchar(100) NOT NULL,
        [AvatarUrl] nvarchar(max) NULL,
        [Status] nvarchar(30) NOT NULL,
        [LockReason] nvarchar(500) NULL,
        [LockedAt] datetime2 NULL,
        [Notes] nvarchar(1000) NULL,
        [CurrentHskLevel] nvarchar(20) NULL DEFAULT N'HSK 1',
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        [LastLoginAt] datetime2 NULL,
        [IsDeleted] bit NOT NULL DEFAULT CAST(0 AS bit),
        [DeletedAt] datetime2 NULL,
        [UserName] nvarchar(256) NULL,
        [NormalizedUserName] nvarchar(256) NULL,
        [Email] nvarchar(256) NULL,
        [NormalizedEmail] nvarchar(256) NULL,
        [EmailConfirmed] bit NOT NULL,
        [PasswordHash] nvarchar(max) NULL,
        [SecurityStamp] nvarchar(max) NULL,
        [ConcurrencyStamp] nvarchar(max) NULL,
        [PhoneNumber] nvarchar(max) NULL,
        [PhoneNumberConfirmed] bit NOT NULL,
        [TwoFactorEnabled] bit NOT NULL,
        [LockoutEnd] datetimeoffset NULL,
        [LockoutEnabled] bit NOT NULL,
        [AccessFailedCount] int NOT NULL,
        CONSTRAINT [PK_users] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE TABLE [role_claims] (
        [Id] int NOT NULL IDENTITY,
        [RoleId] uniqueidentifier NOT NULL,
        [ClaimType] nvarchar(max) NULL,
        [ClaimValue] nvarchar(max) NULL,
        CONSTRAINT [PK_role_claims] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_role_claims_roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [roles] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE TABLE [user_claims] (
        [Id] int NOT NULL IDENTITY,
        [UserId] uniqueidentifier NOT NULL,
        [ClaimType] nvarchar(max) NULL,
        [ClaimValue] nvarchar(max) NULL,
        CONSTRAINT [PK_user_claims] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_user_claims_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE TABLE [user_logins] (
        [LoginProvider] nvarchar(450) NOT NULL,
        [ProviderKey] nvarchar(450) NOT NULL,
        [ProviderDisplayName] nvarchar(max) NULL,
        [UserId] uniqueidentifier NOT NULL,
        CONSTRAINT [PK_user_logins] PRIMARY KEY ([LoginProvider], [ProviderKey]),
        CONSTRAINT [FK_user_logins_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE TABLE [user_roles] (
        [UserId] uniqueidentifier NOT NULL,
        [RoleId] uniqueidentifier NOT NULL,
        CONSTRAINT [PK_user_roles] PRIMARY KEY ([UserId], [RoleId]),
        CONSTRAINT [FK_user_roles_roles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [roles] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_user_roles_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE TABLE [user_tokens] (
        [UserId] uniqueidentifier NOT NULL,
        [LoginProvider] nvarchar(450) NOT NULL,
        [Name] nvarchar(450) NOT NULL,
        [Value] nvarchar(max) NULL,
        CONSTRAINT [PK_user_tokens] PRIMARY KEY ([UserId], [LoginProvider], [Name]),
        CONSTRAINT [FK_user_tokens_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE INDEX [idx_audit_records_created_at] ON [auth_audit_records] ([CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE INDEX [idx_audit_records_user_id] ON [auth_audit_records] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE INDEX [idx_refresh_tokens_hash] ON [refresh_tokens] ([TokenHash]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE INDEX [idx_refresh_tokens_user_expiry] ON [refresh_tokens] ([UserId], [ExpiresAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE INDEX [idx_refresh_tokens_user_id] ON [refresh_tokens] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE INDEX [IX_role_claims_RoleId] ON [role_claims] ([RoleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [RoleNameIndex] ON [roles] ([NormalizedName]) WHERE [NormalizedName] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE INDEX [IX_user_claims_UserId] ON [user_claims] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE INDEX [IX_user_logins_UserId] ON [user_logins] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE INDEX [IX_user_roles_RoleId] ON [user_roles] ([RoleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    CREATE INDEX [EmailIndex] ON [users] ([NormalizedEmail]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UserNameIndex] ON [users] ([NormalizedUserName]) WHERE [NormalizedUserName] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103143751_InitialSqlServerCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261103143751_InitialSqlServerCreate', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE TABLE [student_daily_activities] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [ActivityDate] nvarchar(10) NOT NULL,
        [Minutes] int NOT NULL,
        [XpEarned] int NOT NULL,
        [CompletedLessonsJson] nvarchar(max) NOT NULL,
        [ExercisesCompleted] int NOT NULL,
        [ReviewsCompleted] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_student_daily_activities] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_student_daily_activities_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE TABLE [student_learning_profiles] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [SelectedHskLevel] int NOT NULL,
        [CurrentLessonId] nvarchar(50) NOT NULL,
        [XpTotal] int NOT NULL,
        [StreakDays] int NOT NULL,
        [LastActivityDate] nvarchar(10) NOT NULL,
        [TargetDailyMinutes] int NOT NULL,
        [TargetDailyXp] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_student_learning_profiles] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_student_learning_profiles_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE TABLE [student_lesson_progress] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [LessonId] nvarchar(50) NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [CurrentStepIndex] int NOT NULL,
        [MaxUnlockedStepIndex] int NOT NULL,
        [QuizScore] int NULL,
        [TotalQuizQuestions] int NULL,
        [XpEarned] int NOT NULL,
        [CompletedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_student_lesson_progress] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_student_lesson_progress_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE TABLE [student_practice_attempts] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [ExerciseId] nvarchar(100) NOT NULL,
        [QuestionId] nvarchar(100) NULL,
        [KnowledgePointId] nvarchar(100) NOT NULL,
        [TopicTitle] nvarchar(200) NOT NULL,
        [Category] nvarchar(50) NOT NULL,
        [HskLevel] int NOT NULL,
        [UserAnswer] nvarchar(500) NOT NULL,
        [IsCorrect] bit NOT NULL,
        [AttemptedAt] datetime2 NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_student_practice_attempts] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_student_practice_attempts_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE TABLE [student_vocabulary_progress] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [VocabularyId] nvarchar(100) NOT NULL,
        [Hanzi] nvarchar(50) NULL,
        [Pinyin] nvarchar(100) NULL,
        [Status] nvarchar(20) NOT NULL,
        [FirstLearnedAt] datetime2 NOT NULL,
        [LastReviewedAt] datetime2 NOT NULL,
        [NextReviewAt] datetime2 NOT NULL,
        [ReviewCount] int NOT NULL,
        [CorrectCount] int NOT NULL,
        [SrsStage] int NOT NULL,
        [Stability] float NOT NULL,
        [Difficulty] float NOT NULL,
        [IntervalDays] int NOT NULL,
        [Repetitions] int NOT NULL,
        [EaseFactor] float NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_student_vocabulary_progress] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_student_vocabulary_progress_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE TABLE [student_xp_transactions] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [EventId] nvarchar(150) NOT NULL,
        [Amount] int NOT NULL,
        [Source] nvarchar(50) NOT NULL,
        [Description] nvarchar(255) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_student_xp_transactions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_student_xp_transactions_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_daily_activities_user_date] ON [student_daily_activities] ([UserId], [ActivityDate]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_student_learning_profiles_user_id] ON [student_learning_profiles] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_student_lesson_progress_user_lesson] ON [student_lesson_progress] ([UserId], [LessonId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE INDEX [idx_practice_attempts_user_attempted] ON [student_practice_attempts] ([UserId], [AttemptedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_vocabulary_progress_user_vocab] ON [student_vocabulary_progress] ([UserId], [VocabularyId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_xp_transactions_user_event] ON [student_xp_transactions] ([UserId], [EventId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261103165910_AddStudentLearningProgressTables'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261103165910_AddStudentLearningProgressTables', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE TABLE [courses] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(50) NOT NULL,
        [Title] nvarchar(150) NOT NULL,
        [Description] nvarchar(1000) NULL,
        [HskLevel] int NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'PUBLISHED',
        [OrderIndex] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_courses] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE TABLE [lessons] (
        [Id] uniqueidentifier NOT NULL,
        [CourseId] uniqueidentifier NOT NULL,
        [LessonNumber] int NOT NULL,
        [TitleZh] nvarchar(150) NOT NULL,
        [TitleVi] nvarchar(150) NOT NULL,
        [Pinyin] nvarchar(150) NULL,
        [Summary] nvarchar(1000) NULL,
        [DurationMinutes] int NOT NULL,
        [XpReward] int NOT NULL,
        [OrderIndex] int NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'PUBLISHED',
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_lessons] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_lessons_courses_CourseId] FOREIGN KEY ([CourseId]) REFERENCES [courses] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE TABLE [grammar_points] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(50) NOT NULL,
        [Title] nvarchar(150) NOT NULL,
        [PinyinTitle] nvarchar(150) NOT NULL,
        [HskLevel] int NOT NULL,
        [Category] nvarchar(50) NOT NULL,
        [StructureFormula] nvarchar(255) NOT NULL,
        [Explanation] nvarchar(max) NOT NULL,
        [Difficulty] nvarchar(30) NOT NULL,
        [ExamplesJson] nvarchar(max) NOT NULL,
        [PracticeJson] nvarchar(max) NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'PUBLISHED',
        [LessonId] uniqueidentifier NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_grammar_points] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_grammar_points_lessons_LessonId] FOREIGN KEY ([LessonId]) REFERENCES [lessons] ([Id]) ON DELETE SET NULL
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE TABLE [vocabularies] (
        [Id] uniqueidentifier NOT NULL,
        [HskLevel] int NOT NULL,
        [Hanzi] nvarchar(50) NOT NULL,
        [Traditional] nvarchar(50) NULL,
        [Pinyin] nvarchar(100) NOT NULL,
        [MeaningVi] nvarchar(255) NOT NULL,
        [MeaningEn] nvarchar(255) NULL,
        [PartOfSpeech] nvarchar(50) NULL,
        [AudioUrl] nvarchar(500) NULL,
        [ExamplesJson] nvarchar(max) NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'PUBLISHED',
        [LessonId] uniqueidentifier NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_vocabularies] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_vocabularies_lessons_LessonId] FOREIGN KEY ([LessonId]) REFERENCES [lessons] ([Id]) ON DELETE SET NULL
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE TABLE [exercises] (
        [Id] uniqueidentifier NOT NULL,
        [Type] nvarchar(50) NOT NULL,
        [Skill] nvarchar(50) NOT NULL,
        [HskLevel] int NOT NULL,
        [Title] nvarchar(255) NOT NULL,
        [Instruction] nvarchar(500) NOT NULL,
        [PromptHanzi] nvarchar(500) NULL,
        [PromptPinyin] nvarchar(500) NULL,
        [PromptVietnamese] nvarchar(500) NULL,
        [AudioUrl] nvarchar(500) NULL,
        [OptionsJson] nvarchar(max) NULL,
        [CorrectOptionIndex] int NULL,
        [CorrectAnswer] nvarchar(500) NULL,
        [Explanation] nvarchar(1000) NULL,
        [XpReward] int NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'PUBLISHED',
        [LessonId] uniqueidentifier NULL,
        [GrammarPointId] uniqueidentifier NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_exercises] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_exercises_grammar_points_GrammarPointId] FOREIGN KEY ([GrammarPointId]) REFERENCES [grammar_points] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_exercises_lessons_LessonId] FOREIGN KEY ([LessonId]) REFERENCES [lessons] ([Id]) ON DELETE SET NULL
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_courses_code] ON [courses] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_courses_hsk_level] ON [courses] ([HskLevel]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_exercises_hsk_level] ON [exercises] ([HskLevel]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_exercises_skill] ON [exercises] ([Skill]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_exercises_status] ON [exercises] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [IX_exercises_GrammarPointId] ON [exercises] ([GrammarPointId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [IX_exercises_LessonId] ON [exercises] ([LessonId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_grammar_points_code] ON [grammar_points] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_grammar_points_hsk_level] ON [grammar_points] ([HskLevel]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_grammar_points_status] ON [grammar_points] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [IX_grammar_points_LessonId] ON [grammar_points] ([LessonId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_lessons_course_number] ON [lessons] ([CourseId], [LessonNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_lessons_status] ON [lessons] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_vocabularies_hanzi] ON [vocabularies] ([Hanzi]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_vocabularies_hsk_level] ON [vocabularies] ([HskLevel]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [idx_vocabularies_status] ON [vocabularies] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    CREATE INDEX [IX_vocabularies_LessonId] ON [vocabularies] ([LessonId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104102234_AddContentManagementTables'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261104102234_AddContentManagementTables', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104112017_AddUnitManagementTable'
)
BEGIN
    ALTER TABLE [lessons] ADD [UnitId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104112017_AddUnitManagementTable'
)
BEGIN
    CREATE TABLE [units] (
        [Id] uniqueidentifier NOT NULL,
        [CourseId] uniqueidentifier NOT NULL,
        [UnitNumber] int NOT NULL,
        [TitleZh] nvarchar(150) NOT NULL,
        [TitleVi] nvarchar(150) NOT NULL,
        [Description] nvarchar(1000) NULL,
        [OrderIndex] int NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'PUBLISHED',
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_units] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_units_courses_CourseId] FOREIGN KEY ([CourseId]) REFERENCES [courses] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104112017_AddUnitManagementTable'
)
BEGIN
    CREATE INDEX [IX_lessons_UnitId] ON [lessons] ([UnitId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104112017_AddUnitManagementTable'
)
BEGIN
    CREATE INDEX [idx_units_course_number] ON [units] ([CourseId], [UnitNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104112017_AddUnitManagementTable'
)
BEGIN
    CREATE INDEX [idx_units_status] ON [units] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104112017_AddUnitManagementTable'
)
BEGIN
    ALTER TABLE [lessons] ADD CONSTRAINT [FK_lessons_units_UnitId] FOREIGN KEY ([UnitId]) REFERENCES [units] ([Id]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104112017_AddUnitManagementTable'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261104112017_AddUnitManagementTable', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104123000_AddLessonDialogueAndListeningColumns'
)
BEGIN
    ALTER TABLE [lessons] ADD [DialogueJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104123000_AddLessonDialogueAndListeningColumns'
)
BEGIN
    ALTER TABLE [lessons] ADD [ListeningJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104123000_AddLessonDialogueAndListeningColumns'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261104123000_AddLessonDialogueAndListeningColumns', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104130000_AddVocabularySourceMetadata'
)
BEGIN
    IF COLUMNPROPERTY(OBJECT_ID(N'vocabularies'), N'MeaningVi', 'AllowsNull') = 0
        ALTER TABLE [vocabularies] ALTER COLUMN [MeaningVi] nvarchar(255) NULL;
    IF COL_LENGTH(N'vocabularies', N'SourceId') IS NULL
        ALTER TABLE [vocabularies] ADD [SourceId] nvarchar(50) NULL;
    IF COL_LENGTH(N'vocabularies', N'Entry') IS NULL
        ALTER TABLE [vocabularies] ADD [Entry] nvarchar(100) NULL;
    IF COL_LENGTH(N'vocabularies', N'Homograph') IS NULL
        ALTER TABLE [vocabularies] ADD [Homograph] nvarchar(20) NULL;
    IF COL_LENGTH(N'vocabularies', N'LevelLabel') IS NULL
        ALTER TABLE [vocabularies] ADD [LevelLabel] nvarchar(50) NULL;
    IF COL_LENGTH(N'vocabularies', N'SourcePdfPage') IS NULL
        ALTER TABLE [vocabularies] ADD [SourcePdfPage] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104130000_AddVocabularySourceMetadata'
)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'vocabularies') AND name = N'idx_vocabularies_source_id')
        EXEC(N'CREATE INDEX [idx_vocabularies_source_id] ON [vocabularies] ([SourceId]);');
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'vocabularies') AND name = N'idx_vocabularies_lookup')
        EXEC(N'CREATE INDEX [idx_vocabularies_lookup] ON [vocabularies] ([HskLevel], [Hanzi], [Pinyin], [Homograph]);');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104130000_AddVocabularySourceMetadata'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261104130000_AddVocabularySourceMetadata', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104145500_AddVocabularySourceDatasetAndEntryId'
)
BEGIN
    ALTER TABLE [vocabularies] ADD [SourceDataset] nvarchar(100) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104145500_AddVocabularySourceDatasetAndEntryId'
)
BEGIN
    ALTER TABLE [vocabularies] ADD [SourceEntryId] nvarchar(50) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104145500_AddVocabularySourceDatasetAndEntryId'
)
BEGIN
    CREATE INDEX [idx_vocabularies_source_dataset_entry] ON [vocabularies] ([SourceDataset], [SourceEntryId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261104145500_AddVocabularySourceDatasetAndEntryId'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261104145500_AddVocabularySourceDatasetAndEntryId', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105111933_AddUserWalletAndSubscription'
)
BEGIN
    CREATE TABLE [user_subscriptions] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Plan] nvarchar(50) NOT NULL DEFAULT N'Free',
        [StartDate] datetime2 NOT NULL,
        [EndDate] datetime2 NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'ACTIVE',
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_user_subscriptions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_user_subscriptions_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105111933_AddUserWalletAndSubscription'
)
BEGIN
    CREATE TABLE [user_wallets] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Balance] decimal(18,2) NOT NULL DEFAULT 0.0,
        [Currency] nvarchar(10) NOT NULL DEFAULT N'VND',
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_user_wallets] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_user_wallets_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105111933_AddUserWalletAndSubscription'
)
BEGIN
    CREATE TABLE [wallet_transactions] (
        [Id] uniqueidentifier NOT NULL,
        [WalletId] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Amount] decimal(18,2) NOT NULL,
        [BalanceBefore] decimal(18,2) NOT NULL,
        [BalanceAfter] decimal(18,2) NOT NULL,
        [TransactionType] nvarchar(50) NOT NULL,
        [Reason] nvarchar(500) NOT NULL,
        [PerformedByAdminId] uniqueidentifier NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_wallet_transactions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_wallet_transactions_user_wallets_WalletId] FOREIGN KEY ([WalletId]) REFERENCES [user_wallets] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_wallet_transactions_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105111933_AddUserWalletAndSubscription'
)
BEGIN
    CREATE UNIQUE INDEX [idx_user_subscriptions_user_id] ON [user_subscriptions] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105111933_AddUserWalletAndSubscription'
)
BEGIN
    CREATE UNIQUE INDEX [idx_user_wallets_user_id] ON [user_wallets] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105111933_AddUserWalletAndSubscription'
)
BEGIN
    CREATE INDEX [idx_wallet_transactions_user_id] ON [wallet_transactions] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105111933_AddUserWalletAndSubscription'
)
BEGIN
    CREATE INDEX [idx_wallet_transactions_wallet_id] ON [wallet_transactions] ([WalletId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105111933_AddUserWalletAndSubscription'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261105111933_AddUserWalletAndSubscription', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    ALTER TABLE [vocabularies] ADD [SuggestedMeaningVi] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    ALTER TABLE [grammar_points] ADD [CategoryType] nvarchar(100) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    ALTER TABLE [grammar_points] ADD [GrammarType] nvarchar(100) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    ALTER TABLE [grammar_points] ADD [RawExplanationCn] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    ALTER TABLE [grammar_points] ADD [SourceDataset] nvarchar(100) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    ALTER TABLE [grammar_points] ADD [SourceEntryId] nvarchar(50) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    CREATE TABLE [hanzi_characters] (
        [Id] uniqueidentifier NOT NULL,
        [Character] nvarchar(10) NOT NULL,
        [Pinyin] nvarchar(100) NULL,
        [SinoVietnamese] nvarchar(100) NULL,
        [StrokeCount] int NULL,
        [Radical] nvarchar(10) NULL,
        [FirstHskLevel] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_hanzi_characters] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    CREATE TABLE [hanzi_level_requirements] (
        [Id] uniqueidentifier NOT NULL,
        [CharacterId] uniqueidentifier NOT NULL,
        [Character] nvarchar(10) NOT NULL,
        [HskLevel] int NOT NULL,
        [Type] int NOT NULL,
        [TypeName] nvarchar(50) NOT NULL,
        [SourceDataset] nvarchar(100) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_hanzi_level_requirements] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_hanzi_level_requirements_hanzi_characters_CharacterId] FOREIGN KEY ([CharacterId]) REFERENCES [hanzi_characters] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    CREATE INDEX [idx_grammar_points_source_entry] ON [grammar_points] ([SourceDataset], [SourceEntryId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_hanzi_characters_character] ON [hanzi_characters] ([Character]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    CREATE INDEX [idx_hanzi_characters_first_level] ON [hanzi_characters] ([FirstHskLevel]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_hanzi_req_char_level_type] ON [hanzi_level_requirements] ([Character], [HskLevel], [Type]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    CREATE INDEX [idx_hanzi_req_level_type] ON [hanzi_level_requirements] ([HskLevel], [Type]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    CREATE INDEX [IX_hanzi_level_requirements_CharacterId] ON [hanzi_level_requirements] ([CharacterId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261105161541_AddHsk30GrammarAndHanziTables'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261105161541_AddHsk30GrammarAndHanziTables', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261106004600_AddContentReviewAndHanziFields'
)
BEGIN
    ALTER TABLE [vocabularies] ADD [UpdatedByUserId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261106004600_AddContentReviewAndHanziFields'
)
BEGIN
    ALTER TABLE [vocabularies] ADD [ReviewedByUserId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261106004600_AddContentReviewAndHanziFields'
)
BEGIN
    ALTER TABLE [vocabularies] ADD [ReviewedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261106004600_AddContentReviewAndHanziFields'
)
BEGIN
    ALTER TABLE [vocabularies] ADD [ReviewNotes] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261106004600_AddContentReviewAndHanziFields'
)
BEGIN
    ALTER TABLE [grammar_points] ADD [UpdatedByUserId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261106004600_AddContentReviewAndHanziFields'
)
BEGIN
    ALTER TABLE [grammar_points] ADD [ReviewedByUserId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261106004600_AddContentReviewAndHanziFields'
)
BEGIN
    ALTER TABLE [grammar_points] ADD [ReviewedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261106004600_AddContentReviewAndHanziFields'
)
BEGIN
    ALTER TABLE [grammar_points] ADD [ReviewNotes] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261106004600_AddContentReviewAndHanziFields'
)
BEGIN
    ALTER TABLE [hanzi_characters] ADD [MeaningVi] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261106004600_AddContentReviewAndHanziFields'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261106004600_AddContentReviewAndHanziFields', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261109000000_AddLessonReviewAndAuditFields'
)
BEGIN
    ALTER TABLE [lessons] ADD [UpdatedByUserId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261109000000_AddLessonReviewAndAuditFields'
)
BEGIN
    ALTER TABLE [lessons] ADD [ReviewedByUserId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261109000000_AddLessonReviewAndAuditFields'
)
BEGIN
    ALTER TABLE [lessons] ADD [ReviewedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261109000000_AddLessonReviewAndAuditFields'
)
BEGIN
    ALTER TABLE [lessons] ADD [ReviewNotes] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261109000000_AddLessonReviewAndAuditFields'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261109000000_AddLessonReviewAndAuditFields', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    CREATE TABLE [exams] (
        [Id] uniqueidentifier NOT NULL,
        [Code] nvarchar(64) NOT NULL,
        [Title] nvarchar(250) NOT NULL,
        [HskLevel] int NOT NULL,
        [ExamType] nvarchar(32) NOT NULL DEFAULT N'MOCK',
        [Description] nvarchar(1000) NULL,
        [Instructions] nvarchar(max) NULL,
        [DurationMinutes] int NOT NULL,
        [PassingScore] int NOT NULL,
        [TotalPoints] int NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'DRAFT',
        [IsDeleted] bit NOT NULL,
        [CreatedByUserId] uniqueidentifier NULL,
        [UpdatedByUserId] uniqueidentifier NULL,
        [ReviewedByUserId] uniqueidentifier NULL,
        [ReviewedAt] datetime2 NULL,
        [ReviewNotes] nvarchar(1000) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_exams] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    CREATE TABLE [exam_questions] (
        [Id] uniqueidentifier NOT NULL,
        [ExamId] uniqueidentifier NOT NULL,
        [ExerciseId] uniqueidentifier NOT NULL,
        [SectionName] nvarchar(64) NOT NULL DEFAULT N'Đọc hiểu',
        [OrderIndex] int NOT NULL,
        [Points] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_exam_questions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_exam_questions_exams_ExamId] FOREIGN KEY ([ExamId]) REFERENCES [exams] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_exam_questions_exercises_ExerciseId] FOREIGN KEY ([ExerciseId]) REFERENCES [exercises] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    CREATE TABLE [student_exam_attempts] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [ExamId] uniqueidentifier NOT NULL,
        [Score] int NOT NULL,
        [MaxScore] int NOT NULL,
        [IsPassed] bit NOT NULL,
        [TimeSpentSeconds] int NOT NULL,
        [AnswersJson] nvarchar(max) NULL,
        [StartedAt] datetime2 NOT NULL,
        [SubmittedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_student_exam_attempts] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_student_exam_attempts_exams_ExamId] FOREIGN KEY ([ExamId]) REFERENCES [exams] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_student_exam_attempts_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_exam_questions_exam_exercise] ON [exam_questions] ([ExamId], [ExerciseId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    CREATE INDEX [idx_exam_questions_exam_order] ON [exam_questions] ([ExamId], [OrderIndex]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    CREATE INDEX [IX_exam_questions_ExerciseId] ON [exam_questions] ([ExerciseId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_exams_code] ON [exams] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    CREATE INDEX [idx_exams_hsk_status] ON [exams] ([HskLevel], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    CREATE INDEX [idx_student_exam_attempts_exam_user] ON [student_exam_attempts] ([ExamId], [UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    CREATE INDEX [IX_student_exam_attempts_UserId] ON [student_exam_attempts] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111060000_AddExamRepositoryTables'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261111060000_AddExamRepositoryTables', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [ContentHash] nvarchar(64) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [Difficulty] nvarchar(20) NOT NULL DEFAULT N'MEDIUM';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [QualityScore] float NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [ReviewNotes] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [ReviewStatus] nvarchar(30) NOT NULL DEFAULT N'DRAFT';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [ReviewedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [ReviewedByUserId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [SourceId] nvarchar(200) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [SourceLicense] nvarchar(100) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [Tags] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD [VocabularyId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    CREATE TABLE [question_bank_practice_sessions] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [HskLevel] int NULL,
        [Skill] nvarchar(50) NULL,
        [Difficulty] nvarchar(20) NULL,
        [Mode] nvarchar(30) NOT NULL DEFAULT N'random',
        [Status] nvarchar(20) NOT NULL DEFAULT N'IN_PROGRESS',
        [TotalQuestions] int NOT NULL,
        [CorrectCount] int NOT NULL,
        [XpAwarded] int NOT NULL,
        [Accuracy] float NOT NULL,
        [TimeSpentSeconds] int NOT NULL,
        [ExerciseIdsJson] nvarchar(max) NOT NULL,
        [SelectionReasonsJson] nvarchar(max) NOT NULL,
        [AnswersJson] nvarchar(max) NULL,
        [StartedAt] datetime2 NOT NULL,
        [CompletedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_question_bank_practice_sessions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_question_bank_practice_sessions_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    CREATE INDEX [idx_practice_attempts_user_hsk_correct] ON [student_practice_attempts] ([UserId], [HskLevel], [IsCorrect]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    CREATE INDEX [idx_exercises_content_hash] ON [exercises] ([ContentHash]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    CREATE INDEX [idx_exercises_hsk_skill_diff_status] ON [exercises] ([HskLevel], [Skill], [Difficulty], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    CREATE INDEX [idx_exercises_review_status] ON [exercises] ([ReviewStatus]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    CREATE INDEX [idx_exercises_source_id] ON [exercises] ([SourceId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    CREATE INDEX [idx_exercises_type] ON [exercises] ([Type]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    CREATE INDEX [idx_exercises_vocab_id] ON [exercises] ([VocabularyId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    CREATE INDEX [idx_qb_practice_sessions_user_started] ON [question_bank_practice_sessions] ([UserId], [StartedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    ALTER TABLE [exercises] ADD CONSTRAINT [FK_exercises_vocabularies_VocabularyId] FOREIGN KEY ([VocabularyId]) REFERENCES [vocabularies] ([Id]) ON DELETE SET NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN

                    UPDATE exercises
                    SET ReviewStatus = 'APPROVED',
                        SourceId = COALESCE(SourceId, 'curriculum-seed'),
                        SourceLicense = COALESCE(SourceLicense, 'INTERNAL_AUTHORED'),
                        QualityScore = COALESCE(QualityScore, 100.0),
                        Difficulty = CASE
                            WHEN HskLevel = 1 THEN 'EASY'
                            WHEN HskLevel >= 4 THEN 'HARD'
                            ELSE 'MEDIUM'
                        END
                    WHERE Status = 'PUBLISHED' AND ReviewStatus = 'DRAFT';

END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111152940_AddQuestionBankArchitecture'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261111152940_AddQuestionBankArchitecture', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111170115_AddAdministrativeApprovalFields'
)
BEGIN
    ALTER TABLE [exercises] ADD [AdministrativeApprovalNotes] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111170115_AddAdministrativeApprovalFields'
)
BEGIN
    ALTER TABLE [exercises] ADD [AdministrativeApprovalScope] nvarchar(120) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111170115_AddAdministrativeApprovalFields'
)
BEGIN
    ALTER TABLE [exercises] ADD [AdministrativeApprovalSource] nvarchar(120) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111170115_AddAdministrativeApprovalFields'
)
BEGIN
    ALTER TABLE [exercises] ADD [AdministrativeApprovalStatus] nvarchar(30) NOT NULL DEFAULT N'NONE';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111170115_AddAdministrativeApprovalFields'
)
BEGIN
    ALTER TABLE [exercises] ADD [AdministrativeApprovedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111170115_AddAdministrativeApprovalFields'
)
BEGIN
    ALTER TABLE [exercises] ADD [HumanAcademicReviewStatus] nvarchar(30) NOT NULL DEFAULT N'NOT_REVIEWED';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111170115_AddAdministrativeApprovalFields'
)
BEGIN
    CREATE INDEX [idx_exercises_hsk_admin_approval] ON [exercises] ([HskLevel], [AdministrativeApprovalStatus]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111170115_AddAdministrativeApprovalFields'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261111170115_AddAdministrativeApprovalFields', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111173747_AddLessonVocabulariesAndNormalizedKeys'
)
BEGIN
    ALTER TABLE [vocabularies] ADD [NormalizedHomograph] nvarchar(20) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111173747_AddLessonVocabulariesAndNormalizedKeys'
)
BEGIN
    ALTER TABLE [vocabularies] ADD [NormalizedPinyin] nvarchar(100) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111173747_AddLessonVocabulariesAndNormalizedKeys'
)
BEGIN
    CREATE TABLE [lesson_vocabularies] (
        [LessonId] uniqueidentifier NOT NULL,
        [VocabularyId] uniqueidentifier NOT NULL,
        [SortOrder] int NOT NULL DEFAULT 0,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_lesson_vocabularies] PRIMARY KEY ([LessonId], [VocabularyId]),
        CONSTRAINT [FK_lesson_vocabularies_lessons_LessonId] FOREIGN KEY ([LessonId]) REFERENCES [lessons] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_lesson_vocabularies_vocabularies_VocabularyId] FOREIGN KEY ([VocabularyId]) REFERENCES [vocabularies] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111173747_AddLessonVocabulariesAndNormalizedKeys'
)
BEGIN
    CREATE INDEX [idx_vocabularies_normalized_key] ON [vocabularies] ([HskLevel], [Hanzi], [NormalizedPinyin], [NormalizedHomograph]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111173747_AddLessonVocabulariesAndNormalizedKeys'
)
BEGIN
    CREATE INDEX [idx_lesson_vocabularies_vocabulary_id] ON [lesson_vocabularies] ([VocabularyId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111173747_AddLessonVocabulariesAndNormalizedKeys'
)
BEGIN

    UPDATE vocabularies
    SET
        Hanzi = LTRIM(RTRIM(Hanzi)),
        Pinyin = LTRIM(RTRIM(Pinyin)),
        NormalizedPinyin = LOWER(
            REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
                LTRIM(RTRIM(Pinyin)),
                N' ', N''),
                NCHAR(160), N''),
                N'''', N''),
                NCHAR(8217), N''),
                N'-', N''),
                N'·', N''),
                N'•', N''),
                N'/', N''),
                N'.', N''),
                N',', N''),
                N'(', N'')
        ),
        NormalizedHomograph = ISNULL(LTRIM(RTRIM(Homograph)), N'');

    UPDATE vocabularies
    SET NormalizedPinyin = REPLACE(NormalizedPinyin, N')', N'');

    INSERT INTO lesson_vocabularies (LessonId, VocabularyId, SortOrder, CreatedAt)
    SELECT v.LessonId, v.Id, 0, SYSUTCDATETIME()
    FROM vocabularies v
    INNER JOIN lessons l ON l.Id = v.LessonId
    WHERE v.LessonId IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM lesson_vocabularies lv
          WHERE lv.LessonId = v.LessonId AND lv.VocabularyId = v.Id
      );

END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111173747_AddLessonVocabulariesAndNormalizedKeys'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261111173747_AddLessonVocabulariesAndNormalizedKeys', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111174226_EnforceVocabularyUniqueCanonicalKey'
)
BEGIN
    DROP INDEX [idx_vocabularies_normalized_key] ON [vocabularies];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111174226_EnforceVocabularyUniqueCanonicalKey'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [UQ_vocabularies_active_canonical_key] ON [vocabularies] ([HskLevel], [Hanzi], [NormalizedPinyin], [NormalizedHomograph]) WHERE [Status] <> N''ARCHIVED''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261111174226_EnforceVocabularyUniqueCanonicalKey'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261111174226_EnforceVocabularyUniqueCanonicalKey', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE TABLE [ai_conversation_sessions] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [SessionType] nvarchar(30) NOT NULL,
        [HskLevel] int NOT NULL,
        [ScenarioCode] nvarchar(80) NOT NULL,
        [ScenarioTitle] nvarchar(200) NOT NULL,
        [Status] nvarchar(30) NOT NULL,
        [ShowPinyin] bit NOT NULL,
        [ShowVietnamese] bit NOT NULL,
        [MessageCount] int NOT NULL,
        [StartedAt] datetime2 NOT NULL,
        [EndedAt] datetime2 NULL,
        [SummaryVi] nvarchar(1000) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_ai_conversation_sessions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_ai_conversation_sessions_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE TABLE [ai_generated_exercises] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [HskLevel] int NOT NULL,
        [LessonId] uniqueidentifier NULL,
        [SourceType] nvarchar(30) NOT NULL,
        [ExerciseType] nvarchar(40) NOT NULL,
        [OriginTag] nvarchar(40) NOT NULL,
        [AcademicStatus] nvarchar(50) NOT NULL,
        [SourceReviewNote] nvarchar(500) NULL,
        [PromptZh] nvarchar(max) NOT NULL,
        [PromptPinyin] nvarchar(max) NULL,
        [PromptVi] nvarchar(max) NULL,
        [OptionsJson] nvarchar(max) NULL,
        [CorrectIndex] int NULL,
        [CorrectAnswer] nvarchar(500) NULL,
        [ExplanationVi] nvarchar(max) NOT NULL,
        [MetadataJson] nvarchar(max) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_ai_generated_exercises] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_ai_generated_exercises_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE TABLE [ai_usage_logs] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Feature] nvarchar(40) NOT NULL,
        [Provider] nvarchar(30) NOT NULL,
        [Model] nvarchar(100) NOT NULL,
        [IsMock] bit NOT NULL,
        [PromptTokens] int NOT NULL,
        [CompletionTokens] int NOT NULL,
        [TotalTokens] int NOT NULL,
        [LatencyMs] int NOT NULL,
        [Success] bit NOT NULL,
        [ErrorCode] nvarchar(80) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_ai_usage_logs] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE TABLE [learning_skill_statistics] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [SkillCategory] nvarchar(30) NOT NULL,
        [TotalAttempts] int NOT NULL,
        [CorrectAttempts] int NOT NULL,
        [IncorrectAttempts] int NOT NULL,
        [AccuracyPercent] float NOT NULL,
        [WeakTopicsJson] nvarchar(max) NULL,
        [LastAssessedAt] datetime2 NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_learning_skill_statistics] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_learning_skill_statistics_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE TABLE [ai_messages] (
        [Id] uniqueidentifier NOT NULL,
        [SessionId] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Role] nvarchar(20) NOT NULL,
        [ContentZh] nvarchar(max) NOT NULL,
        [Pinyin] nvarchar(max) NULL,
        [ContentVi] nvarchar(max) NULL,
        [CorrectionJson] nvarchar(max) NULL,
        [StructuredPayloadJson] nvarchar(max) NULL,
        [Model] nvarchar(100) NULL,
        [PromptTokens] int NOT NULL,
        [CompletionTokens] int NOT NULL,
        [LatencyMs] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_ai_messages] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_ai_messages_ai_conversation_sessions_SessionId] FOREIGN KEY ([SessionId]) REFERENCES [ai_conversation_sessions] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE TABLE [ai_exercise_attempts] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [AiExerciseId] uniqueidentifier NOT NULL,
        [UserAnswer] nvarchar(500) NOT NULL,
        [SelectedIndex] int NULL,
        [IsCorrect] bit NOT NULL,
        [SkillCategory] nvarchar(30) NOT NULL,
        [AttemptedAt] datetime2 NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_ai_exercise_attempts] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_ai_exercise_attempts_ai_generated_exercises_AiExerciseId] FOREIGN KEY ([AiExerciseId]) REFERENCES [ai_generated_exercises] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE INDEX [idx_ai_sessions_user_started] ON [ai_conversation_sessions] ([UserId], [StartedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE INDEX [idx_ai_exercise_attempts_user] ON [ai_exercise_attempts] ([UserId], [AttemptedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE INDEX [IX_ai_exercise_attempts_AiExerciseId] ON [ai_exercise_attempts] ([AiExerciseId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE INDEX [idx_ai_exercises_user_hsk] ON [ai_generated_exercises] ([UserId], [HskLevel], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE INDEX [idx_ai_messages_session_created] ON [ai_messages] ([SessionId], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE INDEX [idx_ai_usage_logs_user_created] ON [ai_usage_logs] ([UserId], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    CREATE UNIQUE INDEX [idx_learning_skill_stats_user_skill] ON [learning_skill_statistics] ([UserId], [SkillCategory]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261112150501_AddAiLearningEngineTables'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261112150501_AddAiLearningEngineTables', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113105123_AddLearningVideosTable'
)
BEGIN
    CREATE TABLE [learning_videos] (
        [Id] uniqueidentifier NOT NULL,
        [Title] nvarchar(250) NOT NULL,
        [Description] nvarchar(2000) NULL,
        [SourceType] nvarchar(50) NOT NULL DEFAULT N'YouTube',
        [YouTubeVideoId] nvarchar(50) NULL,
        [StoragePath] nvarchar(500) NULL,
        [ThumbnailUrl] nvarchar(1000) NOT NULL,
        [DurationSeconds] int NOT NULL DEFAULT 0,
        [HskLevel] int NOT NULL DEFAULT 1,
        [Topic] nvarchar(100) NOT NULL DEFAULT N'Giao tiếp hàng ngày',
        [Status] nvarchar(50) NOT NULL DEFAULT N'Draft',
        [ViewCount] int NOT NULL DEFAULT 0,
        [LessonId] uniqueidentifier NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_learning_videos] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_learning_videos_lessons_LessonId] FOREIGN KEY ([LessonId]) REFERENCES [lessons] ([Id]) ON DELETE SET NULL
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113105123_AddLearningVideosTable'
)
BEGIN
    CREATE INDEX [idx_learning_videos_hsk_level] ON [learning_videos] ([HskLevel]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113105123_AddLearningVideosTable'
)
BEGIN
    CREATE INDEX [idx_learning_videos_source_type] ON [learning_videos] ([SourceType]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113105123_AddLearningVideosTable'
)
BEGIN
    CREATE INDEX [idx_learning_videos_status] ON [learning_videos] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113105123_AddLearningVideosTable'
)
BEGIN
    CREATE INDEX [idx_learning_videos_status_hsk_created] ON [learning_videos] ([Status], [HskLevel], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113105123_AddLearningVideosTable'
)
BEGIN
    CREATE INDEX [idx_learning_videos_topic] ON [learning_videos] ([Topic]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113105123_AddLearningVideosTable'
)
BEGIN
    CREATE INDEX [IX_learning_videos_LessonId] ON [learning_videos] ([LessonId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113105123_AddLearningVideosTable'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261113105123_AddLearningVideosTable', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113151257_AddVideoStorageOutboxAndUploadAssets'
)
BEGIN
    CREATE TABLE [video_storage_cleanup_jobs] (
        [Id] uniqueidentifier NOT NULL,
        [StoragePath] nvarchar(500) NOT NULL,
        [StorageProvider] nvarchar(50) NOT NULL DEFAULT N'Unknown',
        [Status] nvarchar(50) NOT NULL DEFAULT N'Pending',
        [Reason] nvarchar(100) NOT NULL DEFAULT N'VideoDeleted',
        [RetryCount] int NOT NULL DEFAULT 0,
        [NextRetryAt] datetime2 NULL,
        [LastError] nvarchar(2000) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [ProcessedAt] datetime2 NULL,
        [LeaseOwner] nvarchar(100) NULL,
        [LeaseExpiresAt] datetime2 NULL,
        CONSTRAINT [PK_video_storage_cleanup_jobs] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113151257_AddVideoStorageOutboxAndUploadAssets'
)
BEGIN
    CREATE TABLE [video_upload_assets] (
        [Id] uniqueidentifier NOT NULL,
        [StoragePath] nvarchar(500) NOT NULL,
        [StorageProvider] nvarchar(50) NOT NULL DEFAULT N'Unknown',
        [UploadedByUserId] nvarchar(450) NOT NULL,
        [UploadStatus] nvarchar(50) NOT NULL DEFAULT N'Completed',
        [CreatedAt] datetime2 NOT NULL,
        [ExpiresAt] datetime2 NOT NULL,
        [LinkedVideoId] uniqueidentifier NULL,
        [ContentType] nvarchar(100) NOT NULL,
        [FileSizeBytes] bigint NOT NULL DEFAULT CAST(0 AS bigint),
        [AssetType] nvarchar(50) NOT NULL DEFAULT N'Video',
        CONSTRAINT [PK_video_upload_assets] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_video_upload_assets_learning_videos_LinkedVideoId] FOREIGN KEY ([LinkedVideoId]) REFERENCES [learning_videos] ([Id]) ON DELETE SET NULL
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113151257_AddVideoStorageOutboxAndUploadAssets'
)
BEGIN
    CREATE INDEX [idx_cleanup_jobs_lease_expires] ON [video_storage_cleanup_jobs] ([LeaseExpiresAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113151257_AddVideoStorageOutboxAndUploadAssets'
)
BEGIN
    CREATE INDEX [idx_cleanup_jobs_status_retry_created] ON [video_storage_cleanup_jobs] ([Status], [NextRetryAt], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113151257_AddVideoStorageOutboxAndUploadAssets'
)
BEGIN
    CREATE INDEX [idx_upload_assets_linked_video] ON [video_upload_assets] ([LinkedVideoId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113151257_AddVideoStorageOutboxAndUploadAssets'
)
BEGIN
    CREATE INDEX [idx_upload_assets_status_user] ON [video_upload_assets] ([UploadStatus], [UploadedByUserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113151257_AddVideoStorageOutboxAndUploadAssets'
)
BEGIN
    CREATE INDEX [idx_upload_assets_storage_path] ON [video_upload_assets] ([StoragePath]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261113151257_AddVideoStorageOutboxAndUploadAssets'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261113151257_AddVideoStorageOutboxAndUploadAssets', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE TABLE [student_learning_goals] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [TargetHskLevel] int NOT NULL,
        [DailyStudyMinutes] int NOT NULL,
        [StudyDaysPerWeek] int NOT NULL,
        [TargetDate] datetime2 NULL,
        [PrioritySkillsJson] nvarchar(max) NOT NULL,
        [IntensityMode] nvarchar(50) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_student_learning_goals] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_student_learning_goals_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE TABLE [personalized_learning_paths] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [GoalId] uniqueidentifier NULL,
        [Title] nvarchar(250) NOT NULL,
        [TargetHskLevel] int NOT NULL,
        [CurrentEstimatedHskLevel] int NULL,
        [TotalEstimatedWeeks] int NOT NULL,
        [TotalLessonsCount] int NOT NULL,
        [CompletedLessonsCount] int NOT NULL,
        [OverallProgressPercent] float NOT NULL,
        [Status] nvarchar(50) NOT NULL,
        [PedagogicalRationaleVi] nvarchar(max) NULL,
        [AiFocusTipsVi] nvarchar(max) NULL,
        [GeneratedAt] datetime2 NOT NULL,
        [LastReplannedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_personalized_learning_paths] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_personalized_learning_paths_student_learning_goals_GoalId] FOREIGN KEY ([GoalId]) REFERENCES [student_learning_goals] ([Id]),
        CONSTRAINT [FK_personalized_learning_paths_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE TABLE [daily_learning_tasks] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [LearningPathId] uniqueidentifier NULL,
        [PlanDate] datetime2 NOT NULL,
        [TaskType] nvarchar(50) NOT NULL,
        [Title] nvarchar(250) NOT NULL,
        [Description] nvarchar(max) NULL,
        [EstimatedMinutes] int NOT NULL,
        [Priority] int NOT NULL,
        [TargetSkill] nvarchar(50) NOT NULL,
        [TargetHskLevel] int NOT NULL,
        [ResourceId] nvarchar(100) NULL,
        [DestinationRoute] nvarchar(250) NOT NULL,
        [CompletionStatus] nvarchar(50) NOT NULL,
        [CompletedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_daily_learning_tasks] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_daily_learning_tasks_personalized_learning_paths_LearningPathId] FOREIGN KEY ([LearningPathId]) REFERENCES [personalized_learning_paths] ([Id]),
        CONSTRAINT [FK_daily_learning_tasks_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE TABLE [learning_path_milestones] (
        [Id] uniqueidentifier NOT NULL,
        [LearningPathId] uniqueidentifier NOT NULL,
        [StageOrder] int NOT NULL,
        [Title] nvarchar(250) NOT NULL,
        [Description] nvarchar(max) NULL,
        [PedagogicalGoalVi] nvarchar(max) NULL,
        [TargetSkillsJson] nvarchar(max) NOT NULL,
        [TopicsJson] nvarchar(max) NOT NULL,
        [LessonIdsJson] nvarchar(max) NOT NULL,
        [EstimatedDays] int NOT NULL,
        [IsCompleted] bit NOT NULL,
        [CompletedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_learning_path_milestones] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_learning_path_milestones_personalized_learning_paths_LearningPathId] FOREIGN KEY ([LearningPathId]) REFERENCES [personalized_learning_paths] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE UNIQUE INDEX [idx_ai_exercise_attempts_user_exercise_unique] ON [ai_exercise_attempts] ([UserId], [AiExerciseId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE INDEX [idx_daily_learning_tasks_path] ON [daily_learning_tasks] ([LearningPathId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE INDEX [idx_daily_learning_tasks_user_date] ON [daily_learning_tasks] ([UserId], [PlanDate]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE INDEX [idx_learning_path_milestones_path] ON [learning_path_milestones] ([LearningPathId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE INDEX [idx_personalized_learning_paths_user] ON [personalized_learning_paths] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE INDEX [IX_personalized_learning_paths_GoalId] ON [personalized_learning_paths] ([GoalId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    CREATE UNIQUE INDEX [idx_student_learning_goals_user] ON [student_learning_goals] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115170022_AddAiPersonalizationPhase3And4'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261115170022_AddAiPersonalizationPhase3And4', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115173345_AddAiPersonalizationPhase5Speaking'
)
BEGIN
    CREATE TABLE [ai_speaking_attempts] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [PracticeType] nvarchar(30) NOT NULL,
        [HskLevel] int NOT NULL,
        [TargetTextZh] nvarchar(500) NOT NULL,
        [TargetPinyin] nvarchar(500) NULL,
        [TargetMeaningVi] nvarchar(500) NULL,
        [RecognizedTranscriptZh] nvarchar(1000) NULL,
        [TranscriptAccuracyPercent] float NOT NULL,
        [OverallPronunciationScore] float NOT NULL,
        [AssessmentMethod] nvarchar(40) NOT NULL,
        [HasAcousticToneData] bit NOT NULL,
        [EvaluationFeedbackVi] nvarchar(max) NULL,
        [WordBreakdownJson] nvarchar(max) NULL,
        [DurationSeconds] int NOT NULL,
        [AudioStorageStatus] nvarchar(30) NOT NULL,
        [AttemptedAt] datetime2 NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_ai_speaking_attempts] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_ai_speaking_attempts_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115173345_AddAiPersonalizationPhase5Speaking'
)
BEGIN
    CREATE INDEX [idx_ai_speaking_attempts_user_type] ON [ai_speaking_attempts] ([UserId], [PracticeType], [AttemptedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261115173345_AddAiPersonalizationPhase5Speaking'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261115173345_AddAiPersonalizationPhase5Speaking', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    ALTER TABLE [learning_videos] ADD [TranscriptPdfName] nvarchar(255) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    ALTER TABLE [learning_videos] ADD [TranscriptPdfPath] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    ALTER TABLE [learning_videos] ADD [TranscriptPdfSizeBytes] bigint NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE TABLE [teaching_classes] (
        [Id] uniqueidentifier NOT NULL,
        [TeacherId] uniqueidentifier NOT NULL,
        [Name] nvarchar(200) NOT NULL,
        [Code] nvarchar(50) NOT NULL,
        [Description] nvarchar(2000) NOT NULL DEFAULT N'',
        [HskLevelId] nvarchar(50) NOT NULL DEFAULT N'level-hsk-1',
        [CourseId] uniqueidentifier NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'UPCOMING',
        [Capacity] int NOT NULL,
        [StartDate] datetime2 NOT NULL,
        [EndDate] datetime2 NULL,
        [LocationType] nvarchar(20) NOT NULL DEFAULT N'ONLINE',
        [MeetingUrl] nvarchar(500) NULL,
        [RoomLocation] nvarchar(200) NULL,
        [IsArchived] bit NOT NULL,
        [ArchivedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teaching_classes] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teaching_classes_courses_CourseId] FOREIGN KEY ([CourseId]) REFERENCES [courses] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_teaching_classes_users_TeacherId] FOREIGN KEY ([TeacherId]) REFERENCES [users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE TABLE [teaching_class_members] (
        [Id] uniqueidentifier NOT NULL,
        [ClassId] uniqueidentifier NOT NULL,
        [StudentId] uniqueidentifier NOT NULL,
        [EnrolledAt] datetime2 NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'ACTIVE',
        [AttendanceRate] float NOT NULL,
        [CompletedAssignmentsCount] int NOT NULL,
        [Notes] nvarchar(500) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teaching_class_members] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teaching_class_members_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_teaching_class_members_users_StudentId] FOREIGN KEY ([StudentId]) REFERENCES [users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE TABLE [teaching_class_schedules] (
        [Id] uniqueidentifier NOT NULL,
        [ClassId] uniqueidentifier NOT NULL,
        [DayOfWeek] nvarchar(20) NOT NULL DEFAULT N'MONDAY',
        [StartTime] nvarchar(10) NOT NULL DEFAULT N'19:00',
        [EndTime] nvarchar(10) NOT NULL DEFAULT N'20:30',
        [Timezone] nvarchar(50) NOT NULL DEFAULT N'Asia/Ho_Chi_Minh',
        [LocationType] nvarchar(20) NOT NULL DEFAULT N'ONLINE',
        [MeetingUrl] nvarchar(500) NULL,
        [RoomLocation] nvarchar(200) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teaching_class_schedules] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teaching_class_schedules_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE UNIQUE INDEX [idx_teaching_class_members_class_student_unique] ON [teaching_class_members] ([ClassId], [StudentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_class_members_status] ON [teaching_class_members] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_class_members_student] ON [teaching_class_members] ([StudentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_class_schedules_class] ON [teaching_class_schedules] ([ClassId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_classes_archived] ON [teaching_classes] ([IsArchived]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE UNIQUE INDEX [idx_teaching_classes_code_unique] ON [teaching_classes] ([Code]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_classes_hsk_level] ON [teaching_classes] ([HskLevelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_classes_status] ON [teaching_classes] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_classes_teacher] ON [teaching_classes] ([TeacherId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    CREATE INDEX [IX_teaching_classes_CourseId] ON [teaching_classes] ([CourseId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119064142_AddTeacherClassManagementEntities'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261119064142_AddTeacherClassManagementEntities', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE TABLE [teaching_assignments] (
        [Id] uniqueidentifier NOT NULL,
        [TeacherId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Description] nvarchar(2000) NOT NULL DEFAULT N'',
        [HskLevelId] nvarchar(50) NOT NULL DEFAULT N'level-hsk-1',
        [LessonId] uniqueidentifier NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'DRAFT',
        [TimeLimitMinutes] int NOT NULL,
        [MaxAttempts] int NOT NULL,
        [RetakePolicy] nvarchar(30) NOT NULL DEFAULT N'HIGHEST_SCORE',
        [PassingPoints] float NOT NULL,
        [AllowLateSubmission] bit NOT NULL,
        [LatePenaltyPercent] int NOT NULL,
        [ShuffleQuestions] bit NOT NULL,
        [ShowCorrectAnswers] bit NOT NULL,
        [PublishedAt] datetime2 NULL,
        [ClosedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teaching_assignments] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teaching_assignments_lessons_LessonId] FOREIGN KEY ([LessonId]) REFERENCES [lessons] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_teaching_assignments_users_TeacherId] FOREIGN KEY ([TeacherId]) REFERENCES [users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE TABLE [teaching_class_attendances] (
        [Id] uniqueidentifier NOT NULL,
        [ClassId] uniqueidentifier NOT NULL,
        [ScheduleId] uniqueidentifier NULL,
        [StudentId] uniqueidentifier NOT NULL,
        [AttendanceDate] datetime2 NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'PRESENT',
        [Notes] nvarchar(500) NULL,
        [RecordedByTeacherId] uniqueidentifier NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teaching_class_attendances] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teaching_class_attendances_teaching_class_schedules_ScheduleId] FOREIGN KEY ([ScheduleId]) REFERENCES [teaching_class_schedules] ([Id]),
        CONSTRAINT [FK_teaching_class_attendances_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_teaching_class_attendances_users_RecordedByTeacherId] FOREIGN KEY ([RecordedByTeacherId]) REFERENCES [users] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_teaching_class_attendances_users_StudentId] FOREIGN KEY ([StudentId]) REFERENCES [users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE TABLE [assignment_questions] (
        [Id] uniqueidentifier NOT NULL,
        [AssignmentId] uniqueidentifier NOT NULL,
        [QuestionBankItemId] uniqueidentifier NULL,
        [Prompt] nvarchar(4000) NOT NULL,
        [QuestionType] nvarchar(30) NOT NULL DEFAULT N'SINGLE_CHOICE',
        [OptionsJson] nvarchar(4000) NULL,
        [CorrectAnswer] nvarchar(2000) NOT NULL,
        [Explanation] nvarchar(2000) NULL,
        [Points] float NOT NULL,
        [OrderIndex] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_assignment_questions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_assignment_questions_teaching_assignments_AssignmentId] FOREIGN KEY ([AssignmentId]) REFERENCES [teaching_assignments] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE TABLE [assignment_targets] (
        [Id] uniqueidentifier NOT NULL,
        [AssignmentId] uniqueidentifier NOT NULL,
        [ClassId] uniqueidentifier NOT NULL,
        [DueDate] datetime2 NULL,
        [AssignedAt] datetime2 NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_assignment_targets] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_assignment_targets_teaching_assignments_AssignmentId] FOREIGN KEY ([AssignmentId]) REFERENCES [teaching_assignments] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_assignment_targets_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE TABLE [student_assignment_submissions] (
        [Id] uniqueidentifier NOT NULL,
        [AssignmentId] uniqueidentifier NOT NULL,
        [StudentId] uniqueidentifier NOT NULL,
        [ClassId] uniqueidentifier NOT NULL,
        [AttemptNumber] int NOT NULL,
        [StartedAt] datetime2 NOT NULL,
        [SubmittedAt] datetime2 NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'IN_PROGRESS',
        [Score] float NOT NULL,
        [MaxScore] float NOT NULL,
        [IsPassed] bit NOT NULL,
        [TimeSpentSeconds] int NOT NULL,
        [StudentAnswersJson] nvarchar(max) NOT NULL,
        [FeedbackNote] nvarchar(2000) NULL,
        [GradedByTeacherId] uniqueidentifier NULL,
        [GradedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_student_assignment_submissions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_student_assignment_submissions_teaching_assignments_AssignmentId] FOREIGN KEY ([AssignmentId]) REFERENCES [teaching_assignments] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_student_assignment_submissions_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_student_assignment_submissions_users_GradedByTeacherId] FOREIGN KEY ([GradedByTeacherId]) REFERENCES [users] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_student_assignment_submissions_users_StudentId] FOREIGN KEY ([StudentId]) REFERENCES [users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_assignment_questions_assignment_order] ON [assignment_questions] ([AssignmentId], [OrderIndex]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE UNIQUE INDEX [idx_assignment_targets_assignment_class_unique] ON [assignment_targets] ([AssignmentId], [ClassId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_assignment_targets_class] ON [assignment_targets] ([ClassId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE UNIQUE INDEX [idx_student_submissions_assignment_student_attempt_unique] ON [student_assignment_submissions] ([AssignmentId], [StudentId], [AttemptNumber]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_student_submissions_class_status] ON [student_assignment_submissions] ([ClassId], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_student_submissions_status] ON [student_assignment_submissions] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_student_submissions_student] ON [student_assignment_submissions] ([StudentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [IX_student_assignment_submissions_GradedByTeacherId] ON [student_assignment_submissions] ([GradedByTeacherId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_assignments_hsk_level] ON [teaching_assignments] ([HskLevelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_assignments_lesson] ON [teaching_assignments] ([LessonId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_assignments_status] ON [teaching_assignments] ([Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_assignments_teacher] ON [teaching_assignments] ([TeacherId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_class_attendances_class_date] ON [teaching_class_attendances] ([ClassId], [AttendanceDate]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE UNIQUE INDEX [idx_teaching_class_attendances_class_student_date_unique] ON [teaching_class_attendances] ([ClassId], [StudentId], [AttendanceDate]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [idx_teaching_class_attendances_student] ON [teaching_class_attendances] ([StudentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [IX_teaching_class_attendances_RecordedByTeacherId] ON [teaching_class_attendances] ([RecordedByTeacherId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    CREATE INDEX [IX_teaching_class_attendances_ScheduleId] ON [teaching_class_attendances] ([ScheduleId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261119091411_AddTeacherAssignmentAndAttendanceEntities'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261119091411_AddTeacherAssignmentAndAttendanceEntities', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120075241_AddLessonExercisePresentation'
)
BEGIN
    ALTER TABLE [exercises] ADD [LessonPresentationJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261120075241_AddLessonExercisePresentation'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261120075241_AddLessonExercisePresentation', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications'
)
BEGIN
    CREATE TABLE [support_reports] (
        [Id] uniqueidentifier NOT NULL,
        [TicketCode] nvarchar(32) NOT NULL,
        [StudentId] uniqueidentifier NOT NULL,
        [StudentName] nvarchar(150) NOT NULL,
        [StudentEmail] nvarchar(200) NOT NULL,
        [Subject] nvarchar(250) NOT NULL,
        [Description] nvarchar(4000) NOT NULL,
        [Category] nvarchar(30) NOT NULL DEFAULT N'OTHER',
        [Priority] nvarchar(20) NOT NULL DEFAULT N'MEDIUM',
        [Status] nvarchar(30) NOT NULL DEFAULT N'NEW',
        [AssigneeId] uniqueidentifier NULL,
        [AssigneeName] nvarchar(150) NOT NULL DEFAULT N'Chưa phân công',
        [SlaDeadline] datetime2 NOT NULL,
        [ContentIssueId] nvarchar(64) NULL,
        [NotesJson] nvarchar(max) NOT NULL DEFAULT N'[]',
        [HistoryJson] nvarchar(max) NOT NULL DEFAULT N'[]',
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_support_reports] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_support_reports_users_StudentId] FOREIGN KEY ([StudentId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications'
)
BEGIN
    CREATE TABLE [teaching_packages] (
        [Id] uniqueidentifier NOT NULL,
        [TeacherId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Description] nvarchar(2000) NOT NULL,
        [HskLevelId] nvarchar(50) NOT NULL,
        [CourseId] uniqueidentifier NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'DRAFT',
        [Version] int NOT NULL DEFAULT 1,
        [AssignmentTemplatesJson] nvarchar(max) NOT NULL DEFAULT N'[]',
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teaching_packages] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teaching_packages_courses_CourseId] FOREIGN KEY ([CourseId]) REFERENCES [courses] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_teaching_packages_users_TeacherId] FOREIGN KEY ([TeacherId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications'
)
BEGIN
    CREATE TABLE [user_notifications] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Message] nvarchar(1000) NOT NULL,
        [Type] nvarchar(30) NOT NULL DEFAULT N'INFO',
        [LinkUrl] nvarchar(300) NULL,
        [IsRead] bit NOT NULL DEFAULT CAST(0 AS bit),
        [ReadAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_user_notifications] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_user_notifications_users_UserId] FOREIGN KEY ([UserId]) REFERENCES [users] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications'
)
BEGIN
    CREATE UNIQUE INDEX [idx_support_tickets_code] ON [support_reports] ([TicketCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications'
)
BEGIN
    CREATE INDEX [idx_support_tickets_status_priority] ON [support_reports] ([Status], [Priority]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications'
)
BEGIN
    CREATE INDEX [idx_support_tickets_student_status] ON [support_reports] ([StudentId], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications'
)
BEGIN
    CREATE INDEX [idx_teaching_packages_teacher_status] ON [teaching_packages] ([TeacherId], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications'
)
BEGIN
    CREATE INDEX [IX_teaching_packages_CourseId] ON [teaching_packages] ([CourseId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications'
)
BEGIN
    CREATE INDEX [idx_user_notifications_user_read] ON [user_notifications] ([UserId], [IsRead], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126190437_AddTeachingPackagesSupportReportsAndNotifications', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    ALTER TABLE [teaching_packages] ADD [FeeVnd] decimal(18,2) NOT NULL DEFAULT 0.0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    ALTER TABLE [teaching_packages] ADD [LinkedClassId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    ALTER TABLE [teaching_packages] ADD [ScheduleSummary] nvarchar(300) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    ALTER TABLE [teaching_packages] ADD [TotalSessions] int NOT NULL DEFAULT 12;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    CREATE TABLE [system_settings] (
        [Key] nvarchar(100) NOT NULL,
        [Value] nvarchar(max) NOT NULL,
        [Description] nvarchar(500) NULL,
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_system_settings] PRIMARY KEY ([Key])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    CREATE TABLE [teaching_package_enrollments] (
        [Id] uniqueidentifier NOT NULL,
        [PackageId] uniqueidentifier NOT NULL,
        [StudentId] uniqueidentifier NOT NULL,
        [TargetClassId] uniqueidentifier NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'PENDING',
        [StudentNote] nvarchar(500) NULL,
        [TeacherNote] nvarchar(500) NULL,
        [ReviewedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teaching_package_enrollments] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teaching_package_enrollments_teaching_classes_TargetClassId] FOREIGN KEY ([TargetClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_teaching_package_enrollments_teaching_packages_PackageId] FOREIGN KEY ([PackageId]) REFERENCES [teaching_packages] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_teaching_package_enrollments_users_StudentId] FOREIGN KEY ([StudentId]) REFERENCES [users] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    CREATE INDEX [IX_teaching_packages_LinkedClassId] ON [teaching_packages] ([LinkedClassId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    CREATE INDEX [idx_pkg_enrollments_pkg_student] ON [teaching_package_enrollments] ([PackageId], [StudentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    CREATE INDEX [idx_pkg_enrollments_status] ON [teaching_package_enrollments] ([Status], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    CREATE INDEX [IX_teaching_package_enrollments_StudentId] ON [teaching_package_enrollments] ([StudentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    CREATE INDEX [IX_teaching_package_enrollments_TargetClassId] ON [teaching_package_enrollments] ([TargetClassId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    ALTER TABLE [teaching_packages] ADD CONSTRAINT [FK_teaching_packages_teaching_classes_LinkedClassId] FOREIGN KEY ([LinkedClassId]) REFERENCES [teaching_classes] ([Id]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261126235008_AddSystemSettingsAndPackageEnrollments'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261126235008_AddSystemSettingsAndPackageEnrollments', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] ADD [CancelledReason] nvarchar(500) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] ADD [LessonPlanId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] ADD [Notes] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] ADD [RecurrenceGroupId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] ADD [RescheduledFromId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] ADD [SessionDate] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] ADD [Status] nvarchar(20) NOT NULL DEFAULT N'SCHEDULED';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] ADD [Topic] nvarchar(200) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_assignments] ADD [CreationMode] nvarchar(30) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_assignments] ADD [SnapshotFrozenAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_assignments] ADD [SourceAssignmentId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_assignments] ADD [TeacherLessonPlanId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_assignments] ADD [TeacherLessonSnapshotId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [student_assignment_submissions] ADD [IsResultPublished] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [student_assignment_submissions] ADD [PublishedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [student_assignment_submissions] ADD [QuestionGradesJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [student_assignment_submissions] ADD [RetakeRequested] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE TABLE [teacher_lesson_plans] (
        [Id] uniqueidentifier NOT NULL,
        [TeacherId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [HskLevelId] nvarchar(50) NOT NULL DEFAULT N'level-hsk-1',
        [Topic] nvarchar(200) NOT NULL,
        [DurationMinutes] int NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'DRAFT',
        [SectionsJson] nvarchar(max) NOT NULL DEFAULT N'{}',
        [SourceType] nvarchar(20) NOT NULL DEFAULT N'MANUAL',
        [AiPromptSummary] nvarchar(1000) NULL,
        [CurrentVersion] int NOT NULL,
        [IsDeleted] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teacher_lesson_plans] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teacher_lesson_plans_users_TeacherId] FOREIGN KEY ([TeacherId]) REFERENCES [users] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE TABLE [teacher_student_notes] (
        [Id] uniqueidentifier NOT NULL,
        [TeacherId] uniqueidentifier NOT NULL,
        [StudentId] uniqueidentifier NOT NULL,
        [ClassId] uniqueidentifier NULL,
        [Category] nvarchar(30) NOT NULL DEFAULT N'GENERAL',
        [Note] nvarchar(2000) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teacher_student_notes] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teacher_student_notes_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_teacher_student_notes_users_StudentId] FOREIGN KEY ([StudentId]) REFERENCES [users] ([Id]),
        CONSTRAINT [FK_teacher_student_notes_users_TeacherId] FOREIGN KEY ([TeacherId]) REFERENCES [users] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE TABLE [teacher_lesson_snapshots] (
        [Id] uniqueidentifier NOT NULL,
        [LessonPlanId] uniqueidentifier NOT NULL,
        [Version] int NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [HskLevelId] nvarchar(50) NOT NULL,
        [Topic] nvarchar(200) NOT NULL,
        [DurationMinutes] int NOT NULL,
        [SectionsJson] nvarchar(max) NOT NULL,
        [CreatedByTeacherId] uniqueidentifier NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teacher_lesson_snapshots] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teacher_lesson_snapshots_teacher_lesson_plans_LessonPlanId] FOREIGN KEY ([LessonPlanId]) REFERENCES [teacher_lesson_plans] ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE INDEX [idx_teaching_class_schedules_session_date] ON [teaching_class_schedules] ([SessionDate]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE INDEX [IX_teaching_class_schedules_LessonPlanId] ON [teaching_class_schedules] ([LessonPlanId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE INDEX [idx_teaching_assignments_teacher_lesson] ON [teaching_assignments] ([TeacherLessonPlanId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE INDEX [IX_teaching_assignments_TeacherLessonSnapshotId] ON [teaching_assignments] ([TeacherLessonSnapshotId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE INDEX [idx_teacher_lesson_plans_hsk] ON [teacher_lesson_plans] ([HskLevelId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE INDEX [idx_teacher_lesson_plans_teacher_status] ON [teacher_lesson_plans] ([TeacherId], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE INDEX [idx_teacher_lesson_snapshots_plan_version] ON [teacher_lesson_snapshots] ([LessonPlanId], [Version]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE INDEX [idx_teacher_student_notes_teacher_student] ON [teacher_student_notes] ([TeacherId], [StudentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE INDEX [IX_teacher_student_notes_ClassId] ON [teacher_student_notes] ([ClassId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    CREATE INDEX [IX_teacher_student_notes_StudentId] ON [teacher_student_notes] ([StudentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_assignments] ADD CONSTRAINT [FK_teaching_assignments_teacher_lesson_plans_TeacherLessonPlanId] FOREIGN KEY ([TeacherLessonPlanId]) REFERENCES [teacher_lesson_plans] ([Id]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_assignments] ADD CONSTRAINT [FK_teaching_assignments_teacher_lesson_snapshots_TeacherLessonSnapshotId] FOREIGN KEY ([TeacherLessonSnapshotId]) REFERENCES [teacher_lesson_snapshots] ([Id]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] ADD CONSTRAINT [FK_teaching_class_schedules_teacher_lesson_plans_LessonPlanId] FOREIGN KEY ([LessonPlanId]) REFERENCES [teacher_lesson_plans] ([Id]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127012501_AddTeacherWorkspaceUpgrades'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127012501_AddTeacherWorkspaceUpgrades', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127053533_AlignForeignKeyNoActionDeleteBehaviors'
)
BEGIN
    IF OBJECT_ID(N'[dbo].[FK_personalized_learning_paths_student_learning_goals_GoalId]', N'F') IS NOT NULL
    BEGIN
        ALTER TABLE [dbo].[personalized_learning_paths] DROP CONSTRAINT [FK_personalized_learning_paths_student_learning_goals_GoalId];
        ALTER TABLE [dbo].[personalized_learning_paths] WITH CHECK ADD CONSTRAINT [FK_personalized_learning_paths_student_learning_goals_GoalId]
            FOREIGN KEY([GoalId]) REFERENCES [dbo].[student_learning_goals] ([Id]) ON DELETE NO ACTION;
        ALTER TABLE [dbo].[personalized_learning_paths] CHECK CONSTRAINT [FK_personalized_learning_paths_student_learning_goals_GoalId];
    END
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127053533_AlignForeignKeyNoActionDeleteBehaviors'
)
BEGIN
    IF OBJECT_ID(N'[dbo].[FK_daily_learning_tasks_personalized_learning_paths_LearningPathId]', N'F') IS NOT NULL
    BEGIN
        ALTER TABLE [dbo].[daily_learning_tasks] DROP CONSTRAINT [FK_daily_learning_tasks_personalized_learning_paths_LearningPathId];
        ALTER TABLE [dbo].[daily_learning_tasks] WITH CHECK ADD CONSTRAINT [FK_daily_learning_tasks_personalized_learning_paths_LearningPathId]
            FOREIGN KEY([LearningPathId]) REFERENCES [dbo].[personalized_learning_paths] ([Id]) ON DELETE NO ACTION;
        ALTER TABLE [dbo].[daily_learning_tasks] CHECK CONSTRAINT [FK_daily_learning_tasks_personalized_learning_paths_LearningPathId];
    END
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127053533_AlignForeignKeyNoActionDeleteBehaviors'
)
BEGIN
    IF OBJECT_ID(N'[dbo].[FK_teaching_class_attendances_teaching_class_schedules_ScheduleId]', N'F') IS NOT NULL
    BEGIN
        ALTER TABLE [dbo].[teaching_class_attendances] DROP CONSTRAINT [FK_teaching_class_attendances_teaching_class_schedules_ScheduleId];
        ALTER TABLE [dbo].[teaching_class_attendances] WITH CHECK ADD CONSTRAINT [FK_teaching_class_attendances_teaching_class_schedules_ScheduleId]
            FOREIGN KEY([ScheduleId]) REFERENCES [dbo].[teaching_class_schedules] ([Id]) ON DELETE NO ACTION;
        ALTER TABLE [dbo].[teaching_class_attendances] CHECK CONSTRAINT [FK_teaching_class_attendances_teaching_class_schedules_ScheduleId];
    END
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127053533_AlignForeignKeyNoActionDeleteBehaviors'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127053533_AlignForeignKeyNoActionDeleteBehaviors', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [AttachmentsJson] nvarchar(max) NOT NULL DEFAULT N'[]';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [ClosedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [CustomerFeedback] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [CustomerRating] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [EscalatedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [EscalatedById] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [EscalatedByName] nvarchar(150) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [EscalatedToRole] nvarchar(40) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [EscalationReason] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [FirstRespondedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [FirstResponseDeadline] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [LastCustomerMessageAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [LastStaffReplyAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [ReopenCount] int NOT NULL DEFAULT 0;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [ReopenedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [RequesterRole] nvarchar(30) NOT NULL DEFAULT N'STUDENT';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    ALTER TABLE [support_reports] ADD [ResolvedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    CREATE TABLE [support_audit_logs] (
        [Id] uniqueidentifier NOT NULL,
        [ActorId] uniqueidentifier NOT NULL,
        [ActorName] nvarchar(150) NOT NULL,
        [ActionType] nvarchar(50) NOT NULL,
        [TargetUserId] uniqueidentifier NULL,
        [TargetEntityId] uniqueidentifier NULL,
        [Details] nvarchar(1000) NOT NULL DEFAULT N'',
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_support_audit_logs] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    CREATE TABLE [support_knowledge_articles] (
        [Id] uniqueidentifier NOT NULL,
        [Title] nvarchar(220) NOT NULL,
        [Slug] nvarchar(160) NOT NULL,
        [Category] nvarchar(40) NOT NULL DEFAULT N'TECHNICAL',
        [Summary] nvarchar(500) NOT NULL DEFAULT N'',
        [Content] nvarchar(max) NOT NULL,
        [TagsJson] nvarchar(max) NOT NULL DEFAULT N'[]',
        [IsPublished] bit NOT NULL,
        [AuthorId] uniqueidentifier NOT NULL,
        [AuthorName] nvarchar(150) NOT NULL DEFAULT N'Support Team',
        [ViewCount] int NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_support_knowledge_articles] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    CREATE TABLE [support_response_templates] (
        [Id] uniqueidentifier NOT NULL,
        [Title] nvarchar(160) NOT NULL,
        [Category] nvarchar(40) NOT NULL DEFAULT N'TECHNICAL',
        [Shortcut] nvarchar(40) NULL,
        [Content] nvarchar(4000) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedById] uniqueidentifier NOT NULL,
        [CreatedByName] nvarchar(150) NOT NULL DEFAULT N'Support Team',
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_support_response_templates] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    CREATE INDEX [idx_support_tickets_assignee_status] ON [support_reports] ([AssigneeId], [Status]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    CREATE INDEX [idx_support_audit_actor_created] ON [support_audit_logs] ([ActorId], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    CREATE INDEX [idx_support_kb_category_published] ON [support_knowledge_articles] ([Category], [IsPublished]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    CREATE UNIQUE INDEX [idx_support_kb_slug] ON [support_knowledge_articles] ([Slug]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    CREATE INDEX [idx_support_templates_category_active] ON [support_response_templates] ([Category], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127065829_AddSupportWorkspaceEntities'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127065829_AddSupportWorkspaceEntities', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261201000000_IntegrateSupportIntoAdmin'
)
BEGIN
    ALTER TABLE [support_reports] ADD [AdminResponse] nvarchar(4000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261201000000_IntegrateSupportIntoAdmin'
)
BEGIN
    ALTER TABLE [support_reports] ADD [AdminResponseSentAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261201000000_IntegrateSupportIntoAdmin'
)
BEGIN
    ALTER TABLE [support_reports] ADD [AdminResponderId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261201000000_IntegrateSupportIntoAdmin'
)
BEGIN
    ALTER TABLE [support_reports] ADD [AdminResponderName] nvarchar(150) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261201000000_IntegrateSupportIntoAdmin'
)
BEGIN
    ALTER TABLE [support_reports] ADD [ResponseDeliveryStatus] nvarchar(30) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261201000000_IntegrateSupportIntoAdmin'
)
BEGIN

    IF OBJECT_ID('dbo.support_role_membership_backup', 'U') IS NULL
        CREATE TABLE dbo.support_role_membership_backup (
            UserId uniqueidentifier NOT NULL,
            RoleId uniqueidentifier NOT NULL
        );
    IF OBJECT_ID('dbo.support_role_claims_backup', 'U') IS NULL
        CREATE TABLE dbo.support_role_claims_backup (
            ClaimType nvarchar(max) NULL,
            ClaimValue nvarchar(max) NULL,
            RoleId uniqueidentifier NOT NULL
        );

    INSERT INTO dbo.support_role_membership_backup (UserId, RoleId)
    SELECT ur.UserId, ur.RoleId
    FROM user_roles ur
    INNER JOIN roles r ON r.Id = ur.RoleId
    WHERE UPPER(r.Name) = 'SUPPORT'
      AND NOT EXISTS (
          SELECT 1 FROM dbo.support_role_membership_backup b
          WHERE b.UserId = ur.UserId AND b.RoleId = ur.RoleId
      );

    INSERT INTO dbo.support_role_claims_backup (ClaimType, ClaimValue, RoleId)
    SELECT rc.ClaimType, rc.ClaimValue, rc.RoleId
    FROM role_claims rc
    INNER JOIN roles r ON r.Id = rc.RoleId
    WHERE UPPER(r.Name) = 'SUPPORT';

    DELETE ur FROM user_roles ur INNER JOIN roles r ON r.Id = ur.RoleId WHERE UPPER(r.Name) = 'SUPPORT';
    DELETE rc FROM role_claims rc INNER JOIN roles r ON r.Id = rc.RoleId WHERE UPPER(r.Name) = 'SUPPORT';
    DELETE FROM roles WHERE UPPER(Name) = 'SUPPORT';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261201000000_IntegrateSupportIntoAdmin'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261201000000_IntegrateSupportIntoAdmin', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202090000_AddRefreshTokenIsPersistent'
)
BEGIN
    ALTER TABLE [refresh_tokens] ADD [IsPersistent] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202090000_AddRefreshTokenIsPersistent'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261202090000_AddRefreshTokenIsPersistent', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202120643_T01PreserveTeacherClassHistory'
)
BEGIN
    ALTER TABLE [assignment_targets] DROP CONSTRAINT [FK_assignment_targets_teaching_classes_ClassId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202120643_T01PreserveTeacherClassHistory'
)
BEGIN
    ALTER TABLE [teaching_class_attendances] DROP CONSTRAINT [FK_teaching_class_attendances_teaching_classes_ClassId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202120643_T01PreserveTeacherClassHistory'
)
BEGIN
    ALTER TABLE [teaching_class_members] DROP CONSTRAINT [FK_teaching_class_members_teaching_classes_ClassId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202120643_T01PreserveTeacherClassHistory'
)
BEGIN
    ALTER TABLE [assignment_targets] ADD CONSTRAINT [FK_assignment_targets_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202120643_T01PreserveTeacherClassHistory'
)
BEGIN
    ALTER TABLE [teaching_class_attendances] ADD CONSTRAINT [FK_teaching_class_attendances_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202120643_T01PreserveTeacherClassHistory'
)
BEGIN
    ALTER TABLE [teaching_class_members] ADD CONSTRAINT [FK_teaching_class_members_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202120643_T01PreserveTeacherClassHistory'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261202120643_T01PreserveTeacherClassHistory', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete'
)
BEGIN

    IF EXISTS (
        SELECT 1
        FROM teaching_class_schedules
        WHERE SessionDate IS NOT NULL
        GROUP BY ClassId, SessionDate, StartTime
        HAVING COUNT(*) > 1
    )
    BEGIN
        THROW 50001, 'T02 migration aborted: duplicate dated sessions detected in teaching_class_schedules. Run T02_LegacyDuplicatePreflight.sql and resolve manually.', 1;
    END

END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] DROP CONSTRAINT [FK_teaching_class_schedules_teaching_classes_ClassId];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete'
)
BEGIN
    ALTER TABLE [teaching_classes] ADD [IsScheduleConfirmed] bit NOT NULL DEFAULT CAST(0 AS bit);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete'
)
BEGIN
    ALTER TABLE [teaching_classes] ADD [RowVersion] rowversion NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete'
)
BEGIN
    ALTER TABLE [teaching_classes] ADD [ScheduleConfirmedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete'
)
BEGIN

    UPDATE tc
    SET tc.IsScheduleConfirmed = 1,
        tc.ScheduleConfirmedAt = COALESCE(tc.ArchivedAt, GETUTCDATE())
    FROM teaching_classes tc
    WHERE tc.IsScheduleConfirmed = 0
      AND (
          tc.IsArchived = 1
          OR EXISTS (
              SELECT 1 FROM teaching_class_schedules s
              WHERE s.ClassId = tc.Id AND s.SessionDate IS NOT NULL
          )
          OR EXISTS (
              SELECT 1 FROM teaching_class_attendances a
              WHERE a.ClassId = tc.Id
          )
      );

END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [idx_teaching_class_schedules_class_date_start_unique] ON [teaching_class_schedules] ([ClassId], [SessionDate], [StartTime]) WHERE [SessionDate] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete'
)
BEGIN
    ALTER TABLE [teaching_class_schedules] ADD CONSTRAINT [FK_teaching_class_schedules_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE NO ACTION;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete', N'10.0.14');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    DROP INDEX [idx_pkg_enrollments_pkg_student] ON [teaching_package_enrollments];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    DROP INDEX [idx_teaching_class_attendances_class_student_date_unique] ON [teaching_class_attendances];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    DROP INDEX [idx_assignment_targets_assignment_class_unique] ON [assignment_targets];
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [user_notifications] ADD [EventKey] nvarchar(200) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_packages] ADD [RejectionReason] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_packages] ADD [ReviewedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_packages] ADD [ReviewedByAdminId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_packages] ADD [SubmittedForApprovalAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_classes] ADD [CurriculumSnapshotJson] nvarchar(max) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_classes] ADD [CurriculumSourceType] nvarchar(20) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_classes] ADD [CurriculumVersion] int NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_classes] ADD [TeacherCurriculumId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_class_members] ADD [SuspendedAt] datetime2 NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_class_members] ADD [SuspendedByTeacherId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [teaching_class_members] ADD [SuspensionReason] nvarchar(1000) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [assignment_targets] ADD [StudentId] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    CREATE TABLE [teacher_curricula] (
        [Id] uniqueidentifier NOT NULL,
        [TeacherId] uniqueidentifier NOT NULL,
        [SourceSystemCourseId] uniqueidentifier NULL,
        [Title] nvarchar(200) NOT NULL,
        [Description] nvarchar(2000) NOT NULL DEFAULT N'',
        [HskLevelId] nvarchar(50) NOT NULL DEFAULT N'level-hsk-1',
        [Version] int NOT NULL,
        [Status] nvarchar(20) NOT NULL DEFAULT N'ACTIVE',
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teacher_curricula] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teacher_curricula_courses_SourceSystemCourseId] FOREIGN KEY ([SourceSystemCourseId]) REFERENCES [courses] ([Id]) ON DELETE SET NULL,
        CONSTRAINT [FK_teacher_curricula_users_TeacherId] FOREIGN KEY ([TeacherId]) REFERENCES [users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    CREATE TABLE [teacher_curriculum_lessons] (
        [Id] uniqueidentifier NOT NULL,
        [CurriculumId] uniqueidentifier NOT NULL,
        [SourceSystemLessonId] uniqueidentifier NULL,
        [UnitNumber] int NOT NULL,
        [UnitTitle] nvarchar(200) NOT NULL,
        [LessonNumber] int NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [PinyinTitle] nvarchar(200) NOT NULL,
        [VietnameseTitle] nvarchar(200) NOT NULL,
        [ContentSummary] nvarchar(4000) NOT NULL,
        [TeacherLessonPlanId] uniqueidentifier NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NULL,
        CONSTRAINT [PK_teacher_curriculum_lessons] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_teacher_curriculum_lessons_teacher_curricula_CurriculumId] FOREIGN KEY ([CurriculumId]) REFERENCES [teacher_curricula] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [idx_user_notifications_user_event_key_unique] ON [user_notifications] ([UserId], [EventKey]) WHERE [EventKey] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [idx_pkg_enrollments_active_unique] ON [teaching_package_enrollments] ([PackageId], [StudentId]) WHERE [Status] IN (''PENDING'', ''APPROVED'')');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [idx_teaching_class_attendances_class_student_date_legacy_unique] ON [teaching_class_attendances] ([ClassId], [StudentId], [AttendanceDate]) WHERE [ScheduleId] IS NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [idx_teaching_class_attendances_class_student_schedule_unique] ON [teaching_class_attendances] ([ClassId], [StudentId], [ScheduleId]) WHERE [ScheduleId] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [idx_assignment_targets_class_wide_unique] ON [assignment_targets] ([AssignmentId], [ClassId]) WHERE [StudentId] IS NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [idx_assignment_targets_individual_unique] ON [assignment_targets] ([AssignmentId], [ClassId], [StudentId]) WHERE [StudentId] IS NOT NULL');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    CREATE INDEX [idx_assignment_targets_student] ON [assignment_targets] ([StudentId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    CREATE INDEX [idx_teacher_curricula_teacher] ON [teacher_curricula] ([TeacherId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    CREATE INDEX [IX_teacher_curricula_SourceSystemCourseId] ON [teacher_curricula] ([SourceSystemCourseId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    CREATE INDEX [idx_teacher_curriculum_lessons_curriculum] ON [teacher_curriculum_lessons] ([CurriculumId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    ALTER TABLE [assignment_targets] ADD CONSTRAINT [FK_assignment_targets_users_StudentId] FOREIGN KEY ([StudentId]) REFERENCES [users] ([Id]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261203013952_T03ToT11TeacherBackendV2', N'10.0.14');
END;

COMMIT;
GO
