BEGIN TRANSACTION;
ALTER TABLE [assignment_targets] DROP CONSTRAINT [FK_assignment_targets_teaching_classes_ClassId];

ALTER TABLE [teaching_class_attendances] DROP CONSTRAINT [FK_teaching_class_attendances_teaching_classes_ClassId];

ALTER TABLE [teaching_class_members] DROP CONSTRAINT [FK_teaching_class_members_teaching_classes_ClassId];

ALTER TABLE [assignment_targets] ADD CONSTRAINT [FK_assignment_targets_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE NO ACTION;

ALTER TABLE [teaching_class_attendances] ADD CONSTRAINT [FK_teaching_class_attendances_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE NO ACTION;

ALTER TABLE [teaching_class_members] ADD CONSTRAINT [FK_teaching_class_members_teaching_classes_ClassId] FOREIGN KEY ([ClassId]) REFERENCES [teaching_classes] ([Id]) ON DELETE NO ACTION;

INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
VALUES (N'20261202120643_T01PreserveTeacherClassHistory', N'10.0.14');

COMMIT;
GO
