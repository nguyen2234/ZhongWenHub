using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class EnforceVietQrSingleOpenOrderIndex : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_vietqr_payment_orders_UserId",
                table: "vietqr_payment_orders");

            migrationBuilder.CreateIndex(
                name: "IX_vietqr_payment_orders_UserId_TargetType_TargetId",
                table: "vietqr_payment_orders",
                columns: new[] { "UserId", "TargetType", "TargetId" },
                unique: true,
                filter: "[Status] IN ('PENDING', 'AWAITING_VERIFICATION')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_vietqr_payment_orders_UserId_TargetType_TargetId",
                table: "vietqr_payment_orders");

            migrationBuilder.CreateIndex(
                name: "IX_vietqr_payment_orders_UserId",
                table: "vietqr_payment_orders",
                column: "UserId");
        }
    }
}
