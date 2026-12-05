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
            // Preserve all rows and transaction history; prioritize AWAITING_VERIFICATION / reported transfers.
            // Duplicate AWAITING_VERIFICATION orders are marked RECONCILE_DUPLICATE for Admin review;
            // duplicate un-transferred PENDING orders are marked CANCELLED.
            migrationBuilder.Sql(@"
WITH RankedOpenOrders AS (
    SELECT
        Id,
        Status,
        StudentTransferredAt,
        ROW_NUMBER() OVER (
            PARTITION BY UserId, TargetType, TargetId
            ORDER BY
                CASE WHEN Status = 'AWAITING_VERIFICATION' THEN 0 ELSE 1 END,
                CASE WHEN StudentTransferredAt IS NOT NULL THEN 0 ELSE 1 END,
                COALESCE(StudentTransferredAt, UpdatedAt, CreatedAt) DESC,
                CreatedAt DESC,
                Id DESC
        ) AS rn
    FROM vietqr_payment_orders
    WHERE Status IN ('PENDING', 'AWAITING_VERIFICATION')
)
UPDATE v
SET
    Status = 'RECONCILE_DUPLICATE',
    AdminNote = COALESCE(NULLIF(v.AdminNote, '') + N' | ', N'') + N'Đơn trùng phát hiện khi migrate; giữ lại để Admin đối soát.',
    UpdatedAt = SYSUTCDATETIME()
FROM vietqr_payment_orders v
INNER JOIN RankedOpenOrders r ON v.Id = r.Id
WHERE r.rn > 1;
");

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
