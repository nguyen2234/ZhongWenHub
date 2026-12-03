using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class T01PreserveTeacherClassHistory : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_assignment_targets_teaching_classes_ClassId",
                table: "assignment_targets");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_class_attendances_teaching_classes_ClassId",
                table: "teaching_class_attendances");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_class_members_teaching_classes_ClassId",
                table: "teaching_class_members");

            migrationBuilder.AddForeignKey(
                name: "FK_assignment_targets_teaching_classes_ClassId",
                table: "assignment_targets",
                column: "ClassId",
                principalTable: "teaching_classes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_class_attendances_teaching_classes_ClassId",
                table: "teaching_class_attendances",
                column: "ClassId",
                principalTable: "teaching_classes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_class_members_teaching_classes_ClassId",
                table: "teaching_class_members",
                column: "ClassId",
                principalTable: "teaching_classes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_assignment_targets_teaching_classes_ClassId",
                table: "assignment_targets");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_class_attendances_teaching_classes_ClassId",
                table: "teaching_class_attendances");

            migrationBuilder.DropForeignKey(
                name: "FK_teaching_class_members_teaching_classes_ClassId",
                table: "teaching_class_members");

            migrationBuilder.AddForeignKey(
                name: "FK_assignment_targets_teaching_classes_ClassId",
                table: "assignment_targets",
                column: "ClassId",
                principalTable: "teaching_classes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_class_attendances_teaching_classes_ClassId",
                table: "teaching_class_attendances",
                column: "ClassId",
                principalTable: "teaching_classes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_class_members_teaching_classes_ClassId",
                table: "teaching_class_members",
                column: "ClassId",
                principalTable: "teaching_classes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
