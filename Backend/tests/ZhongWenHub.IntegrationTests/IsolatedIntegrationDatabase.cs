using Microsoft.Data.SqlClient;
using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.IntegrationTests;

/// <summary>A database created and owned by one test invocation.</summary>
internal sealed class IsolatedIntegrationDatabase : IAsyncDisposable
{
    private readonly string _masterConnection;
    private readonly string _name;
    public string ConnectionString { get; }

    private IsolatedIntegrationDatabase(string connectionString, string masterConnection, string name)
    {
        ConnectionString = connectionString;
        _masterConnection = masterConnection;
        _name = name;
    }

    public static async Task<IsolatedIntegrationDatabase> CreateAsync(string anchorConnection)
    {
        var connection = new SqlConnectionStringBuilder(anchorConnection);
        if (!DatabaseSafetyGuard.IsMigrationVerificationDatabase(connection.InitialCatalog))
            throw new InvalidOperationException("A migration verification database anchor is required.");

        var name = $"ZhongWenHub_MigrationVerify_{Guid.NewGuid():N}";
        connection.InitialCatalog = name;
        var target = connection.ConnectionString;
        DatabaseSafetyGuard.ValidateRuntimeConnection(target, "Testing");
        DatabaseSafetyGuard.AssertSafeToDropTestDatabase(target);
        connection.InitialCatalog = "master";
        var master = connection.ConnectionString;
        await using (var sql = new SqlConnection(master))
        {
            await sql.OpenAsync();
            await using var cmd = sql.CreateCommand();
            cmd.CommandText = "SELECT DB_ID(@name)";
            cmd.Parameters.AddWithValue("@name", name);
            if (await cmd.ExecuteScalarAsync() is not DBNull)
                throw new InvalidOperationException("Refusing to reuse an existing database.");
            cmd.Parameters.Clear();
            cmd.CommandText = $"CREATE DATABASE [{name}]";
            await cmd.ExecuteNonQueryAsync();
        }
        var database = new IsolatedIntegrationDatabase(target, master, name);
        try
        {
            await using var sql = new SqlConnection(target);
            await sql.OpenAsync();
            await using var cmd = sql.CreateCommand();
            cmd.CommandText = "SELECT DB_NAME()";
            if (!string.Equals((string?)await cmd.ExecuteScalarAsync(), name, StringComparison.Ordinal))
                throw new InvalidOperationException("The created database identity does not match.");
            return database;
        }
        catch
        {
            await database.DisposeAsync();
            throw;
        }
    }

    public async ValueTask DisposeAsync()
    {
        DatabaseSafetyGuard.AssertSafeToDropTestDatabase(ConnectionString);
        if (DatabaseSafetyGuard.ExtractDatabaseName(ConnectionString) != _name)
            throw new InvalidOperationException("Database ownership mismatch.");
        using (var pool = new SqlConnection(ConnectionString)) SqlConnection.ClearPool(pool);
        await using var sql = new SqlConnection(_masterConnection);
        await sql.OpenAsync();
        await using var cmd = sql.CreateCommand();
        cmd.CommandText = $"ALTER DATABASE [{_name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{_name}];";
        await cmd.ExecuteNonQueryAsync();
    }
}
