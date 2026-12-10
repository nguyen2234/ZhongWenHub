using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AlignLegacyCascadeRules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_personalized_learning_paths_users_UserId",
                table: "personalized_learning_paths");

            migrationBuilder.AddForeignKey(
                name: "FK_personalized_learning_paths_users_UserId",
                table: "personalized_learning_paths",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id");

            // Older copies of the attendance migration used CASCADE. Fresh databases
            // already have NO ACTION, so only rebuild the legacy constraint when needed.
            migrationBuilder.Sql("""
                IF EXISTS (SELECT 1 FROM sys.foreign_keys
                    WHERE name = N'FK_teaching_class_attendances_teaching_classes_ClassId'
                      AND parent_object_id = OBJECT_ID(N'[dbo].[teaching_class_attendances]')
                      AND delete_referential_action <> 0)
                BEGIN
                    ALTER TABLE [dbo].[teaching_class_attendances]
                        DROP CONSTRAINT [FK_teaching_class_attendances_teaching_classes_ClassId];
                    ALTER TABLE [dbo].[teaching_class_attendances] WITH CHECK
                        ADD CONSTRAINT [FK_teaching_class_attendances_teaching_classes_ClassId]
                        FOREIGN KEY ([ClassId]) REFERENCES [dbo].[teaching_classes] ([Id]);
                END
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Do not reintroduce legacy cascade rules on rollback.
        }
    }
}
