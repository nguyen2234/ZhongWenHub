using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class T03ToT11TeacherBackendV2 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "idx_pkg_enrollments_pkg_student",
                table: "teaching_package_enrollments");

            migrationBuilder.DropIndex(
                name: "idx_teaching_class_attendances_class_student_date_unique",
                table: "teaching_class_attendances");

            migrationBuilder.DropIndex(
                name: "idx_assignment_targets_assignment_class_unique",
                table: "assignment_targets");

            migrationBuilder.AddColumn<string>(
                name: "EventKey",
                table: "user_notifications",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RejectionReason",
                table: "teaching_packages",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ReviewedAt",
                table: "teaching_packages",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ReviewedByAdminId",
                table: "teaching_packages",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SubmittedForApprovalAt",
                table: "teaching_packages",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CurriculumSnapshotJson",
                table: "teaching_classes",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CurriculumSourceType",
                table: "teaching_classes",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CurriculumVersion",
                table: "teaching_classes",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "TeacherCurriculumId",
                table: "teaching_classes",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SuspendedAt",
                table: "teaching_class_members",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "SuspendedByTeacherId",
                table: "teaching_class_members",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SuspensionReason",
                table: "teaching_class_members",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "StudentId",
                table: "assignment_targets",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "teacher_curricula",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TeacherId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SourceSystemCourseId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: false, defaultValue: ""),
                    HskLevelId = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false, defaultValue: "level-hsk-1"),
                    Version = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false, defaultValue: "ACTIVE"),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_teacher_curricula", x => x.Id);
                    table.ForeignKey(
                        name: "FK_teacher_curricula_courses_SourceSystemCourseId",
                        column: x => x.SourceSystemCourseId,
                        principalTable: "courses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_teacher_curricula_users_TeacherId",
                        column: x => x.TeacherId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "teacher_curriculum_lessons",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CurriculumId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SourceSystemLessonId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UnitNumber = table.Column<int>(type: "int", nullable: false),
                    UnitTitle = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    LessonNumber = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    PinyinTitle = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    VietnameseTitle = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    ContentSummary = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    TeacherLessonPlanId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_teacher_curriculum_lessons", x => x.Id);
                    table.ForeignKey(
                        name: "FK_teacher_curriculum_lessons_teacher_curricula_CurriculumId",
                        column: x => x.CurriculumId,
                        principalTable: "teacher_curricula",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "idx_user_notifications_user_event_key_unique",
                table: "user_notifications",
                columns: new[] { "UserId", "EventKey" },
                unique: true,
                filter: "[EventKey] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "idx_pkg_enrollments_active_unique",
                table: "teaching_package_enrollments",
                columns: new[] { "PackageId", "StudentId" },
                unique: true,
                filter: "[Status] IN ('PENDING', 'APPROVED')");

            migrationBuilder.CreateIndex(
                name: "idx_teaching_class_attendances_class_student_date_legacy_unique",
                table: "teaching_class_attendances",
                columns: new[] { "ClassId", "StudentId", "AttendanceDate" },
                unique: true,
                filter: "[ScheduleId] IS NULL");

            migrationBuilder.CreateIndex(
                name: "idx_teaching_class_attendances_class_student_schedule_unique",
                table: "teaching_class_attendances",
                columns: new[] { "ClassId", "StudentId", "ScheduleId" },
                unique: true,
                filter: "[ScheduleId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "idx_assignment_targets_class_wide_unique",
                table: "assignment_targets",
                columns: new[] { "AssignmentId", "ClassId" },
                unique: true,
                filter: "[StudentId] IS NULL");

            migrationBuilder.CreateIndex(
                name: "idx_assignment_targets_individual_unique",
                table: "assignment_targets",
                columns: new[] { "AssignmentId", "ClassId", "StudentId" },
                unique: true,
                filter: "[StudentId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "idx_assignment_targets_student",
                table: "assignment_targets",
                column: "StudentId");

            migrationBuilder.CreateIndex(
                name: "idx_teacher_curricula_teacher",
                table: "teacher_curricula",
                column: "TeacherId");

            migrationBuilder.CreateIndex(
                name: "IX_teacher_curricula_SourceSystemCourseId",
                table: "teacher_curricula",
                column: "SourceSystemCourseId");

            migrationBuilder.CreateIndex(
                name: "idx_teacher_curriculum_lessons_curriculum",
                table: "teacher_curriculum_lessons",
                column: "CurriculumId");

            migrationBuilder.AddForeignKey(
                name: "FK_assignment_targets_users_StudentId",
                table: "assignment_targets",
                column: "StudentId",
                principalTable: "users",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_assignment_targets_users_StudentId",
                table: "assignment_targets");

            migrationBuilder.DropTable(
                name: "teacher_curriculum_lessons");

            migrationBuilder.DropTable(
                name: "teacher_curricula");

            migrationBuilder.DropIndex(
                name: "idx_user_notifications_user_event_key_unique",
                table: "user_notifications");

            migrationBuilder.DropIndex(
                name: "idx_pkg_enrollments_active_unique",
                table: "teaching_package_enrollments");

            migrationBuilder.DropIndex(
                name: "idx_teaching_class_attendances_class_student_date_legacy_unique",
                table: "teaching_class_attendances");

            migrationBuilder.DropIndex(
                name: "idx_teaching_class_attendances_class_student_schedule_unique",
                table: "teaching_class_attendances");

            migrationBuilder.DropIndex(
                name: "idx_assignment_targets_class_wide_unique",
                table: "assignment_targets");

            migrationBuilder.DropIndex(
                name: "idx_assignment_targets_individual_unique",
                table: "assignment_targets");

            migrationBuilder.DropIndex(
                name: "idx_assignment_targets_student",
                table: "assignment_targets");

            migrationBuilder.DropColumn(
                name: "EventKey",
                table: "user_notifications");

            migrationBuilder.DropColumn(
                name: "RejectionReason",
                table: "teaching_packages");

            migrationBuilder.DropColumn(
                name: "ReviewedAt",
                table: "teaching_packages");

            migrationBuilder.DropColumn(
                name: "ReviewedByAdminId",
                table: "teaching_packages");

            migrationBuilder.DropColumn(
                name: "SubmittedForApprovalAt",
                table: "teaching_packages");

            migrationBuilder.DropColumn(
                name: "CurriculumSnapshotJson",
                table: "teaching_classes");

            migrationBuilder.DropColumn(
                name: "CurriculumSourceType",
                table: "teaching_classes");

            migrationBuilder.DropColumn(
                name: "CurriculumVersion",
                table: "teaching_classes");

            migrationBuilder.DropColumn(
                name: "TeacherCurriculumId",
                table: "teaching_classes");

            migrationBuilder.DropColumn(
                name: "SuspendedAt",
                table: "teaching_class_members");

            migrationBuilder.DropColumn(
                name: "SuspendedByTeacherId",
                table: "teaching_class_members");

            migrationBuilder.DropColumn(
                name: "SuspensionReason",
                table: "teaching_class_members");

            migrationBuilder.DropColumn(
                name: "StudentId",
                table: "assignment_targets");

            migrationBuilder.CreateIndex(
                name: "idx_pkg_enrollments_pkg_student",
                table: "teaching_package_enrollments",
                columns: new[] { "PackageId", "StudentId" });

            migrationBuilder.CreateIndex(
                name: "idx_teaching_class_attendances_class_student_date_unique",
                table: "teaching_class_attendances",
                columns: new[] { "ClassId", "StudentId", "AttendanceDate" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "idx_assignment_targets_assignment_class_unique",
                table: "assignment_targets",
                columns: new[] { "AssignmentId", "ClassId" },
                unique: true);
        }
    }
}
