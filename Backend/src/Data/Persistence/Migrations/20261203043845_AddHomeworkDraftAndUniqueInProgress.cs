using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddHomeworkDraftAndUniqueInProgress : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "DraftVersion",
                table: "student_assignment_submissions",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<byte[]>(
                name: "RowVersion",
                table: "student_assignment_submissions",
                type: "rowversion",
                rowVersion: true,
                nullable: true);

            migrationBuilder.Sql(@"
                ;WITH RankedInProgress AS (
                    SELECT Id,
                           ROW_NUMBER() OVER (PARTITION BY AssignmentId, StudentId ORDER BY StartedAt DESC, Id DESC) AS rn
                    FROM student_assignment_submissions
                    WHERE Status = 'IN_PROGRESS'
                )
                UPDATE s
                SET Status = 'ABANDONED'
                FROM student_assignment_submissions s
                INNER JOIN RankedInProgress r ON s.Id = r.Id
                WHERE r.rn > 1;
            ");

            migrationBuilder.CreateIndex(
                name: "ux_student_assignment_submissions_assignment_student_in_progress",
                table: "student_assignment_submissions",
                columns: new[] { "AssignmentId", "StudentId" },
                unique: true,
                filter: "[Status] = 'IN_PROGRESS'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ux_student_assignment_submissions_assignment_student_in_progress",
                table: "student_assignment_submissions");

            migrationBuilder.DropColumn(
                name: "DraftVersion",
                table: "student_assignment_submissions");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "student_assignment_submissions");
        }
    }
}
