using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace ZhongWenHub.Data.Persistence.Migrations;

[DbContext(typeof(ApplicationDbContext))]
[Migration("20261201000000_IntegrateSupportIntoAdmin")]
public partial class IntegrateSupportIntoAdmin : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(name: "AdminResponse", table: "support_reports", type: "nvarchar(4000)", maxLength: 4000, nullable: true);
        migrationBuilder.AddColumn<DateTime>(name: "AdminResponseSentAt", table: "support_reports", type: "datetime2", nullable: true);
        migrationBuilder.AddColumn<Guid>(name: "AdminResponderId", table: "support_reports", type: "uniqueidentifier", nullable: true);
        migrationBuilder.AddColumn<string>(name: "AdminResponderName", table: "support_reports", type: "nvarchar(150)", maxLength: 150, nullable: true);
        migrationBuilder.AddColumn<string>(name: "ResponseDeliveryStatus", table: "support_reports", type: "nvarchar(30)", maxLength: 30, nullable: true);

        migrationBuilder.Sql(@"
IF OBJECT_ID('dbo.support_role_membership_backup', 'U') IS NULL
    CREATE TABLE dbo.support_role_membership_backup (
        UserId uniqueidentifier NOT NULL,
        RoleId uniqueidentifier NOT NULL
    );
IF OBJECT_ID('dbo.support_role_claims_backup', 'U') IS NULL
    CREATE TABLE dbo.support_role_claims_backup (
        ClaimType nvarchar(max) NULL,
        ClaimValue nvarchar(max) NULL,
        RoleId uniqueidentifier NOT NULL
    );

INSERT INTO dbo.support_role_membership_backup (UserId, RoleId)
SELECT ur.UserId, ur.RoleId
FROM user_roles ur
INNER JOIN roles r ON r.Id = ur.RoleId
WHERE UPPER(r.Name) = 'SUPPORT'
  AND NOT EXISTS (
      SELECT 1 FROM dbo.support_role_membership_backup b
      WHERE b.UserId = ur.UserId AND b.RoleId = ur.RoleId
  );

INSERT INTO dbo.support_role_claims_backup (ClaimType, ClaimValue, RoleId)
SELECT rc.ClaimType, rc.ClaimValue, rc.RoleId
FROM role_claims rc
INNER JOIN roles r ON r.Id = rc.RoleId
WHERE UPPER(r.Name) = 'SUPPORT';

DELETE ur FROM user_roles ur INNER JOIN roles r ON r.Id = ur.RoleId WHERE UPPER(r.Name) = 'SUPPORT';
DELETE rc FROM role_claims rc INNER JOIN roles r ON r.Id = rc.RoleId WHERE UPPER(r.Name) = 'SUPPORT';
DELETE FROM roles WHERE UPPER(Name) = 'SUPPORT';");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(name: "AdminResponse", table: "support_reports");
        migrationBuilder.DropColumn(name: "AdminResponseSentAt", table: "support_reports");
        migrationBuilder.DropColumn(name: "AdminResponderId", table: "support_reports");
        migrationBuilder.DropColumn(name: "AdminResponderName", table: "support_reports");
        migrationBuilder.DropColumn(name: "ResponseDeliveryStatus", table: "support_reports");
        migrationBuilder.Sql(@"
IF NOT EXISTS (SELECT 1 FROM roles WHERE UPPER(Name) = 'SUPPORT')
    INSERT INTO roles (Id, Name, NormalizedName, ConcurrencyStamp)
    VALUES (NEWID(), 'SUPPORT', 'SUPPORT', CONVERT(nvarchar(36), NEWID()));

DECLARE @SupportRoleId uniqueidentifier = (SELECT TOP 1 Id FROM roles WHERE UPPER(Name) = 'SUPPORT');

IF OBJECT_ID('dbo.support_role_membership_backup', 'U') IS NOT NULL AND @SupportRoleId IS NOT NULL
BEGIN
    INSERT INTO user_roles (UserId, RoleId)
    SELECT DISTINCT b.UserId, @SupportRoleId
    FROM dbo.support_role_membership_backup b
    INNER JOIN users u ON u.Id = b.UserId
    WHERE NOT EXISTS (
        SELECT 1 FROM user_roles ur WHERE ur.UserId = b.UserId AND ur.RoleId = @SupportRoleId
    );
    DROP TABLE dbo.support_role_membership_backup;
END

IF OBJECT_ID('dbo.support_role_claims_backup', 'U') IS NOT NULL AND @SupportRoleId IS NOT NULL
BEGIN
    INSERT INTO role_claims (RoleId, ClaimType, ClaimValue)
    SELECT @SupportRoleId, b.ClaimType, b.ClaimValue
    FROM dbo.support_role_claims_backup b;
    DROP TABLE dbo.support_role_claims_backup;
END");
    }
}
