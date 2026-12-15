using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class VideoSubtitleMigrationSqlServerTests
{
    [SqlServerFact]
    public async Task SecondsToMilliseconds_RollbackAndReapply_PreserveSubtitleTiming()
    {
        var anchor = new SqlConnectionStringBuilder(
            Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
            ?? throw new InvalidOperationException("An isolated SQL Server test connection is required."));
        if (!DatabaseSafetyGuard.IsMigrationVerificationDatabase(anchor.InitialCatalog))
            throw new InvalidOperationException("An isolated migration verification database is required.");

        var name = $"ZhongWenHub_MigrationVerify_{Guid.NewGuid():N}";
        var master = new SqlConnectionStringBuilder(anchor.ConnectionString) { InitialCatalog = "master" };
        var isolated = new SqlConnectionStringBuilder(anchor.ConnectionString) { InitialCatalog = name };
        DatabaseSafetyGuard.ValidateRuntimeConnection(isolated.ConnectionString, "Testing");
        DatabaseSafetyGuard.AssertSafeToDropTestDatabase(isolated.ConnectionString);
        var created = false;
        try
        {
            await using (var connection = new SqlConnection(master.ConnectionString))
            {
                await connection.OpenAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = "SELECT DB_ID(@name)";
                command.Parameters.AddWithValue("@name", name);
                var existing = await command.ExecuteScalarAsync();
                if (existing is not null && existing != DBNull.Value)
                    throw new InvalidOperationException("Refusing to use an existing database.");
                command.Parameters.Clear();
                command.CommandText = $"CREATE DATABASE [{name}]";
                await command.ExecuteNonQueryAsync();
                created = true;
            }

            var options = new DbContextOptionsBuilder<ApplicationDbContext>()
                .UseSqlServer(isolated.ConnectionString).Options;
            await using var db = new ApplicationDbContext(options);
            var migrator = db.GetService<IMigrator>();
            const string secondsMigration = "20261212044151_AddInteractiveVideoLearning";
            const string millisecondsMigration = "20261212063624_UseMillisecondVideoSubtitles";
            await migrator.MigrateAsync(secondsMigration);
            var videoId = Guid.NewGuid();
            var segmentId = Guid.NewGuid();
            var now = DateTime.UtcNow;
            await db.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO learning_videos (Id, Title, ThumbnailUrl, CreatedAt)
                VALUES ({videoId}, N'Migration fixture', N'', {now});
                INSERT INTO video_subtitle_segments
                    (Id, VideoId, [Order], StartSeconds, EndSeconds, ChineseText, CreatedAt)
                VALUES ({segmentId}, {videoId}, 0, 1.25, 2.375, N'你好', {now});
                """);
            async Task AssertMilliseconds()
            {
                var timing = await db.VideoSubtitleSegments.AsNoTracking().SingleAsync(s => s.Id == segmentId);
                Assert.Equal(1250, timing.StartMs);
                Assert.Equal(2375, timing.EndMs);
                Assert.Equal(videoId, timing.VideoId);
            }
            await migrator.MigrateAsync(millisecondsMigration);
            await AssertMilliseconds();
            await migrator.MigrateAsync(secondsMigration);
            await using (var connection = new SqlConnection(isolated.ConnectionString))
            {
                await connection.OpenAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = "SELECT StartSeconds, EndSeconds FROM video_subtitle_segments WHERE Id = @id";
                command.Parameters.AddWithValue("@id", segmentId);
                await using var reader = await command.ExecuteReaderAsync();
                Assert.True(await reader.ReadAsync());
                Assert.Equal(1.25, reader.GetDouble(0));
                Assert.Equal(2.375, reader.GetDouble(1));
            }
            await migrator.MigrateAsync(millisecondsMigration);
            await AssertMilliseconds();
        }
        finally
        {
            if (created)
            {
                DatabaseSafetyGuard.AssertSafeToDropTestDatabase(isolated.ConnectionString);
                SqlConnection.ClearAllPools();
                await using var connection = new SqlConnection(master.ConnectionString);
                await connection.OpenAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = $"ALTER DATABASE [{name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{name}];";
                await command.ExecuteNonQueryAsync();
            }
        }
    }
}
