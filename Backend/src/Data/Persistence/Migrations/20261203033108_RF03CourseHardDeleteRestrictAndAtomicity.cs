using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class RF03CourseHardDeleteRestrictAndAtomicity : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_lessons_courses_CourseId",
                table: "lessons");

            migrationBuilder.DropForeignKey(
                name: "FK_teacher_curricula_courses_SourceSystemCourseId",
                table: "teacher_curricula");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_classes_courses_CourseId",
                table: "teaching_classes");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_packages_courses_CourseId",
                table: "teaching_packages");

            migrationBuilder.DropForeignKey(
                name: "FK_units_courses_CourseId",
                table: "units");

            migrationBuilder.AddForeignKey(
                name: "FK_lessons_courses_CourseId",
                table: "lessons",
                column: "CourseId",
                principalTable: "courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_teacher_curricula_courses_SourceSystemCourseId",
                table: "teacher_curricula",
                column: "SourceSystemCourseId",
                principalTable: "courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_classes_courses_CourseId",
                table: "teaching_classes",
                column: "CourseId",
                principalTable: "courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_packages_courses_CourseId",
                table: "teaching_packages",
                column: "CourseId",
                principalTable: "courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_units_courses_CourseId",
                table: "units",
                column: "CourseId",
                principalTable: "courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_lessons_courses_CourseId",
                table: "lessons");

            migrationBuilder.DropForeignKey(
                name: "FK_teacher_curricula_courses_SourceSystemCourseId",
                table: "teacher_curricula");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_classes_courses_CourseId",
                table: "teaching_classes");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_packages_courses_CourseId",
                table: "teaching_packages");

            migrationBuilder.DropForeignKey(
                name: "FK_units_courses_CourseId",
                table: "units");

            migrationBuilder.AddForeignKey(
                name: "FK_lessons_courses_CourseId",
                table: "lessons",
                column: "CourseId",
                principalTable: "courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_teacher_curricula_courses_SourceSystemCourseId",
                table: "teacher_curricula",
                column: "SourceSystemCourseId",
                principalTable: "courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_classes_courses_CourseId",
                table: "teaching_classes",
                column: "CourseId",
                principalTable: "courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_packages_courses_CourseId",
                table: "teaching_packages",
                column: "CourseId",
                principalTable: "courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_units_courses_CourseId",
                table: "units",
                column: "CourseId",
                principalTable: "courses",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
