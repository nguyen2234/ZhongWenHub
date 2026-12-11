BEGIN TRANSACTION;
ALTER TABLE [assignment_targets] DROP CONSTRAINT [FK_assignment_targets_users_StudentId];

DROP TABLE [teacher_curriculum_lessons];

DROP TABLE [teacher_curricula];

DROP INDEX [idx_user_notifications_user_event_key_unique] ON [user_notifications];

DROP INDEX [idx_pkg_enrollments_active_unique] ON [teaching_package_enrollments];

DROP INDEX [idx_teaching_class_attendances_class_student_date_legacy_unique] ON [teaching_class_attendances];

DROP INDEX [idx_teaching_class_attendances_class_student_schedule_unique] ON [teaching_class_attendances];

DROP INDEX [idx_assignment_targets_class_wide_unique] ON [assignment_targets];

DROP INDEX [idx_assignment_targets_individual_unique] ON [assignment_targets];

DROP INDEX [idx_assignment_targets_student] ON [assignment_targets];

DECLARE @var nvarchar(max);
SELECT @var = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[user_notifications]') AND [c].[name] = N'EventKey');
IF @var IS NOT NULL EXEC(N'ALTER TABLE [user_notifications] DROP CONSTRAINT ' + @var + ';');
ALTER TABLE [user_notifications] DROP COLUMN [EventKey];

DECLARE @var1 nvarchar(max);
SELECT @var1 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_packages]') AND [c].[name] = N'RejectionReason');
IF @var1 IS NOT NULL EXEC(N'ALTER TABLE [teaching_packages] DROP CONSTRAINT ' + @var1 + ';');
ALTER TABLE [teaching_packages] DROP COLUMN [RejectionReason];

DECLARE @var2 nvarchar(max);
SELECT @var2 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_packages]') AND [c].[name] = N'ReviewedAt');
IF @var2 IS NOT NULL EXEC(N'ALTER TABLE [teaching_packages] DROP CONSTRAINT ' + @var2 + ';');
ALTER TABLE [teaching_packages] DROP COLUMN [ReviewedAt];

DECLARE @var3 nvarchar(max);
SELECT @var3 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_packages]') AND [c].[name] = N'ReviewedByAdminId');
IF @var3 IS NOT NULL EXEC(N'ALTER TABLE [teaching_packages] DROP CONSTRAINT ' + @var3 + ';');
ALTER TABLE [teaching_packages] DROP COLUMN [ReviewedByAdminId];

DECLARE @var4 nvarchar(max);
SELECT @var4 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_packages]') AND [c].[name] = N'SubmittedForApprovalAt');
IF @var4 IS NOT NULL EXEC(N'ALTER TABLE [teaching_packages] DROP CONSTRAINT ' + @var4 + ';');
ALTER TABLE [teaching_packages] DROP COLUMN [SubmittedForApprovalAt];

DECLARE @var5 nvarchar(max);
SELECT @var5 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_classes]') AND [c].[name] = N'CurriculumSnapshotJson');
IF @var5 IS NOT NULL EXEC(N'ALTER TABLE [teaching_classes] DROP CONSTRAINT ' + @var5 + ';');
ALTER TABLE [teaching_classes] DROP COLUMN [CurriculumSnapshotJson];

DECLARE @var6 nvarchar(max);
SELECT @var6 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_classes]') AND [c].[name] = N'CurriculumSourceType');
IF @var6 IS NOT NULL EXEC(N'ALTER TABLE [teaching_classes] DROP CONSTRAINT ' + @var6 + ';');
ALTER TABLE [teaching_classes] DROP COLUMN [CurriculumSourceType];

DECLARE @var7 nvarchar(max);
SELECT @var7 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_classes]') AND [c].[name] = N'CurriculumVersion');
IF @var7 IS NOT NULL EXEC(N'ALTER TABLE [teaching_classes] DROP CONSTRAINT ' + @var7 + ';');
ALTER TABLE [teaching_classes] DROP COLUMN [CurriculumVersion];

DECLARE @var8 nvarchar(max);
SELECT @var8 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_classes]') AND [c].[name] = N'TeacherCurriculumId');
IF @var8 IS NOT NULL EXEC(N'ALTER TABLE [teaching_classes] DROP CONSTRAINT ' + @var8 + ';');
ALTER TABLE [teaching_classes] DROP COLUMN [TeacherCurriculumId];

DECLARE @var9 nvarchar(max);
SELECT @var9 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_class_members]') AND [c].[name] = N'SuspendedAt');
IF @var9 IS NOT NULL EXEC(N'ALTER TABLE [teaching_class_members] DROP CONSTRAINT ' + @var9 + ';');
ALTER TABLE [teaching_class_members] DROP COLUMN [SuspendedAt];

DECLARE @var10 nvarchar(max);
SELECT @var10 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_class_members]') AND [c].[name] = N'SuspendedByTeacherId');
IF @var10 IS NOT NULL EXEC(N'ALTER TABLE [teaching_class_members] DROP CONSTRAINT ' + @var10 + ';');
ALTER TABLE [teaching_class_members] DROP COLUMN [SuspendedByTeacherId];

DECLARE @var11 nvarchar(max);
SELECT @var11 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_class_members]') AND [c].[name] = N'SuspensionReason');
IF @var11 IS NOT NULL EXEC(N'ALTER TABLE [teaching_class_members] DROP CONSTRAINT ' + @var11 + ';');
ALTER TABLE [teaching_class_members] DROP COLUMN [SuspensionReason];

DECLARE @var12 nvarchar(max);
SELECT @var12 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[assignment_targets]') AND [c].[name] = N'StudentId');
IF @var12 IS NOT NULL EXEC(N'ALTER TABLE [assignment_targets] DROP CONSTRAINT ' + @var12 + ';');
ALTER TABLE [assignment_targets] DROP COLUMN [StudentId];

CREATE INDEX [idx_pkg_enrollments_pkg_student] ON [teaching_package_enrollments] ([PackageId], [StudentId]);

CREATE UNIQUE INDEX [idx_teaching_class_attendances_class_student_date_unique] ON [teaching_class_attendances] ([ClassId], [StudentId], [AttendanceDate]);

CREATE UNIQUE INDEX [idx_assignment_targets_assignment_class_unique] ON [assignment_targets] ([AssignmentId], [ClassId]);

DELETE FROM [__EFMigrationsHistory]
WHERE [MigrationId] = N'20261203013952_T03ToT11TeacherBackendV2';

COMMIT;
GO
