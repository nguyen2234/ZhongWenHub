using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ZhongWenHub.Data.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AlignForeignKeyNoActionDeleteBehaviors : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            RecreateForeignKey(
                migrationBuilder,
                "FK_personalized_learning_paths_student_learning_goals_GoalId",
                "personalized_learning_paths",
                "GoalId",
                "student_learning_goals",
                "Id",
                "NO ACTION");

            RecreateForeignKey(
                migrationBuilder,
                "FK_daily_learning_tasks_personalized_learning_paths_LearningPathId",
                "daily_learning_tasks",
                "LearningPathId",
                "personalized_learning_paths",
                "Id",
                "NO ACTION");

            RecreateForeignKey(
                migrationBuilder,
                "FK_teaching_class_attendances_teaching_class_schedules_ScheduleId",
                "teaching_class_attendances",
                "ScheduleId",
                "teaching_class_schedules",
                "Id",
                "NO ACTION");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            RecreateForeignKey(
                migrationBuilder,
                "FK_teaching_class_attendances_teaching_class_schedules_ScheduleId",
                "teaching_class_attendances",
                "ScheduleId",
                "teaching_class_schedules",
                "Id",
                "SET NULL");

            RecreateForeignKey(
                migrationBuilder,
                "FK_daily_learning_tasks_personalized_learning_paths_LearningPathId",
                "daily_learning_tasks",
                "LearningPathId",
                "personalized_learning_paths",
                "Id",
                "SET NULL");

            RecreateForeignKey(
                migrationBuilder,
                "FK_personalized_learning_paths_student_learning_goals_GoalId",
                "personalized_learning_paths",
                "GoalId",
                "student_learning_goals",
                "Id",
                "SET NULL");
        }

        private static void RecreateForeignKey(
            MigrationBuilder migrationBuilder,
            string fkName,
            string table,
            string column,
            string principalTable,
            string principalColumn,
            string deleteAction)
        {
            migrationBuilder.Sql($"""
                IF OBJECT_ID(N'[dbo].[{fkName}]', N'F') IS NOT NULL
                BEGIN
                    ALTER TABLE [dbo].[{table}] DROP CONSTRAINT [{fkName}];
                    ALTER TABLE [dbo].[{table}] WITH CHECK ADD CONSTRAINT [{fkName}]
                        FOREIGN KEY([{column}]) REFERENCES [dbo].[{principalTable}] ([{principalColumn}]) ON DELETE {deleteAction};
                    ALTER TABLE [dbo].[{table}] CHECK CONSTRAINT [{fkName}];
                END
                """);
        }
    }
}
