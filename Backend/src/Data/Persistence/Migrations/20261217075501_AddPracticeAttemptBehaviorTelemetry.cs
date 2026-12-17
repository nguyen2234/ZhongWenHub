using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPracticeAttemptBehaviorTelemetry : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ResponseTimeMs",
                table: "student_practice_attempts",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SessionId",
                table: "student_practice_attempts",
                type: "nvarchar(80)",
                maxLength: 80,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ResponseTimeMs",
                table: "ai_exercise_attempts",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SessionId",
                table: "ai_exercise_attempts",
                type: "nvarchar(80)",
                maxLength: 80,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ResponseTimeMs",
                table: "student_practice_attempts");

            migrationBuilder.DropColumn(
                name: "SessionId",
                table: "student_practice_attempts");

            migrationBuilder.DropColumn(
                name: "ResponseTimeMs",
                table: "ai_exercise_attempts");

            migrationBuilder.DropColumn(
                name: "SessionId",
                table: "ai_exercise_attempts");
        }
    }
}
