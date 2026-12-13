using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Xunit;
using ZhongWenHub.Data.Entities.Content;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

public class MigrationPreflightSqlServerTests
{
    private const string PreRf02Migration = "20261203013952_T03ToT11TeacherBackendV2";
    private const string Rf02Migration = "20261203032701_RF02ExcelImportIntegrityAndPreviewStore";

    private static (string EphemeralCs, string MasterCs, string DbName) CreateEphemeralDbConfig()
    {
        var baseCs = Environment.GetEnvironmentVariable("ZHONGWENHUB_TEST_SQLSERVER_CS")
                     ?? throw new InvalidOperationException("ZHONGWENHUB_TEST_SQLSERVER_CS is not configured.");

        var baseBuilder = new SqlConnectionStringBuilder(baseCs);
        if (!DatabaseSafetyGuard.IsAuthorizedTestDatabase(baseBuilder.InitialCatalog))
        {
            throw new InvalidOperationException(
                $"Refusing to run SQL Server preflight tests against '{baseBuilder.InitialCatalog}'. Use ZhongWenHub_Test or an authorized isolated MigrationVerify database.");
        }

        var dbName = $"ZhongWenHub_MigrationVerify_{Guid.NewGuid():N}";
        var ephBuilder = new SqlConnectionStringBuilder(baseCs) { InitialCatalog = dbName };
        var masterBuilder = new SqlConnectionStringBuilder(baseCs) { InitialCatalog = "master" };
        return (ephBuilder.ConnectionString, masterBuilder.ConnectionString, dbName);
    }

