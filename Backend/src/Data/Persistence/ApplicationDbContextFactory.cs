using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace ZhongWenHub.Data.Persistence;

/// <summary>
/// EF design-time context creation must never infer a migration destination from appsettings.json.
/// Set ConnectionStrings__DefaultConnection, ASPNETCORE_ENVIRONMENT, and
/// ZH_MIGRATION_EXPECTED_SERVER explicitly before invoking dotnet ef.
/// </summary>
public sealed class ApplicationDbContextFactory : IDesignTimeDbContextFactory<ApplicationDbContext>
{
    public ApplicationDbContext CreateDbContext(string[] args)
    {
        var connectionString = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection");
        var environmentName = Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT");
        var expectedServer = Environment.GetEnvironmentVariable("ZH_MIGRATION_EXPECTED_SERVER");
        var allowDevelopment = string.Equals(
            Environment.GetEnvironmentVariable("ZH_ALLOW_DEVELOPMENT_MIGRATIONS"), "true", StringComparison.OrdinalIgnoreCase);

        DatabaseSafetyGuard.AssertSafeForDesignTimeMigration(connectionString, environmentName, allowDevelopment);
        if (string.IsNullOrWhiteSpace(expectedServer))
            throw new InvalidOperationException("DB_SAFETY_VIOLATION: Set ZH_MIGRATION_EXPECTED_SERVER to the explicitly verified SQL Server instance.");

        VerifyConnectedTarget(connectionString!, expectedServer, DatabaseSafetyGuard.ExtractDatabaseName(connectionString));

        var optionsBuilder = new DbContextOptionsBuilder<ApplicationDbContext>();
        optionsBuilder.UseSqlServer(connectionString, sqlOptions =>
            sqlOptions.MigrationsAssembly(typeof(ApplicationDbContext).Assembly.FullName));
        return new ApplicationDbContext(optionsBuilder.Options);
    }

    private static void VerifyConnectedTarget(string connectionString, string expectedServer, string expectedDatabase)
    {
        using var connection = new SqlConnection(connectionString);
        connection.Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT CONVERT(nvarchar(256), SERVERPROPERTY('ServerName')), DB_NAME()";
        using var reader = command.ExecuteReader();
        if (!reader.Read())
            throw new InvalidOperationException("DB_SAFETY_VIOLATION: SQL Server did not return its connected identity.");

        var actualServer = reader.GetString(0);
        var actualDatabase = reader.GetString(1);
        if (!string.Equals(actualServer, expectedServer.Trim(), StringComparison.OrdinalIgnoreCase)
            || !string.Equals(actualDatabase, expectedDatabase, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException(
                $"DB_SAFETY_VIOLATION: Connected SQL target '{actualServer}/{actualDatabase}' did not match explicitly expected '{expectedServer}/{expectedDatabase}'.");
    }
}
