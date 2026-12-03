# Migration Review — R08

Reviewed migrations 20261203032701_RF02ExcelImportIntegrityAndPreviewStore and 20261203033108_RF03CourseHardDeleteRestrictAndAtomicity, designer metadata, and model snapshot. No migration was applied.

## RF02

- Migration attributes/designer metadata are present; snapshot reflects the preview table and unique indexes; solution build succeeds.
- Creates excel_import_previews with GUID PK, unique token, expiry index, actor/module/strategy/hash/payload and consumption timestamps. No FK to users is introduced.
- Replaces unit/lesson indexes with unique (CourseId, UnitNumber) and (CourseId, LessonNumber).
- **Upgrade blocker:** no duplicate preflight or cleanup precedes unique-index creation. Since the baseline allowed duplicates, existing duplicates make migration fail. Inventory and remediate with a reviewed survivor/merge policy before migration; do not silently delete potentially linked records.
- Down drops preview tokens (invalidating in-flight imports) and restores non-unique indexes. No other direct data deletion is present.

## RF03

- Replaces five course FKs (lessons, units, teaching classes, teaching packages, teacher curricula source course) with Restrict; snapshot agrees.
- Does not drop rows. Restrict protects dependent records, but changes prior Cascade and SetNull behavior; validate application flows that expected class/package/curriculum CourseId nulling. Down restores prior actions.
- Build confirms compilation, not SQL upgrade compatibility.

## Readiness

Not ready for unattended production migration. First inventory/remediate duplicates, then run baseline-to-head migration and FK regression on an isolated SQL Server test database. Runtime execution was blocked because ZHONGWENHUB_TEST_SQLSERVER_CS was unset. No Dev/Production database was contacted.
