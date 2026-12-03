using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddStudentExamAttemptLifecycle : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_student_exam_attempts_UserId",
                table: "student_exam_attempts");

            migrationBuilder.AddColumn<int>(
                name: "CorrectCount",
                table: "student_exam_attempts",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "CurrentQuestionIndex",
                table: "student_exam_attempts",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "ExamContentVersion",
                table: "student_exam_attempts",
                type: "nvarchar(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ExpiresAt",
                table: "student_exam_attempts",
                type: "datetime2",
                nullable: false,
                defaultValue: new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified));

            migrationBuilder.AddColumn<string>(
                name: "FlaggedQuestionIdsJson",
                table: "student_exam_attempts",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "IncorrectCount",
                table: "student_exam_attempts",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "ResultSnapshotJson",
                table: "student_exam_attempts",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<byte[]>(
                name: "RowVersion",
                table: "student_exam_attempts",
                type: "rowversion",
                rowVersion: true,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Status",
                table: "student_exam_attempts",
                type: "nvarchar(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "IN_PROGRESS");

            migrationBuilder.AddColumn<int>(
                name: "UnansweredCount",
                table: "student_exam_attempts",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Version",
                table: "student_exam_attempts",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.Sql("UPDATE [student_exam_attempts] SET [Status] = 'SUBMITTED' WHERE [SubmittedAt] IS NOT NULL;");

            migrationBuilder.CreateIndex(
                name: "ux_student_exam_attempts_user_exam_in_progress",
                table: "student_exam_attempts",
                columns: new[] { "UserId", "ExamId" },
                unique: true,
                filter: "[Status] = 'IN_PROGRESS'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ux_student_exam_attempts_user_exam_in_progress",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "CorrectCount",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "CurrentQuestionIndex",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "ExamContentVersion",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "ExpiresAt",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "FlaggedQuestionIdsJson",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "IncorrectCount",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "ResultSnapshotJson",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "Status",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "UnansweredCount",
                table: "student_exam_attempts");

            migrationBuilder.DropColumn(
                name: "Version",
                table: "student_exam_attempts");

            migrationBuilder.CreateIndex(
                name: "IX_student_exam_attempts_UserId",
                table: "student_exam_attempts",
                column: "UserId");
        }
    }
}
