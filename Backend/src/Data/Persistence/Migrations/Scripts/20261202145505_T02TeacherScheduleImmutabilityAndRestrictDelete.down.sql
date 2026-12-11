BEGIN TRANSACTION;
ALTER TABLE [teaching_class_schedules] DROP CONSTRAINT [FK_teaching_class_schedules_teaching_classes_ClassId];

DROP INDEX [idx_teaching_class_schedules_class_date_start_unique] ON [teaching_class_schedules];

DECLARE @var nvarchar(max);
SELECT @var = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_classes]') AND [c].[name] = N'IsScheduleConfirmed');
IF @var IS NOT NULL EXEC(N'ALTER TABLE [teaching_classes] DROP CONSTRAINT ' + @var + ';');
ALTER TABLE [teaching_classes] DROP COLUMN [IsScheduleConfirmed];

DECLARE @var1 nvarchar(max);
SELECT @var1 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_classes]') AND [c].[name] = N'RowVersion');
IF @var1 IS NOT NULL EXEC(N'ALTER TABLE [teaching_classes] DROP CONSTRAINT ' + @var1 + ';');
ALTER TABLE [teaching_classes] DROP COLUMN [RowVersion];

DECLARE @var2 nvarchar(max);
SELECT @var2 = QUOTENAME([d].[name])
FROM [sys].[default_constraints] [d]
INNER JOIN [sys].[columns] [c] ON [d].[parent_column_id] = [c].[column_id] AND [d].[parent_object_id] = [c].[object_id]
WHERE ([d].[parent_object_id] = OBJECT_ID(N'[teaching_classes]') AND [c].[name] = N'ScheduleConfirmedAt');
IF @var2 IS NOT NULL EXEC(N'ALTER TABLE [teaching_classes] DROP CONSTRAINT ' + @var2 + ';');
ALTER TABLE [teaching_classes] DROP COLUMN [ScheduleConfirmedAt];

ALTER TABLE [teaching_class_schedules] ADD CONSTRAINT [FK_teaching_class_schedules_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE CASCADE;

DELETE FROM [__EFMigrationsHistory]
WHERE [MigrationId] = N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete';

COMMIT;
GO