    private static ApplicationDbContext CreateContext(string connectionString)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlServer(connectionString)
            .Options;
        return new ApplicationDbContext(options);
    }

    private static async Task DropDatabaseIfExistsAsync(string masterCs, string dbName)
    {
        DatabaseSafetyGuard.AssertSafeToDropTestDatabase(new SqlConnectionStringBuilder(masterCs) { InitialCatalog = dbName }.ConnectionString);
        SqlConnection.ClearAllPools();
        await using var conn = new SqlConnection(masterCs);
        await conn.OpenAsync();
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = $"""
            IF DB_ID(N'{dbName}') IS NOT NULL
            BEGIN
                ALTER DATABASE [{dbName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
                DROP DATABASE [{dbName}];
            END
            """;
        await cmd.ExecuteNonQueryAsync();
    }

    private static async Task CreateDatabaseForThisInvocationAsync(string masterCs, string dbName)
    {
        DatabaseSafetyGuard.AssertSafeToDropTestDatabase(new SqlConnectionStringBuilder(masterCs) { InitialCatalog = dbName }.ConnectionString);
        await using var conn = new SqlConnection(masterCs);
        await conn.OpenAsync();
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT DB_ID(@name)";
        cmd.Parameters.AddWithValue("@name", dbName);
        var existingDbId = await cmd.ExecuteScalarAsync();
        if (existingDbId != null && existingDbId != DBNull.Value)
            throw new InvalidOperationException($"Refusing to use pre-existing migration verification database '{dbName}'.");
        cmd.Parameters.Clear();
        cmd.CommandText = $"CREATE DATABASE [{dbName}]";
        await cmd.ExecuteNonQueryAsync();
    }

    [SqlServerFact]
    public async Task RF07_UpgradeFromPreRf02WithValidData_SucceedsAndCreatesUniqueIndexes()
    {
        var (ephCs, masterCs, dbName) = CreateEphemeralDbConfig();
        await CreateDatabaseForThisInvocationAsync(masterCs, dbName);
        try
        {
            await using (var db = CreateContext(ephCs))
            {
                var migrator = db.GetService<IMigrator>();
                await migrator.MigrateAsync(PreRf02Migration);

                var courseId = Guid.NewGuid();
                db.Courses.Add(new CourseEntity { Id = courseId, Code = "RF07-OK", Title = "Valid Course", HskLevel = 1, Status = "DRAFT" });
                db.Units.Add(new UnitEntity { Id = Guid.NewGuid(), CourseId = courseId, UnitNumber = 1, TitleZh = "U1", TitleVi = "U1", Status = "DRAFT" });
                db.Units.Add(new UnitEntity { Id = Guid.NewGuid(), CourseId = courseId, UnitNumber = 2, TitleZh = "U2", TitleVi = "U2", Status = "DRAFT" });
                db.Lessons.Add(new LessonEntity { Id = Guid.NewGuid(), CourseId = courseId, LessonNumber = 1, TitleZh = "L1", TitleVi = "L1", Status = "DRAFT" });
                db.Lessons.Add(new LessonEntity { Id = Guid.NewGuid(), CourseId = courseId, LessonNumber = 2, TitleZh = "L2", TitleVi = "L2", Status = "DRAFT" });
                await db.SaveChangesAsync();
            }

            await using (var upgradeDb = CreateContext(ephCs))
            {
                await upgradeDb.Database.MigrateAsync();

                var applied = (await upgradeDb.Database.GetAppliedMigrationsAsync()).ToList();
                Assert.Contains(Rf02Migration, applied);
                Assert.Equal(2, await upgradeDb.Units.CountAsync());
                Assert.Equal(2, await upgradeDb.Lessons.CountAsync());

                await using var conn = (SqlConnection)upgradeDb.Database.GetDbConnection();
                await conn.OpenAsync();
                await using var cmd = conn.CreateCommand();
                cmd.CommandText = """
                    SELECT name, is_unique
                    FROM sys.indexes
                    WHERE name IN (N'idx_units_course_number', N'idx_lessons_course_number');
                    """;
                var indexes = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
                await using var reader = await cmd.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    indexes[reader.GetString(0)] = reader.GetBoolean(1);
                }

                Assert.True(indexes["idx_units_course_number"]);
                Assert.True(indexes["idx_lessons_course_number"]);
            }
        }
        finally
        {
            await DropDatabaseIfExistsAsync(masterCs, dbName);
        }
    }

    [SqlServerFact]
    public async Task RF07_UpgradeFromPreRf02WithDuplicateUnitsAndLessons_IsBlockedSafelyWithoutDataLoss()
    {
        var (ephCs, masterCs, dbName) = CreateEphemeralDbConfig();
        var courseId = Guid.NewGuid();
        var unit1Id = Guid.NewGuid();
        var unit2Id = Guid.NewGuid();
        var lesson1Id = Guid.NewGuid();
        var lesson2Id = Guid.NewGuid();

        try
        {
            await using (var db = CreateContext(ephCs))
            {
                var migrator = db.GetService<IMigrator>();
                await migrator.MigrateAsync(PreRf02Migration);

                db.Courses.Add(new CourseEntity { Id = courseId, Code = "RF07-DUP", Title = "Dup Course", HskLevel = 1, Status = "DRAFT" });
                db.Units.Add(new UnitEntity { Id = unit1Id, CourseId = courseId, UnitNumber = 1, TitleZh = "U1-A", TitleVi = "U1-A", Status = "DRAFT" });
                db.Units.Add(new UnitEntity { Id = unit2Id, CourseId = courseId, UnitNumber = 1, TitleZh = "U1-B", TitleVi = "U1-B", Status = "DRAFT" });
                db.Lessons.Add(new LessonEntity { Id = lesson1Id, CourseId = courseId, LessonNumber = 1, TitleZh = "L1-A", TitleVi = "L1-A", Status = "DRAFT" });
                db.Lessons.Add(new LessonEntity { Id = lesson2Id, CourseId = courseId, LessonNumber = 1, TitleZh = "L1-B", TitleVi = "L1-B", Status = "DRAFT" });
                await db.SaveChangesAsync();
            }

            await using (var upgradeDb = CreateContext(ephCs))
            {
                var ex = await Assert.ThrowsAsync<SqlException>(() => upgradeDb.Database.MigrateAsync());
                Assert.Equal(50001, ex.Number);
                Assert.Contains("RF02 preflight failed", ex.Message, StringComparison.Ordinal);
                Assert.Contains(courseId.ToString(), ex.Message, StringComparison.OrdinalIgnoreCase);
                Assert.Contains(unit1Id.ToString(), ex.Message, StringComparison.OrdinalIgnoreCase);
                Assert.Contains(unit2Id.ToString(), ex.Message, StringComparison.OrdinalIgnoreCase);
                Assert.Contains(lesson1Id.ToString(), ex.Message, StringComparison.OrdinalIgnoreCase);
                Assert.Contains(lesson2Id.ToString(), ex.Message, StringComparison.OrdinalIgnoreCase);

                var applied = (await upgradeDb.Database.GetAppliedMigrationsAsync()).ToList();
                Assert.DoesNotContain(Rf02Migration, applied);

                // Verify zero data loss (no delete, merge, or renumber)
                var units = await upgradeDb.Units.AsNoTracking().OrderBy(u => u.TitleZh).ToListAsync();
                Assert.Equal(2, units.Count);
                Assert.All(units, u => Assert.Equal(1, u.UnitNumber));

                var lessons = await upgradeDb.Lessons.AsNoTracking().OrderBy(l => l.TitleZh).ToListAsync();
                Assert.Equal(2, lessons.Count);
                Assert.All(lessons, l => Assert.Equal(1, l.LessonNumber));

                // Verify original non-unique indexes were NOT dropped
                {
                    await using var conn = (SqlConnection)upgradeDb.Database.GetDbConnection();
                    await conn.OpenAsync();
                    await using var cmd = conn.CreateCommand();
                    cmd.CommandText = """
                        SELECT name, is_unique
                        FROM sys.indexes
                        WHERE name IN (N'idx_units_course_number', N'idx_lessons_course_number');
                        """;
                    var indexes = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
                    await using var reader = await cmd.ExecuteReaderAsync();
                    while (await reader.ReadAsync())
                    {
                        indexes[reader.GetString(0)] = reader.GetBoolean(1);
                    }

                    Assert.False(indexes["idx_units_course_number"]);
                    Assert.False(indexes["idx_lessons_course_number"]);
                }

                // Remediate duplicates explicitly, then verify migration succeeds cleanly
                await using (var remediateDb = CreateContext(ephCs))
                {
                    var unit2 = await remediateDb.Units.FirstAsync(u => u.Id == unit2Id);
                    unit2.UnitNumber = 2;
                    var lesson2 = await remediateDb.Lessons.FirstAsync(l => l.Id == lesson2Id);
                    lesson2.LessonNumber = 2;
                    await remediateDb.SaveChangesAsync();

                    await remediateDb.Database.MigrateAsync();

                    var appliedAfter = (await remediateDb.Database.GetAppliedMigrationsAsync()).ToList();
                    Assert.Contains(Rf02Migration, appliedAfter);
                    Assert.Equal(2, await remediateDb.Units.CountAsync());
                    Assert.Equal(2, await remediateDb.Lessons.CountAsync());
                }
            }
        }
        finally
        {
            await DropDatabaseIfExistsAsync(masterCs, dbName);
        }
    }

    [SqlServerFact]
    public async Task RF07_PostRf02Database_RemainsCompatibleWithMigrateAndPreflightScript()
    {
        var (ephCs, masterCs, dbName) = CreateEphemeralDbConfig();
        try
        {
            await using (var db = CreateContext(ephCs))
            {
                await db.Database.MigrateAsync();

                var courseId = Guid.NewGuid();
                db.Courses.Add(new CourseEntity { Id = courseId, Code = "RF07-POST", Title = "Post RF02", HskLevel = 1, Status = "DRAFT" });
                db.Units.Add(new UnitEntity { Id = Guid.NewGuid(), CourseId = courseId, UnitNumber = 1, TitleZh = "U1", TitleVi = "U1", Status = "DRAFT" });
                db.Lessons.Add(new LessonEntity { Id = Guid.NewGuid(), CourseId = courseId, LessonNumber = 1, TitleZh = "L1", TitleVi = "L1", Status = "DRAFT" });
                await db.SaveChangesAsync();
            }

            await using (var db2 = CreateContext(ephCs))
            {
                // Re-running MigrateAsync on an already-migrated DB is a safe no-op
                await db2.Database.MigrateAsync();

                var scriptPath = FindRepositoryScript("preflight-rf02-duplicates.sql");
                Assert.True(System.IO.File.Exists(scriptPath), $"Preflight script not found at {scriptPath}");
                var sql = await System.IO.File.ReadAllTextAsync(scriptPath);

                await using var conn = (SqlConnection)db2.Database.GetDbConnection();
                await conn.OpenAsync();
                await using var cmd = conn.CreateCommand();
                cmd.CommandText = sql;
                await using var reader = await cmd.ExecuteReaderAsync();
                Assert.True(await reader.ReadAsync());
                Assert.Equal(0, reader.GetInt32(0));
                Assert.Equal(0, reader.GetInt32(1));
                Assert.False(await reader.NextResultAsync());
            }
        }
        finally
        {
            await DropDatabaseIfExistsAsync(masterCs, dbName);
        }
    }

    private static string FindRepositoryScript(string fileName)
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory != null; directory = directory.Parent)
        {
            var candidate = Path.Combine(directory.FullName, "Backend", "scripts", fileName);
            if (File.Exists(candidate)) return candidate;

            candidate = Path.Combine(directory.FullName, "scripts", fileName);
            if (File.Exists(candidate)) return candidate;
        }

        throw new FileNotFoundException($"Could not locate Backend/scripts/{fileName} from {AppContext.BaseDirectory}.");
    }
}
