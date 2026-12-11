using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddVietQrOrderExpiry : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ExpiresAt",
                table: "vietqr_payment_orders",
                type: "datetime2",
                nullable: true);

            migrationBuilder.Sql("UPDATE [vietqr_payment_orders] SET [ExpiresAt] = DATEADD(minute, 30, [CreatedAt]) WHERE [Status] = N'PENDING' AND [ExpiresAt] IS NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ExpiresAt",
                table: "vietqr_payment_orders");
        }
    }
}
