using ZhongWenHub.Data.Persistence;

namespace ZhongWenHub.UnitTests;

public class DatabaseSafetyGuardTests
{
    [Theory]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;", "Testing")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_MigrationVerify_0123456789abcdef0123456789abcdef;Trusted_Connection=True;TrustServerCertificate=True;", "Testing")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;", "Development")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Prod;Trusted_Connection=True;TrustServerCertificate=True;", "Production")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Staging;Trusted_Connection=True;TrustServerCertificate=True;", "Staging")]
    public void ValidateRuntimeConnection_AllowsValidEnvironmentAndDatabasePairs(string connectionString, string environmentName)
    {
        var ex = Record.Exception(() => DatabaseSafetyGuard.ValidateRuntimeConnection(connectionString, environmentName));
        Assert.Null(ex);
    }

    [Theory]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;", "Testing")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_FreshTest;Trusted_Connection=True;TrustServerCertificate=True;", "Testing")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Clean_0123456789abcdef0123456789abcdef;Trusted_Connection=True;TrustServerCertificate=True;", "Testing")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Prod;Trusted_Connection=True;TrustServerCertificate=True;", "Testing")]
    [InlineData("Server=.\\SQLEXPRESS;Database=master;Trusted_Connection=True;TrustServerCertificate=True;", "Testing")]
    [InlineData("", "Testing")]
    [InlineData("Server=.\\SQLEXPRESS;Trusted_Connection=True;", "Testing")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Clean_0123456789abcdef0123456789abcdef;Trusted_Connection=True;TrustServerCertificate=True;", "Development")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;", "Development")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_FreshTest;Trusted_Connection=True;TrustServerCertificate=True;", "Development")]
    [InlineData("Server=.\\SQLEXPRESS;Database=master;Trusted_Connection=True;TrustServerCertificate=True;", "Development")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Prod;Trusted_Connection=True;TrustServerCertificate=True;", "Development")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Staging;Trusted_Connection=True;TrustServerCertificate=True;", "Development")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;", "Production")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;", "Staging")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_MigrationVerify_0123456789abcdef0123456789abcdef;Trusted_Connection=True;TrustServerCertificate=True;", "Production")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_MigrationVerify_0123456789abcdef0123456789abcdef;Trusted_Connection=True;TrustServerCertificate=True;", "Staging")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;", "")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;", "Prodution")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;", "Production")]
    public void ValidateRuntimeConnection_FailsClosedOnInvalidPairs(string connectionString, string environmentName)
    {
        var ex = Assert.Throws<InvalidOperationException>(() =>
            DatabaseSafetyGuard.ValidateRuntimeConnection(connectionString, environmentName));

        Assert.Contains("DB_SAFETY_VIOLATION", ex.Message);
    }

    [Theory]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;", "Development")]
    [InlineData("Server=.\\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;", "Production")]
    public void AssertSafeForAutoMigrationOrSeed_RejectsProtectedDevDatabase(string connectionString, string environmentName)
    {
        var ex = Assert.Throws<InvalidOperationException>(() =>
            DatabaseSafetyGuard.AssertSafeForAutoMigrationOrSeed(connectionString, environmentName));

        Assert.Contains("DB_SAFETY_VIOLATION", ex.Message);
    }

    [Fact]
    public void AssertSafeToDropTestDatabase_AllowsOnlyControlledMigrationVerificationDatabase()
    {
        var migrationConn = "Server=.\\SQLEXPRESS;Database=ZhongWenHub_MigrationVerify_0123456789abcdef0123456789abcdef;Trusted_Connection=True;TrustServerCertificate=True;";
        Assert.Null(Record.Exception(() => DatabaseSafetyGuard.AssertSafeToDropTestDatabase(migrationConn)));

        foreach (var protectedDb in new[] { "ZhongWenHub_Dev", "ZhongWenHub_Test", "ZhongWenHub_FreshTest", "ZhongWenHub_Clean_0123456789abcdef0123456789abcdef" })
        {
            var conn = $"Server=.\\SQLEXPRESS;Database={protectedDb};Trusted_Connection=True;TrustServerCertificate=True;";
            var ex = Assert.Throws<InvalidOperationException>(() => DatabaseSafetyGuard.AssertSafeToDropTestDatabase(conn));
            Assert.Contains("DB_SAFETY_VIOLATION", ex.Message);
        }
    }

    [Theory]
    [InlineData("ZhongWenHub_MigrationVerify_0123456789abcdef0123456789abcdef_suffix")]
    [InlineData("ZhongWenHub_MigrationVerify_0123456789abcdef0123456789abcde")]
    [InlineData("ZhongWenHub_MigrationVerify_0123456789abcdef0123456789abcdef;Initial Catalog=ZhongWenHub_Dev")]
    public void AssertSafeToDropTestDatabase_RejectsNamesOutsideExactInvocationPattern(string databaseName)
    {
        var connectionString = $"Server=.\\SQLEXPRESS;Database={databaseName};Trusted_Connection=True;TrustServerCertificate=True;";

        var ex = Assert.Throws<InvalidOperationException>(() =>
            DatabaseSafetyGuard.AssertSafeToDropTestDatabase(connectionString));

        Assert.Contains("DB_SAFETY_VIOLATION", ex.Message);
    }

    [Fact]
    public void IsMigrationVerificationDatabase_RequiresExactlyThirtyTwoHexCharacters()
    {
        Assert.True(DatabaseSafetyGuard.IsMigrationVerificationDatabase(
            "ZhongWenHub_MigrationVerify_0123456789abcdef0123456789ABCDEF"));
        Assert.False(DatabaseSafetyGuard.IsMigrationVerificationDatabase(
            "ZhongWenHub_MigrationVerify_0123456789abcdef0123456789abcdeg"));
        Assert.False(DatabaseSafetyGuard.IsMigrationVerificationDatabase(
            "ZhongWenHub_MigrationVerify_0123456789abcdef0123456789abcdef_extra"));
    }

    [Fact]
    public void DesignTimeMigrationGuard_OnlyAllowsTestWithoutExtraAuthorization()
    {
        var test = "Server=.\\SQLEXPRESS;Database=ZhongWenHub_Test;Trusted_Connection=True;TrustServerCertificate=True;";
        var dev = "Server=.\\SQLEXPRESS;Database=ZhongWenHub_Dev;Trusted_Connection=True;TrustServerCertificate=True;";

        Assert.Null(Record.Exception(() => DatabaseSafetyGuard.AssertSafeForDesignTimeMigration(test, "Testing", false)));
        Assert.Throws<InvalidOperationException>(() => DatabaseSafetyGuard.AssertSafeForDesignTimeMigration(dev, "Testing", true));
        Assert.Throws<InvalidOperationException>(() => DatabaseSafetyGuard.AssertSafeForDesignTimeMigration(dev, "Development", false));
        Assert.Null(Record.Exception(() => DatabaseSafetyGuard.AssertSafeForDesignTimeMigration(dev, "Development", true)));
        Assert.Throws<InvalidOperationException>(() => DatabaseSafetyGuard.AssertSafeForDesignTimeMigration(test, "Development", true));
    }
}
