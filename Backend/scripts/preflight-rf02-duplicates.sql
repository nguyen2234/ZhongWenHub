-- RF02 Duplicate Key Preflight Check (Read-Only)
-- Checks units(CourseId, UnitNumber) and lessons(CourseId, LessonNumber)
-- Safe to run on both pre-RF02 and post-RF02 databases. Does NOT modify, delete, merge, or renumber any rows.

SET NOCOUNT ON;

DECLARE @unitDupCount INT = (
    SELECT COUNT(*)
    FROM (
        SELECT CourseId, UnitNumber
        FROM [units]
        GROUP BY CourseId, UnitNumber
        HAVING COUNT(*) > 1
    ) d
);

DECLARE @lessonDupCount INT = (
    SELECT COUNT(*)
    FROM (
        SELECT CourseId, LessonNumber
        FROM [lessons]
        GROUP BY CourseId, LessonNumber
        HAVING COUNT(*) > 1
    ) d
);

SELECT
    @unitDupCount AS DuplicateUnitKeyGroups,
    @lessonDupCount AS DuplicateLessonKeyGroups;

IF (@unitDupCount > 0)
BEGIN
    -- Duplicate unit key groups
    SELECT
        u.CourseId,
        u.UnitNumber,
        COUNT(*) AS DuplicateCount,
        STRING_AGG(CAST(u.Id AS NVARCHAR(MAX)), N',') AS UnitIds
    FROM [units] u
    GROUP BY u.CourseId, u.UnitNumber
    HAVING COUNT(*) > 1
    ORDER BY u.CourseId, u.UnitNumber;

    -- All related unit records
    SELECT
        u.Id,
        u.CourseId,
        u.UnitNumber,
        u.TitleZh,
        u.TitleVi,
        u.Status,
        u.CreatedAt
    FROM [units] u
    INNER JOIN (
        SELECT CourseId, UnitNumber
        FROM [units]
        GROUP BY CourseId, UnitNumber
        HAVING COUNT(*) > 1
    ) dup ON dup.CourseId = u.CourseId AND dup.UnitNumber = u.UnitNumber
    ORDER BY u.CourseId, u.UnitNumber, u.CreatedAt, u.Id;
END

IF (@lessonDupCount > 0)
BEGIN
    -- Duplicate lesson key groups
    SELECT
        l.CourseId,
        l.LessonNumber,
        COUNT(*) AS DuplicateCount,
        STRING_AGG(CAST(l.Id AS NVARCHAR(MAX)), N',') AS LessonIds
    FROM [lessons] l
    GROUP BY l.CourseId, l.LessonNumber
    HAVING COUNT(*) > 1
    ORDER BY l.CourseId, l.LessonNumber;

    -- All related lesson records
    SELECT
        l.Id,
        l.CourseId,
        l.UnitId,
        l.LessonNumber,
        l.TitleZh,
        l.TitleVi,
        l.Status,
        l.CreatedAt
    FROM [lessons] l
    INNER JOIN (
        SELECT CourseId, LessonNumber
        FROM [lessons] l2
        GROUP BY CourseId, LessonNumber
        HAVING COUNT(*) > 1
    ) dup ON dup.CourseId = l.CourseId AND dup.LessonNumber = l.LessonNumber
    ORDER BY l.CourseId, l.LessonNumber, l.CreatedAt, l.Id;
END

IF (@unitDupCount > 0 OR @lessonDupCount > 0)
BEGIN
    DECLARE @msg NVARCHAR(2048) = CONCAT(
        N'RF02 preflight failed: found ', @unitDupCount, N' duplicate unit key group(s) and ',
        @lessonDupCount, N' duplicate lesson key group(s). Remediate duplicates before applying migrations.'
    );
    THROW 50001, @msg, 1;
END
