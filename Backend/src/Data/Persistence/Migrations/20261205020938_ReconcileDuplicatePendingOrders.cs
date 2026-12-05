using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ReconcileDuplicatePendingOrders : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Repair rows written by the previously deployed version of the index migration,
            // which closed duplicate PENDING orders before the transfer history could be checked.
            migrationBuilder.Sql(@"
UPDATE vietqr_payment_orders
SET
    Status = 'RECONCILE_DUPLICATE',
    AdminNote = REPLACE(AdminNote, N'Đơn PENDING trùng tự động đóng khi migrate.', N'Đơn trùng phát hiện khi migrate; giữ lại để Admin đối soát.'),
    UpdatedAt = SYSUTCDATETIME()
WHERE Status = 'CANCELLED'
  AND AdminNote LIKE N'%Đơn PENDING trùng tự động đóng khi migrate%';
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Intentionally keep the reconciliation state on rollback; restoring CANCELLED
            // would hide orders that may have received a late bank transfer.
        }
    }
}
