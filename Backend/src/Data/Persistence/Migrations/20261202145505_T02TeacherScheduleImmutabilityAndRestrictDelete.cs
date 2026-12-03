using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class T02TeacherScheduleImmutabilityAndRestrictDelete : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // T02-B Fail-fast: Abort before any DDL changes if legacy duplicate dated sessions exist.
            migrationBuilder.Sql(@"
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
");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_class_schedules_teaching_classes_ClassId",
                table: "teaching_class_schedules");

            migrationBuilder.AddColumn<bool>(
                name: "IsScheduleConfirmed",
                table: "teaching_classes",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<byte[]>(
                name: "RowVersion",
                table: "teaching_classes",
                type: "rowversion",
                rowVersion: true,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ScheduleConfirmedAt",
                table: "teaching_classes",
                type: "datetime2",
                nullable: true);

            // T02-002 Backfill: Lock classes that already have dated sessions, attendance records, or are archived.
            // ScheduleConfirmedAt uses COALESCE(ArchivedAt, GETUTCDATE()) as the migration lock timestamp for legacy data.
            migrationBuilder.Sql(@"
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
");

            migrationBuilder.CreateIndex(
                name: "idx_teaching_class_schedules_class_date_start_unique",
                table: "teaching_class_schedules",
                columns: new[] { "ClassId", "SessionDate", "StartTime" },
                unique: true,
                filter: "[SessionDate] IS NOT NULL");

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_class_schedules_teaching_classes_ClassId",
                table: "teaching_class_schedules",
                column: "ClassId",
                principalTable: "teaching_classes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_teaching_class_schedules_teaching_classes_ClassId",
                table: "teaching_class_schedules");

            migrationBuilder.DropIndex(
                name: "idx_teaching_class_schedules_class_date_start_unique",
                table: "teaching_class_schedules");

            migrationBuilder.DropColumn(
                name: "IsScheduleConfirmed",
                table: "teaching_classes");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "teaching_classes");

            migrationBuilder.DropColumn(
                name: "ScheduleConfirmedAt",
                table: "teaching_classes");

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_class_schedules_teaching_classes_ClassId",
                table: "teaching_class_schedules",
                column: "ClassId",
                principalTable: "teaching_classes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
