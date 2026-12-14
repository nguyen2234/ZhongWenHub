using ZhongWenHub.Data.Persistence;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations;

[DbContext(typeof(ApplicationDbContext))]
[Migration("20261214090000_AddSePayPollingInbox")]
public sealed class AddSePayPollingInbox : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "sepay_transactions",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                ProviderTransactionId = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                ReferenceCode = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: true),
                BankAccountNumber = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                Content = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                TransferType = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                AmountVnd = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                TransactionAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: true),
                MatchStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                VietQrPaymentOrderId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                ImportedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_sepay_transactions", x => x.Id);
                table.ForeignKey(name: "FK_sepay_transactions_vietqr_payment_orders_VietQrPaymentOrderId", column: x => x.VietQrPaymentOrderId, principalTable: "vietqr_payment_orders", principalColumn: "Id", onDelete: ReferentialAction.SetNull);
            });
        migrationBuilder.CreateIndex(name: "IX_sepay_transactions_ProviderTransactionId", table: "sepay_transactions", column: "ProviderTransactionId", unique: true);
        migrationBuilder.CreateIndex(name: "IX_sepay_transactions_VietQrPaymentOrderId", table: "sepay_transactions", column: "VietQrPaymentOrderId");
        migrationBuilder.CreateIndex(name: "IX_sepay_transactions_MatchStatus_TransactionAt", table: "sepay_transactions", columns: new[] { "MatchStatus", "TransactionAt" });
        migrationBuilder.AddColumn<string>(name: "IdempotencyKey", table: "vietqr_payment_orders", type: "nvarchar(128)", maxLength: 128, nullable: true);
        migrationBuilder.CreateIndex(name: "IX_vietqr_payment_orders_UserId_IdempotencyKey", table: "vietqr_payment_orders", columns: new[] { "UserId", "IdempotencyKey" }, unique: true, filter: "[IdempotencyKey] IS NOT NULL");
        migrationBuilder.AddColumn<string>(name: "PaymentMethod", table: "vietqr_payment_orders", type: "nvarchar(20)", maxLength: 20, nullable: false, defaultValue: "QR");
        migrationBuilder.AddColumn<int>(name: "DurationMonths", table: "vietqr_payment_orders", type: "int", nullable: false, defaultValue: 1);
        migrationBuilder.AddColumn<decimal>(name: "ReservedBalance", table: "user_wallets", type: "decimal(18,2)", nullable: false, defaultValue: 0m);
        migrationBuilder.AddColumn<decimal>(name: "ReservedBalanceBefore", table: "wallet_transactions", type: "decimal(18,2)", nullable: false, defaultValue: 0m);
        migrationBuilder.AddColumn<decimal>(name: "ReservedBalanceAfter", table: "wallet_transactions", type: "decimal(18,2)", nullable: false, defaultValue: 0m);
        migrationBuilder.CreateTable(name: "wallet_withdrawal_requests", columns: table => new
        {
            Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false), UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false), WalletId = table.Column<Guid>(type: "uniqueidentifier", nullable: false), IdempotencyKey = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: true), AmountVnd = table.Column<decimal>(type: "decimal(18,2)", nullable: false), Status = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false), BankCode = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false), BankName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false), AccountNumber = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false), AccountHolder = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false), AdminNote = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true), ReviewedByAdminId = table.Column<Guid>(type: "uniqueidentifier", nullable: true), ReviewedAt = table.Column<DateTime>(type: "datetime2", nullable: true), PayoutTransactionReference = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: true), PaidAt = table.Column<DateTime>(type: "datetime2", nullable: true), CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false), UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
        }, constraints: table => { table.PrimaryKey("PK_wallet_withdrawal_requests", x => x.Id); table.ForeignKey("FK_wallet_withdrawal_requests_users_UserId", x => x.UserId, "users", "Id", onDelete: ReferentialAction.NoAction); table.ForeignKey("FK_wallet_withdrawal_requests_user_wallets_WalletId", x => x.WalletId, "user_wallets", "Id", onDelete: ReferentialAction.NoAction); });
        migrationBuilder.CreateIndex(name: "IX_wallet_withdrawal_requests_UserId", table: "wallet_withdrawal_requests", column: "UserId");
        migrationBuilder.CreateIndex(name: "IX_wallet_withdrawal_requests_WalletId", table: "wallet_withdrawal_requests", column: "WalletId");
        migrationBuilder.CreateIndex(name: "IX_wallet_withdrawal_requests_UserId_IdempotencyKey", table: "wallet_withdrawal_requests", columns: new[] { "UserId", "IdempotencyKey" }, unique: true, filter: "[IdempotencyKey] IS NOT NULL");
        migrationBuilder.CreateIndex(name: "IX_wallet_withdrawal_requests_Status", table: "wallet_withdrawal_requests", column: "Status");
        migrationBuilder.CreateIndex(name: "IX_wallet_withdrawal_requests_PayoutTransactionReference", table: "wallet_withdrawal_requests", column: "PayoutTransactionReference", unique: true, filter: "[PayoutTransactionReference] IS NOT NULL");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "wallet_withdrawal_requests"); migrationBuilder.DropTable(name: "sepay_transactions");
        migrationBuilder.DropColumn(name: "ReservedBalance", table: "user_wallets"); migrationBuilder.DropColumn(name: "ReservedBalanceBefore", table: "wallet_transactions"); migrationBuilder.DropColumn(name: "ReservedBalanceAfter", table: "wallet_transactions");
        migrationBuilder.DropIndex(name: "IX_vietqr_payment_orders_UserId_IdempotencyKey", table: "vietqr_payment_orders"); migrationBuilder.DropColumn(name: "IdempotencyKey", table: "vietqr_payment_orders"); migrationBuilder.DropColumn(name: "PaymentMethod", table: "vietqr_payment_orders"); migrationBuilder.DropColumn(name: "DurationMonths", table: "vietqr_payment_orders");
    }
}
