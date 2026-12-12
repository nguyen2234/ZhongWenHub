using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class UseMillisecondVideoSubtitles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "StartMs",
                table: "video_subtitle_segments",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "EndMs",
                table: "video_subtitle_segments",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.Sql("UPDATE [video_subtitle_segments] SET [StartMs] = CONVERT(int, ROUND([StartSeconds] * 1000.0, 0)), [EndMs] = CONVERT(int, ROUND([EndSeconds] * 1000.0, 0));");

            migrationBuilder.DropColumn(name: "StartSeconds", table: "video_subtitle_segments");
            migrationBuilder.DropColumn(name: "EndSeconds", table: "video_subtitle_segments");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(
                name: "StartSeconds",
                table: "video_subtitle_segments",
                type: "float",
                nullable: false,
                defaultValue: 0.0);

            migrationBuilder.AddColumn<double>(
                name: "EndSeconds",
                table: "video_subtitle_segments",
                type: "float",
                nullable: false,
                defaultValue: 0.0);

            migrationBuilder.Sql("UPDATE [video_subtitle_segments] SET [StartSeconds] = [StartMs] / 1000.0, [EndSeconds] = [EndMs] / 1000.0;");

            migrationBuilder.DropColumn(name: "StartMs", table: "video_subtitle_segments");
            migrationBuilder.DropColumn(name: "EndMs", table: "video_subtitle_segments");
        }
    }
}
