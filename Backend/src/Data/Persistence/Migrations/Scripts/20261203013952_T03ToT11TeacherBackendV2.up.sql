BEGIN TRANSACTION;
DROP INDEX [idx_pkg_enrollments_pkg_student] ON [teaching_package_enrollments];

DROP INDEX [idx_teaching_class_attendances_class_student_date_unique] ON [teaching_class_attendances];

DROP INDEX [idx_assignment_targets_assignment_class_unique] ON [assignment_targets];

ALTER TABLE [user_notifications] ADD [EventKey] nvarchar(200) NULL;

ALTER TABLE [teaching_packages] ADD [RejectionReason] nvarchar(1000) NULL;

ALTER TABLE [teaching_packages] ADD [ReviewedAt] datetime2 NULL;

ALTER TABLE [teaching_packages] ADD [ReviewedByAdminId] uniqueidentifier NULL;

ALTER TABLE [teaching_packages] ADD [SubmittedForApprovalAt] datetime2 NULL;

ALTER TABLE [teaching_classes] ADD [CurriculumSnapshotJson] nvarchar(max) NULL;

ALTER TABLE [teaching_classes] ADD [CurriculumSourceType] nvarchar(20) NULL;

ALTER TABLE [teaching_classes] ADD [CurriculumVersion] int NULL;

ALTER TABLE [teaching_classes] ADD [TeacherCurriculumId] uniqueidentifier NULL;

ALTER TABLE [teaching_class_members] ADD [SuspendedAt] datetime2 NULL;

ALTER TABLE [teaching_class_members] ADD [SuspendedByTeacherId] uniqueidentifier NULL;

ALTER TABLE [teaching_class_members] ADD [SuspensionReason] nvarchar(1000) NULL;

ALTER TABLE [assignment_targets] ADD [StudentId] uniqueidentifier NULL;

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

CREATE UNIQUE INDEX [idx_user_notifications_user_event_key_unique] ON [user_notifications] ([UserId], [EventKey]) WHERE [EventKey] IS NOT NULL;

CREATE UNIQUE INDEX [idx_pkg_enrollments_active_unique] ON [teaching_package_enrollments] ([PackageId], [StudentId]) WHERE [Status] IN ('PENDING', 'APPROVED');

CREATE UNIQUE INDEX [idx_teaching_class_attendances_class_student_date_legacy_unique] ON [teaching_class_attendances] ([ClassId], [StudentId], [AttendanceDate]) WHERE [ScheduleId] IS NULL;

CREATE UNIQUE INDEX [idx_teaching_class_attendances_class_student_schedule_unique] ON [teaching_class_attendances] ([ClassId], [StudentId], [ScheduleId]) WHERE [ScheduleId] IS NOT NULL;

CREATE UNIQUE INDEX [idx_assignment_targets_class_wide_unique] ON [assignment_targets] ([AssignmentId], [ClassId]) WHERE [StudentId] IS NULL;

CREATE UNIQUE INDEX [idx_assignment_targets_individual_unique] ON [assignment_targets] ([AssignmentId], [ClassId], [StudentId]) WHERE [StudentId] IS NOT NULL;

CREATE INDEX [idx_assignment_targets_student] ON [assignment_targets] ([StudentId]);

CREATE INDEX [idx_teacher_curricula_teacher] ON [teacher_curricula] ([TeacherId]);

CREATE INDEX [IX_teacher_curricula_SourceSystemCourseId] ON [teacher_curricula] ([SourceSystemCourseId]);

CREATE INDEX [idx_teacher_curriculum_lessons_curriculum] ON [teacher_curriculum_lessons] ([CurriculumId]);

ALTER TABLE [assignment_targets] ADD CONSTRAINT [FK_assignment_targets_users_StudentId] FOREIGN KEY ([StudentId]) REFERENCES [users] ([Id]);

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261203013952_T03ToT11TeacherBackendV2', N'10.0.14');

COMMIT;
GO
