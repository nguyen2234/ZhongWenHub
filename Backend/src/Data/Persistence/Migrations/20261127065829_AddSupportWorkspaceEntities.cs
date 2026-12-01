using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSupportWorkspaceEntities : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AttachmentsJson",
                table: "support_reports",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "[]");

            migrationBuilder.AddColumn<DateTime>(
                name: "ClosedAt",
                table: "support_reports",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CustomerFeedback",
                table: "support_reports",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CustomerRating",
                table: "support_reports",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "EscalatedAt",
                table: "support_reports",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "EscalatedById",
                table: "support_reports",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EscalatedByName",
                table: "support_reports",
                type: "nvarchar(150)",
                maxLength: 150,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EscalatedToRole",
                table: "support_reports",
                type: "nvarchar(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EscalationReason",
                table: "support_reports",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "FirstRespondedAt",
                table: "support_reports",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "FirstResponseDeadline",
                table: "support_reports",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "LastCustomerMessageAt",
                table: "support_reports",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "LastStaffReplyAt",
                table: "support_reports",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ReopenCount",
                table: "support_reports",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "ReopenedAt",
                table: "support_reports",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RequesterRole",
                table: "support_reports",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "STUDENT");

            migrationBuilder.AddColumn<DateTime>(
                name: "ResolvedAt",
                table: "support_reports",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "support_audit_logs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ActorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ActorName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    ActionType = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    TargetUserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    TargetEntityId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Details = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false, defaultValue: ""),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_support_audit_logs", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "support_knowledge_articles",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(220)", maxLength: 220, nullable: false),
                    Slug = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Category = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false, defaultValue: "TECHNICAL"),
                    Summary = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false, defaultValue: ""),
                    Content = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    TagsJson = table.Column<string>(type: "nvarchar(max)", nullable: false, defaultValue: "[]"),
                    IsPublished = table.Column<bool>(type: "bit", nullable: false),
                    AuthorId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    AuthorName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false, defaultValue: "Support Team"),
                    ViewCount = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_support_knowledge_articles", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "support_response_templates",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                    Category = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false, defaultValue: "TECHNICAL"),
                    Shortcut = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    Content = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedById = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedByName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false, defaultValue: "Support Team"),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_support_response_templates", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "idx_support_tickets_assignee_status",
                table: "support_reports",
                columns: new[] { "AssigneeId", "Status" });

            migrationBuilder.CreateIndex(
                name: "idx_support_audit_actor_created",
                table: "support_audit_logs",
                columns: new[] { "ActorId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "idx_support_kb_category_published",
                table: "support_knowledge_articles",
                columns: new[] { "Category", "IsPublished" });

            migrationBuilder.CreateIndex(
                name: "idx_support_kb_slug",
                table: "support_knowledge_articles",
                column: "Slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "idx_support_templates_category_active",
                table: "support_response_templates",
                columns: new[] { "Category", "IsActive" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "support_audit_logs");

            migrationBuilder.DropTable(
                name: "support_knowledge_articles");

            migrationBuilder.DropTable(
                name: "support_response_templates");

            migrationBuilder.DropIndex(
                name: "idx_support_tickets_assignee_status",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "AttachmentsJson",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "ClosedAt",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "CustomerFeedback",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "CustomerRating",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "EscalatedAt",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "EscalatedById",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "EscalatedByName",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "EscalatedToRole",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "EscalationReason",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "FirstRespondedAt",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "FirstResponseDeadline",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "LastCustomerMessageAt",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "LastStaffReplyAt",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "ReopenCount",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "ReopenedAt",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "RequesterRole",
                table: "support_reports");

            migrationBuilder.DropColumn(
                name: "ResolvedAt",
                table: "support_reports");
        }
    }
}
