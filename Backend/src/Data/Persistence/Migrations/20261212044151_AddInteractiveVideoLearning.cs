using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddInteractiveVideoLearning : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "video_learning_progress",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    VideoId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    PositionSeconds = table.Column<double>(type: "float", nullable: false),
                    ViewedSeconds = table.Column<double>(type: "float", nullable: false),
                    IsCompleted = table.Column<bool>(type: "bit", nullable: false),
                    CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_video_learning_progress", x => x.Id);
                    table.ForeignKey(
                        name: "FK_video_learning_progress_learning_videos_VideoId",
                        column: x => x.VideoId,
                        principalTable: "learning_videos",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_video_learning_progress_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "video_subtitle_segments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    VideoId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Order = table.Column<int>(type: "int", nullable: false),
                    StartSeconds = table.Column<double>(type: "float", nullable: false),
                    EndSeconds = table.Column<double>(type: "float", nullable: false),
                    ChineseText = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    Pinyin = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    VietnameseText = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    VocabularyId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_video_subtitle_segments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_video_subtitle_segments_learning_videos_VideoId",
                        column: x => x.VideoId,
                        principalTable: "learning_videos",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_video_subtitle_segments_vocabularies_VocabularyId",
                        column: x => x.VocabularyId,
                        principalTable: "vocabularies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_video_learning_progress_UserId_VideoId",
                table: "video_learning_progress",
                columns: new[] { "UserId", "VideoId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_video_learning_progress_VideoId",
                table: "video_learning_progress",
                column: "VideoId");

            migrationBuilder.CreateIndex(
                name: "IX_video_subtitle_segments_VideoId_Order",
                table: "video_subtitle_segments",
                columns: new[] { "VideoId", "Order" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_video_subtitle_segments_VocabularyId",
                table: "video_subtitle_segments",
                column: "VocabularyId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "video_learning_progress");

            migrationBuilder.DropTable(
                name: "video_subtitle_segments");
        }
    }
}
