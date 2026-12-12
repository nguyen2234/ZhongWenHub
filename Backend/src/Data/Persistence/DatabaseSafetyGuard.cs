using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;

namespace ZhongWenHub.Data.Persistence;

/// <summary>
/// Runtime fail-closed Database Guard enforcing ENV-01:
/// - Testing environment connects to permanent ZhongWenHub_Test or a strictly named migration verification database.
/// - Development environment MUST NOT automatically connect to disposable/test databases.
/// - Automated cleanup is limited to strictly named migration verification databases created by that test invocation.
/// </summary>
public static partial class DatabaseSafetyGuard
{
    public const string ProtectedDevDatabase = "ZhongWenHub_Dev";

    [GeneratedRegex(@"^ZhongWenHub_Clean_([0-9a-fA-F]{32}|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DisposableTestDbRegex();

    [GeneratedRegex(@"^ZhongWenHub_MigrationVerify_([0-9a-fA-F]{32})$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex MigrationVerificationDbRegex();

    public static bool IsMigrationVerificationDatabase(string? databaseName) =>
        !string.IsNullOrWhiteSpace(databaseName)
        && MigrationVerificationDbRegex().IsMatch(databaseName.Trim().Trim('[', ']'));

    public static string ExtractDatabaseName(string? connectionString)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException("DB_SAFETY_VIOLATION: Connection string 'DefaultConnection' is empty.");
        }

        SqlConnectionStringBuilder builder;
        try
        {
            builder = new SqlConnectionStringBuilder(connectionString);
        }
        catch (Exception ex)
        {
            throw new InvalidOperationException("DB_SAFETY_VIOLATION: Connection string failed SQL Server parser validation.", ex);
        }

        var dbName = (builder.InitialCatalog ?? string.Empty).Trim().Trim('[', ']');
        if (string.IsNullOrWhiteSpace(dbName))
        {
            throw new InvalidOperationException("DB_SAFETY_VIOLATION: Connection string is missing Database / Initial Catalog.");
        }

        return dbName;
    }

    public static bool IsDisposableTestDatabase(string? databaseName)
    {
        if (string.IsNullOrWhiteSpace(databaseName))
        {
            return false;
        }

        var normalized = databaseName.Trim().Trim('[', ']');
        return DisposableTestDbRegex().IsMatch(normalized);
    }

    public static bool IsAuthorizedTestDatabase(string? databaseName)
    {
        if (string.IsNullOrWhiteSpace(databaseName))
        {
            return false;
        }

        var normalized = databaseName.Trim().Trim('[', ']');
        return string.Equals(normalized, "ZhongWenHub_Test", StringComparison.OrdinalIgnoreCase)
            || IsMigrationVerificationDatabase(normalized);
    }

    public static void ValidateRuntimeConnection(string? connectionString, string? environmentName)
    {
        var dbName = ExtractDatabaseName(connectionString);
        var env = (environmentName ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(env))
        {
            throw new InvalidOperationException(
                "DB_SAFETY_VIOLATION: Environment name is empty or missing; failing closed.");
        }

        if (string.Equals(env, "Testing", StringComparison.OrdinalIgnoreCase))
        {
            if (!IsAuthorizedTestDatabase(dbName))
            {
                throw new InvalidOperationException(
                    $"DB_SAFETY_VIOLATION: Testing environment rejected database '{dbName}'. " +
                    "Use ZhongWenHub_Test or a controlled ZhongWenHub_MigrationVerify_{32-hex-GUID} database.");
            }

            return;
        }

        if (string.Equals(env, "Development", StringComparison.OrdinalIgnoreCase))
        {
            if (!string.Equals(dbName, ProtectedDevDatabase, StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException(
                    $"DB_SAFETY_VIOLATION: Development environment rejected database '{dbName}'. " +
                    $"Only '{ProtectedDevDatabase}' is permitted.");
            }

            return;
        }

        if (string.Equals(env, "Production", StringComparison.OrdinalIgnoreCase)
            || string.Equals(env, "Staging", StringComparison.OrdinalIgnoreCase))
        {
            if (string.Equals(dbName, ProtectedDevDatabase, StringComparison.OrdinalIgnoreCase)
                || IsAuthorizedTestDatabase(dbName))
            {
                throw new InvalidOperationException(
                    $"DB_SAFETY_VIOLATION: {env} environment rejected database '{dbName}'. " +
                    $"Protected dev database '{ProtectedDevDatabase}' and test databases are forbidden.");
            }

            return;
        }

        throw new InvalidOperationException(
            $"DB_SAFETY_VIOLATION: Unrecognized environment '{env}' rejected by fail-closed database guard for database '{dbName}'.");
    }

    public static void AssertSafeForAutoMigrationOrSeed(string? connectionString, string? environmentName)
    {
        ValidateRuntimeConnection(connectionString, environmentName);
        var dbName = ExtractDatabaseName(connectionString);
        if (string.Equals(dbName, ProtectedDevDatabase, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                $"DB_SAFETY_VIOLATION: Automatic migration or seeding is forbidden against protected database '{ProtectedDevDatabase}'.");
        }
    }

    public static void AssertSafeForDesignTimeMigration(string? connectionString, string? environmentName, bool allowDevelopment)
    {
        var dbName = ExtractDatabaseName(connectionString);
        var env = (environmentName ?? string.Empty).Trim();
        if (string.Equals(env, "Testing", StringComparison.OrdinalIgnoreCase))
        {
            if (!IsAuthorizedTestDatabase(dbName))
                throw new InvalidOperationException("DB_SAFETY_VIOLATION: Design-time migrations in Testing require an authorized test database.");
            return;
        }

        if (string.Equals(env, "Development", StringComparison.OrdinalIgnoreCase)
            && allowDevelopment
            && string.Equals(dbName, ProtectedDevDatabase, StringComparison.OrdinalIgnoreCase))
            return;

        throw new InvalidOperationException("DB_SAFETY_VIOLATION: Design-time migrations require Testing with an authorized test database. Development requires explicit ZH_ALLOW_DEVELOPMENT_MIGRATIONS=true and ZhongWenHub_Dev.");
    }

    public static void AssertSafeToDropTestDatabase(string? connectionString)
    {
        var dbName = ExtractDatabaseName(connectionString);
        if (!IsMigrationVerificationDatabase(dbName))
        {
            throw new InvalidOperationException(
                $"DB_SAFETY_VIOLATION: Refusing to drop non-migration-verification database '{dbName}'. " +
                "Only ZhongWenHub_MigrationVerify_{32-hex-GUID} may be dropped after this invocation created it.");
        }
    }
}
