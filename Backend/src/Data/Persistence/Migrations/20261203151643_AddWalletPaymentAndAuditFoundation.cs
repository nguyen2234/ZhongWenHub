using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddWalletPaymentAndAuditFoundation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "CompletedAt",
                table: "wallet_transactions",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ExpiresAt",
                table: "wallet_transactions",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "IdempotencyKey",
                table: "wallet_transactions",
                type: "nvarchar(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "MetadataJson",
                table: "wallet_transactions",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PaymentProvider",
                table: "wallet_transactions",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ProviderTransactionId",
                table: "wallet_transactions",
                type: "nvarchar(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ReferenceCode",
                table: "wallet_transactions",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Status",
                table: "wallet_transactions",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "COMPLETED");

            migrationBuilder.AddColumn<byte[]>(
                name: "RowVersion",
                table: "user_wallets",
                type: "rowversion",
                rowVersion: true,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "idx_wallet_transactions_provider_tx_unique",
                table: "wallet_transactions",
                column: "ProviderTransactionId",
                unique: true,
                filter: "[ProviderTransactionId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "idx_wallet_transactions_reference_code_unique",
                table: "wallet_transactions",
                column: "ReferenceCode",
                unique: true,
                filter: "[ReferenceCode] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "idx_wallet_transactions_user_idempotency_unique",
                table: "wallet_transactions",
                columns: new[] { "UserId", "IdempotencyKey" },
                unique: true,
                filter: "[IdempotencyKey] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "idx_wallet_transactions_provider_tx_unique",
                table: "wallet_transactions");

            migrationBuilder.DropIndex(
                name: "idx_wallet_transactions_reference_code_unique",
                table: "wallet_transactions");

            migrationBuilder.DropIndex(
                name: "idx_wallet_transactions_user_idempotency_unique",
                table: "wallet_transactions");

            migrationBuilder.DropColumn(
                name: "CompletedAt",
                table: "wallet_transactions");

            migrationBuilder.DropColumn(
                name: "ExpiresAt",
                table: "wallet_transactions");

            migrationBuilder.DropColumn(
                name: "IdempotencyKey",
                table: "wallet_transactions");

            migrationBuilder.DropColumn(
                name: "MetadataJson",
                table: "wallet_transactions");

            migrationBuilder.DropColumn(
                name: "PaymentProvider",
                table: "wallet_transactions");

            migrationBuilder.DropColumn(
                name: "ProviderTransactionId",
                table: "wallet_transactions");

            migrationBuilder.DropColumn(
                name: "ReferenceCode",
                table: "wallet_transactions");

            migrationBuilder.DropColumn(
                name: "Status",
                table: "wallet_transactions");

            migrationBuilder.DropColumn(
                name: "RowVersion",
                table: "user_wallets");
        }
    }
}
