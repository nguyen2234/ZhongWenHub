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
    }

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.DropTable(name: "sepay_transactions");
}
