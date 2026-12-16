using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class SyncSePayModelSnapshot : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "PaymentMethod",
                table: "vietqr_payment_orders",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(20)",
                oldMaxLength: 20,
                oldDefaultValue: "QR");

            migrationBuilder.AlterColumn<int>(
                name: "DurationMonths",
                table: "vietqr_payment_orders",
                type: "int",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int",
                oldDefaultValue: 1);

            migrationBuilder.CreateIndex(
                name: "IX_wallet_withdrawal_requests_WalletId",
                table: "wallet_withdrawal_requests",
                column: "WalletId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_wallet_withdrawal_requests_WalletId",
                table: "wallet_withdrawal_requests");

            migrationBuilder.AlterColumn<string>(
                name: "PaymentMethod",
                table: "vietqr_payment_orders",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "QR",
                oldClrType: typeof(string),
                oldType: "nvarchar(20)",
                oldMaxLength: 20);

            migrationBuilder.AlterColumn<int>(
                name: "DurationMonths",
                table: "vietqr_payment_orders",
                type: "int",
                nullable: false,
                defaultValue: 1,
                oldClrType: typeof(int),
                oldType: "int");
        }
    }
}
