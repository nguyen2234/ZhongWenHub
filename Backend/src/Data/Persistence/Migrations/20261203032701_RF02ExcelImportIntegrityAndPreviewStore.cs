using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class RF02ExcelImportIntegrityAndPreviewStore : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DECLARE @unitDupCount INT = (
                    SELECT COUNT(*)
                    FROM (
                        SELECT CourseId, UnitNumber
                        FROM [units]
                        GROUP BY CourseId, UnitNumber
                        HAVING COUNT(*) > 1
                    ) d
                );

                DECLARE @lessonDupCount INT = (
                    SELECT COUNT(*)
                    FROM (
                        SELECT CourseId, LessonNumber
                        FROM [lessons]
                        GROUP BY CourseId, LessonNumber
                        HAVING COUNT(*) > 1
                    ) d
                );

                IF (@unitDupCount > 0 OR @lessonDupCount > 0)
                BEGIN
                    DECLARE @unitDetails NVARCHAR(MAX) = (
                        SELECT STRING_AGG(
                            CONCAT(N'CourseId=', u.CourseId, N',UnitNumber=', u.UnitNumber, N',Ids=[', u.UnitIds, N']'),
                            N'; '
                        )
                        FROM (
                            SELECT
                                CourseId,
                                UnitNumber,
                                STRING_AGG(CAST(Id AS NVARCHAR(36)), N',') AS UnitIds
                            FROM [units]
                            GROUP BY CourseId, UnitNumber
                            HAVING COUNT(*) > 1
                        ) u
                    );

                    DECLARE @lessonDetails NVARCHAR(MAX) = (
                        SELECT STRING_AGG(
                            CONCAT(N'CourseId=', l.CourseId, N',LessonNumber=', l.LessonNumber, N',Ids=[', l.LessonIds, N']'),
                            N'; '
                        )
                        FROM (
                            SELECT
                                CourseId,
                                LessonNumber,
                                STRING_AGG(CAST(Id AS NVARCHAR(36)), N',') AS LessonIds
                            FROM [lessons]
                            GROUP BY CourseId, LessonNumber
                            HAVING COUNT(*) > 1
                        ) l
                    );

                    DECLARE @fullMsg NVARCHAR(MAX) = CONCAT(
                        N'RF02 preflight failed: found ',
                        @unitDupCount, N' duplicate unit key group(s) and ',
                        @lessonDupCount, N' duplicate lesson key group(s). ',
                        CASE WHEN @unitDetails IS NOT NULL THEN CONCAT(N'Units: ', @unitDetails, N'. ') ELSE N'' END,
                        CASE WHEN @lessonDetails IS NOT NULL THEN CONCAT(N'Lessons: ', @lessonDetails, N'. ') ELSE N'' END,
                        N'Remediate duplicates before applying RF02 unique indexes.'
                    );

                    DECLARE @msg NVARCHAR(2048) = LEFT(@fullMsg, 2048);
                    THROW 50001, @msg, 1;
                END
                """);

            migrationBuilder.DropIndex(
                name: "idx_units_course_number",
                table: "units");

            migrationBuilder.DropIndex(
                name: "idx_lessons_course_number",
                table: "lessons");

            migrationBuilder.CreateTable(
                name: "excel_import_previews",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Token = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Module = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    ActorUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    DuplicateStrategy = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    PayloadHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    PayloadJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ExpiresAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ConsumedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_excel_import_previews", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "idx_units_course_number",
                table: "units",
                columns: new[] { "CourseId", "UnitNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "idx_lessons_course_number",
                table: "lessons",
                columns: new[] { "CourseId", "LessonNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "idx_excel_import_previews_expires_at",
                table: "excel_import_previews",
                column: "ExpiresAtUtc");

            migrationBuilder.CreateIndex(
                name: "idx_excel_import_previews_token",
                table: "excel_import_previews",
                column: "Token",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "excel_import_previews");

            migrationBuilder.DropIndex(
                name: "idx_units_course_number",
                table: "units");

            migrationBuilder.DropIndex(
                name: "idx_lessons_course_number",
                table: "lessons");

            migrationBuilder.CreateIndex(
                name: "idx_units_course_number",
                table: "units",
                columns: new[] { "CourseId", "UnitNumber" });

            migrationBuilder.CreateIndex(
                name: "idx_lessons_course_number",
                table: "lessons",
                columns: new[] { "CourseId", "LessonNumber" });
        }
    }
}
