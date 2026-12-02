using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSystemSettingsAndPackageEnrollments : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "FeeVnd",
                table: "teaching_packages",
                type: "decimal(18,2)",
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<Guid>(
                name: "LinkedClassId",
                table: "teaching_packages",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ScheduleSummary",
                table: "teaching_packages",
                type: "nvarchar(300)",
                maxLength: 300,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "TotalSessions",
                table: "teaching_packages",
                type: "int",
                nullable: false,
                defaultValue: 12);

            migrationBuilder.CreateTable(
                name: "system_settings",
                columns: table => new
                {
                    Key = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Value = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_system_settings", x => x.Key);
                });

            migrationBuilder.CreateTable(
                name: "teaching_package_enrollments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PackageId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StudentId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    TargetClassId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false, defaultValue: "PENDING"),
                    StudentNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    TeacherNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ReviewedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_teaching_package_enrollments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_teaching_package_enrollments_teaching_classes_TargetClassId",
                        column: x => x.TargetClassId,
                        principalTable: "teaching_classes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_teaching_package_enrollments_teaching_packages_PackageId",
                        column: x => x.PackageId,
                        principalTable: "teaching_packages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_teaching_package_enrollments_users_StudentId",
                        column: x => x.StudentId,
                        principalTable: "users",
                        principalColumn: "Id");
                });

            migrationBuilder.CreateIndex(
                name: "IX_teaching_packages_LinkedClassId",
                table: "teaching_packages",
                column: "LinkedClassId");

            migrationBuilder.CreateIndex(
                name: "idx_pkg_enrollments_pkg_student",
                table: "teaching_package_enrollments",
                columns: new[] { "PackageId", "StudentId" });

            migrationBuilder.CreateIndex(
                name: "idx_pkg_enrollments_status",
                table: "teaching_package_enrollments",
                columns: new[] { "Status", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_teaching_package_enrollments_StudentId",
                table: "teaching_package_enrollments",
                column: "StudentId");

            migrationBuilder.CreateIndex(
                name: "IX_teaching_package_enrollments_TargetClassId",
                table: "teaching_package_enrollments",
                column: "TargetClassId");

            migrationBuilder.AddForeignKey(
                name: "FK_teaching_packages_teaching_classes_LinkedClassId",
                table: "teaching_packages",
                column: "LinkedClassId",
                principalTable: "teaching_classes",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_teaching_packages_teaching_classes_LinkedClassId",
                table: "teaching_packages");

            migrationBuilder.DropTable(
                name: "system_settings");

            migrationBuilder.DropTable(
                name: "teaching_package_enrollments");

            migrationBuilder.DropIndex(
                name: "IX_teaching_packages_LinkedClassId",
                table: "teaching_packages");

            migrationBuilder.DropColumn(
                name: "FeeVnd",
                table: "teaching_packages");

            migrationBuilder.DropColumn(
                name: "LinkedClassId",
                table: "teaching_packages");

            migrationBuilder.DropColumn(
                name: "ScheduleSummary",
                table: "teaching_packages");

            migrationBuilder.DropColumn(
                name: "TotalSessions",
                table: "teaching_packages");
        }
    }
}
