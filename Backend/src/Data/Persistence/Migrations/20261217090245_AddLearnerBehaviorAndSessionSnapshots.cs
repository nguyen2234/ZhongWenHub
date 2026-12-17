using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddLearnerBehaviorAndSessionSnapshots : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "HintOpenCount",
                table: "student_practice_attempts",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "SelectionChangeCount",
                table: "student_practice_attempts",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "WasSkipped",
                table: "student_practice_attempts",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "HintOpenCount",
                table: "ai_exercise_attempts",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "SelectionChangeCount",
                table: "ai_exercise_attempts",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "WasSkipped",
                table: "ai_exercise_attempts",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "competency_session_snapshots",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SessionId = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    KnowledgePointId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    TitleVi = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    SkillCategory = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    TotalAttempts = table.Column<int>(type: "int", nullable: false),
                    IncorrectAttempts = table.Column<int>(type: "int", nullable: false),
                    MasteryScore = table.Column<double>(type: "float", nullable: false),
                    ConfidenceScore = table.Column<double>(type: "float", nullable: false),
                    EvidenceStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    AssessedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_competency_session_snapshots", x => x.Id);
                    table.ForeignKey(
                        name: "FK_competency_session_snapshots_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "idx_competency_snapshots_user_concept_assessed",
                table: "competency_session_snapshots",
                columns: new[] { "UserId", "KnowledgePointId", "AssessedAt" });

            migrationBuilder.CreateIndex(
                name: "idx_competency_snapshots_user_session_concept_unique",
                table: "competency_session_snapshots",
                columns: new[] { "UserId", "SessionId", "KnowledgePointId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "competency_session_snapshots");

            migrationBuilder.DropColumn(
                name: "HintOpenCount",
                table: "student_practice_attempts");

            migrationBuilder.DropColumn(
                name: "SelectionChangeCount",
                table: "student_practice_attempts");

            migrationBuilder.DropColumn(
                name: "WasSkipped",
                table: "student_practice_attempts");

            migrationBuilder.DropColumn(
                name: "HintOpenCount",
                table: "ai_exercise_attempts");

            migrationBuilder.DropColumn(
                name: "SelectionChangeCount",
                table: "ai_exercise_attempts");

            migrationBuilder.DropColumn(
                name: "WasSkipped",
                table: "ai_exercise_attempts");
        }
    }
}
