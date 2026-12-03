-- Read-only preflight diagnostic for T02 migration
-- Detects duplicate dated sessions on (ClassId, SessionDate, StartTime) where SessionDate IS NOT NULL
-- and counts linked attendance records so operators can resolve duplicates manually before applying T02.

SELECT
    s.ClassId,
    s.SessionDate,
    s.StartTime,
    COUNT(*) AS DuplicateCount,
    COUNT(DISTINCT a.Id) AS LinkedAttendanceCount
FROM teaching_class_schedules s
LEFT JOIN teaching_class_attendances a ON a.ScheduleId = s.Id
WHERE s.SessionDate IS NOT NULL
GROUP BY s.ClassId, s.SessionDate, s.StartTime
HAVING COUNT(*) > 1
ORDER BY DuplicateCount DESC, s.ClassId, s.SessionDate, s.StartTime;
