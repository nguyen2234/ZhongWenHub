BEGIN TRANSACTION;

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


ALTER TABLE [teaching_class_schedules] DROP CONSTRAINT [FK_teaching_class_schedules_teaching_classes_ClassId];

ALTER TABLE [teaching_classes] ADD [IsScheduleConfirmed] bit NOT NULL DEFAULT CAST(0 AS bit);

ALTER TABLE [teaching_classes] ADD [RowVersion] rowversion NULL;

ALTER TABLE [teaching_classes] ADD [ScheduleConfirmedAt] datetime2 NULL;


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


CREATE UNIQUE INDEX [idx_teaching_class_schedules_class_date_start_unique] ON [teaching_class_schedules] ([ClassId], [SessionDate], [StartTime]) WHERE [SessionDate] IS NOT NULL;

ALTER TABLE [teaching_class_schedules] ADD CONSTRAINT [FK_teaching_class_schedules_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE NO ACTION;

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261202145505_T02TeacherScheduleImmutabilityAndRestrictDelete', N'10.0.14');

COMMIT;
GO
