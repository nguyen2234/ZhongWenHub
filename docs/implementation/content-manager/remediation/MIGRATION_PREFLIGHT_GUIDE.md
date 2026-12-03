# Migration Preflight Guide — RF02 Duplicate Key Protection (RF07)

## 1. Purpose

`20261203032701_RF02ExcelImportIntegrityAndPreviewStore` converts `idx_units_course_number` (`units(CourseId, UnitNumber)`) and `idx_lessons_course_number` (`lessons(CourseId, LessonNumber)`) into unique indexes. Any pre-existing duplicate keys must be inventoried and resolved before upgrading.

## 2. Mandatory Enforcement Layers

1. **Inline Migration Guard (Cannot Be Bypassed):**
   - `20261203032701_RF02ExcelImportIntegrityAndPreviewStore.Up()` executes a T-SQL duplicate check **before** `DropIndex`.
   - If duplicates exist, it raises `THROW 50001` (`RF02 preflight failed: ...`) listing conflicting `CourseId`, `UnitNumber`/`LessonNumber`, and `Id` values, rolling back the migration transaction with zero data loss and keeping original indexes intact.
   - Applies to all migration paths: `apply-migrations-with-preflight.ps1`, `dotnet ef database update`, `Program.cs`, and `DbInitializer.cs`.

2. **Operator Preflight & Deployment Wrapper:**
   - Read-only diagnostic query: `Backend/scripts/preflight-rf02-duplicates.sql`
   - Deployment wrapper: `Backend/scripts/apply-migrations-with-preflight.ps1`

## 3. Usage

```powershell
$env:DOTNET_ROOT = "C:\Program Files\dotnet"
$cs = $env:ZHONGWENHUB_TEST_SQLSERVER_CS

# Read-only preflight check only
.\Backend\scripts\apply-migrations-with-preflight.ps1 -ConnectionString $cs -PreflightOnly

# Preflight + apply EF Core migrations
.\Backend\scripts\apply-migrations-with-preflight.ps1 -ConnectionString $cs
```

## 4. Remediation Policy

- **Never** auto-delete, merge, or renumber duplicate `units` or `lessons` in migrations.
- If preflight fails (error `50001`), inspect the reported `CourseId` and `Id`s, resolve duplicates manually with business/content owner approval, and re-run the migration.
