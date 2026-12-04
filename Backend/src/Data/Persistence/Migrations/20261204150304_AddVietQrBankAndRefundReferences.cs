using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddVietQrBankAndRefundReferences : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "BankTransactionReference",
                table: "vietqr_payment_orders",
                type: "nvarchar(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RefundNote",
                table: "vietqr_payment_orders",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "RefundReference",
                table: "vietqr_payment_orders",
                type: "nvarchar(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "RefundedAt",
                table: "vietqr_payment_orders",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "RefundedByAdminId",
                table: "vietqr_payment_orders",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_vietqr_payment_orders_BankTransactionReference",
                table: "vietqr_payment_orders",
                column: "BankTransactionReference",
                unique: true,
                filter: "[BankTransactionReference] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_vietqr_payment_orders_OrderCode",
                table: "vietqr_payment_orders",
                column: "OrderCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_vietqr_payment_orders_RefundReference",
                table: "vietqr_payment_orders",
                column: "RefundReference",
                unique: true,
                filter: "[RefundReference] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_vietqr_payment_orders_BankTransactionReference",
                table: "vietqr_payment_orders");

            migrationBuilder.DropIndex(
                name: "IX_vietqr_payment_orders_OrderCode",
                table: "vietqr_payment_orders");

            migrationBuilder.DropIndex(
                name: "IX_vietqr_payment_orders_RefundReference",
                table: "vietqr_payment_orders");

            migrationBuilder.DropColumn(
                name: "BankTransactionReference",
                table: "vietqr_payment_orders");

            migrationBuilder.DropColumn(
                name: "RefundNote",
                table: "vietqr_payment_orders");

            migrationBuilder.DropColumn(
                name: "RefundReference",
                table: "vietqr_payment_orders");

            migrationBuilder.DropColumn(
                name: "RefundedAt",
                table: "vietqr_payment_orders");

            migrationBuilder.DropColumn(
                name: "RefundedByAdminId",
                table: "vietqr_payment_orders");
        }
    }
}
