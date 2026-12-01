using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTeacherWorkspaceUpgrades : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CancelledReason",
                table: "teaching_class_schedules",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "LessonPlanId",
                table: "teaching_class_schedules",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Notes",
                table: "teaching_class_schedules",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "RecurrenceGroupId",
                table: "teaching_class_schedules",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "RescheduledFromId",
                table: "teaching_class_schedules",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SessionDate",
                table: "teaching_class_schedules",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Status",
                table: "teaching_class_schedules",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "SCHEDULED");

            migrationBuilder.AddColumn<string>(
                name: "Topic",
                table: "teaching_class_schedules",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CreationMode",
                table: "teaching_assignments",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTime>(
                name: "SnapshotFrozenAt",
                table: "teaching_assignments",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "SourceAssignmentId",
                table: "teaching_assignments",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "TeacherLessonPlanId",
                table: "teaching_assignments",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "TeacherLessonSnapshotId",
                table: "teaching_assignments",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsResultPublished",
                table: "student_assignment_submissions",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTime>(
                name: "PublishedAt",
                table: "student_assignment_submissions",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "QuestionGradesJson",
                table: "student_assignment_submissions",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "RetakeRequested",
                table: "student_assignment_submissions",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "teacher_lesson_plans",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TeacherId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    HskLevelId = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, defaultValue: "level-hsk-1"),
                    Topic = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    DurationMinutes = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false, defaultValue: "DRAFT"),
                    SectionsJson = table.Column<string>(type: "nvarchar(max)", nullable: false, defaultValue: "{}"),
                    SourceType = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false, defaultValue: "MANUAL"),
                    AiPromptSummary = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    CurrentVersion = table.Column<int>(type: "int", nullable: false),
                    IsDeleted = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_teacher_lesson_plans", x => x.Id);
                    table.ForeignKey(
                        name: "FK_teacher_lesson_plans_users_TeacherId",
                        column: x => x.TeacherId,
                        principalTable: "users",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "teacher_student_notes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TeacherId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StudentId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ClassId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Category = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false, defaultValue: "GENERAL"),
                    Note = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_teacher_student_notes", x => x.Id);
                    table.ForeignKey(
                        name: "FK_teacher_student_notes_teaching_classes_ClassId",
                        column: x => x.ClassId,
                        principalTable: "teaching_classes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_teacher_student_notes_users_StudentId",
                        column: x => x.StudentId,
                        principalTable: "users",
                        principalColumn: "Id");
                    table.ForeignKey(
                        name: "FK_teacher_student_notes_users_TeacherId",
                        column: x => x.TeacherId,
                        principalTable: "users",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateTable(
                name: "teacher_lesson_snapshots",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    LessonPlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Version = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    HskLevelId = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Topic = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    DurationMinutes = table.Column<int>(type: "int", nullable: false),
                    SectionsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CreatedByTeacherId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_teacher_lesson_snapshots", x => x.Id);
                    table.ForeignKey(
                        name: "FK_teacher_lesson_snapshots_teacher_lesson_plans_LessonPlanId",
                        column: x => x.LessonPlanId,
                        principalTable: "teacher_lesson_plans",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateIndex(
                name: "idx_teaching_class_schedules_session_date",
                table: "teaching_class_schedules",
                column: "SessionDate");

            migrationBuilder.CreateIndex(
                name: "IX_teaching_class_schedules_LessonPlanId",
                table: "teaching_class_schedules",
                column: "LessonPlanId");

            migrationBuilder.CreateIndex(
                name: "idx_teaching_assignments_teacher_lesson",
                table: "teaching_assignments",
                column: "TeacherLessonPlanId");

            migrationBuilder.CreateIndex(
                name: "IX_teaching_assignments_TeacherLessonSnapshotId",
                table: "teaching_assignments",
                column: "TeacherLessonSnapshotId");

            migrationBuilder.CreateIndex(
                name: "idx_teacher_lesson_plans_hsk",
                table: "teacher_lesson_plans",
                column: "HskLevelId");

            migrationBuilder.CreateIndex(
                name: "idx_teacher_lesson_plans_teacher_status",
                table: "teacher_lesson_plans",
                columns: new[] { "TeacherId", "Status" });

            migrationBuilder.CreateIndex(
                name: "idx_teacher_lesson_snapshots_plan_version",
                table: "teacher_lesson_snapshots",
                columns: new[] { "LessonPlanId", "Version" });

            migrationBuilder.CreateIndex(
                name: "idx_teacher_student_notes_teacher_student",
                table: "teacher_student_notes",
                columns: new[] { "TeacherId", "StudentId" });

            migrationBuilder.CreateIndex(
                name: "IX_teacher_student_notes_ClassId",
                table: "teacher_student_notes",
                column: "ClassId");

            migrationBuilder.CreateIndex(
                name: "IX_teacher_student_notes_StudentId",
                table: "teacher_student_notes",
                column: "StudentId");

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_assignments_teacher_lesson_plans_TeacherLessonPlanId",
                table: "teaching_assignments",
                column: "TeacherLessonPlanId",
                principalTable: "teacher_lesson_plans",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_assignments_teacher_lesson_snapshots_TeacherLessonSnapshotId",
                table: "teaching_assignments",
                column: "TeacherLessonSnapshotId",
                principalTable: "teacher_lesson_snapshots",
                principalColumn: "Id");

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_class_schedules_teacher_lesson_plans_LessonPlanId",
                table: "teaching_class_schedules",
                column: "LessonPlanId",
                principalTable: "teacher_lesson_plans",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_teaching_assignments_teacher_lesson_plans_TeacherLessonPlanId",
                table: "teaching_assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_assignments_teacher_lesson_snapshots_TeacherLessonSnapshotId",
                table: "teaching_assignments");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_class_schedules_teacher_lesson_plans_LessonPlanId",
                table: "teaching_class_schedules");

            migrationBuilder.DropTable(
                name: "teacher_lesson_snapshots");

            migrationBuilder.DropTable(
                name: "teacher_student_notes");

            migrationBuilder.DropTable(
                name: "teacher_lesson_plans");

            migrationBuilder.DropIndex(
                name: "idx_teaching_class_schedules_session_date",
                table: "teaching_class_schedules");

            migrationBuilder.DropIndex(
                name: "IX_teaching_class_schedules_LessonPlanId",
                table: "teaching_class_schedules");

            migrationBuilder.DropIndex(
                name: "idx_teaching_assignments_teacher_lesson",
                table: "teaching_assignments");

            migrationBuilder.DropIndex(
                name: "IX_teaching_assignments_TeacherLessonSnapshotId",
                table: "teaching_assignments");

            migrationBuilder.DropColumn(
                name: "CancelledReason",
                table: "teaching_class_schedules");

            migrationBuilder.DropColumn(
                name: "LessonPlanId",
                table: "teaching_class_schedules");

            migrationBuilder.DropColumn(
                name: "Notes",
                table: "teaching_class_schedules");

            migrationBuilder.DropColumn(
                name: "RecurrenceGroupId",
                table: "teaching_class_schedules");

            migrationBuilder.DropColumn(
                name: "RescheduledFromId",
                table: "teaching_class_schedules");

            migrationBuilder.DropColumn(
                name: "SessionDate",
                table: "teaching_class_schedules");

            migrationBuilder.DropColumn(
                name: "Status",
                table: "teaching_class_schedules");

            migrationBuilder.DropColumn(
                name: "Topic",
                table: "teaching_class_schedules");

            migrationBuilder.DropColumn(
                name: "CreationMode",
                table: "teaching_assignments");

            migrationBuilder.DropColumn(
                name: "SnapshotFrozenAt",
                table: "teaching_assignments");

            migrationBuilder.DropColumn(
                name: "SourceAssignmentId",
                table: "teaching_assignments");

            migrationBuilder.DropColumn(
                name: "TeacherLessonPlanId",
                table: "teaching_assignments");

            migrationBuilder.DropColumn(
                name: "TeacherLessonSnapshotId",
                table: "teaching_assignments");

            migrationBuilder.DropColumn(
                name: "IsResultPublished",
                table: "student_assignment_submissions");

            migrationBuilder.DropColumn(
                name: "PublishedAt",
                table: "student_assignment_submissions");

            migrationBuilder.DropColumn(
                name: "QuestionGradesJson",
                table: "student_assignment_submissions");

            migrationBuilder.DropColumn(
                name: "RetakeRequested",
                table: "student_assignment_submissions");
        }
    }
}
