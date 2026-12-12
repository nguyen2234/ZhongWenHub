import { APIRequestContext } from '@playwright/test';

export interface DatabaseEnvironmentInfo {
  databaseName: string;
  dataSource?: string;
  isTestDatabase: boolean;
  environment: string;
  timestampUtc: string;
}

/**
 * Strict Fail-Closed Pre-Flight Guard for E2E Tests:
 * Verifies that the running backend is explicitly connected to a test-only database
 * and operating under 'Testing' before executing any operations. Write acceptance
 * requires a unique disposable MigrationVerify database; shared ZhongWenHub_Test
 * is deliberately rejected.
 * 
 * If the backend is running against ZhongWenHub_Dev, or if the database name cannot
 * be verified, this function throws a fatal error and halts test execution immediately.
 */
export async function verifyTestDatabaseOrThrow(request: APIRequestContext): Promise<DatabaseEnvironmentInfo> {
  const res = await request.get('/api/v1/system/database-environment');
  
  if (!res.ok()) {
    throw new Error(
      `[FATAL E2E VIOLATION] Unable to verify backend database environment! ` +
      `Endpoint '/api/v1/system/database-environment' returned status ${res.status()}. ` +
      `E2E write tests are strictly halted to prevent accidental execution against production/dev databases.`
    );
  }

  const data: DatabaseEnvironmentInfo = await res.json();

  const normalizedDb = (data.databaseName || '').trim().toLowerCase();
  const isAuthorizedTestDb = /^zhongwenhub_migrationverify_[0-9a-f]{32}$/.test(normalizedDb);
  const isTestingEnv = (data.environment || '').trim().toLowerCase() === 'testing';

  if (!isAuthorizedTestDb || !isTestingEnv || !data.isTestDatabase) {
    throw new Error(
      `[FATAL E2E VIOLATION] Target backend environment validation failed! ` +
      `databaseName='${data.databaseName}', environment='${data.environment}', isTestDatabase=${data.isTestDatabase}. ` +
      `Acceptance E2E tests require 'Testing' and a controlled 'ZhongWenHub_MigrationVerify_<32 hex>' database. ` +
      `Execution halted immediately.`
    );
  }

  return data;
}
