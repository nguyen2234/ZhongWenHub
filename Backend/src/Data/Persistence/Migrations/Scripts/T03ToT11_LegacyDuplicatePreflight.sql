-- Read-only preflight diagnostic for 20261203013952_T03ToT11TeacherBackendV2
-- Run before applying T03-T11 migration to verify no legacy duplicates violate the new filtered unique indexes.

SELECT PackageId, StudentId, COUNT(*) AS DuplicateCount
FROM teaching_package_enrollments
WHERE Status IN ('PENDING', 'APPROVED')
GROUP BY PackageId, StudentId
HAVING COUNT(*) > 1;

SELECT ClassId, StudentId, ScheduleId, COUNT(*) AS DuplicateCount
FROM teaching_class_attendances
WHERE ScheduleId IS NOT NULL
GROUP BY ClassId, StudentId, ScheduleId
HAVING COUNT(*) > 1;

SELECT ClassId, StudentId, AttendanceDate, COUNT(*) AS DuplicateCount
FROM teaching_class_attendances
WHERE ScheduleId IS NULL
GROUP BY ClassId, StudentId, AttendanceDate
HAVING COUNT(*) > 1;

SELECT AssignmentId, ClassId, COUNT(*) AS DuplicateCount
FROM assignment_targets
WHERE StudentId IS NULL
GROUP BY AssignmentId, ClassId
HAVING COUNT(*) > 1;

SELECT AssignmentId, ClassId, StudentId, COUNT(*) AS DuplicateCount
FROM assignment_targets
WHERE StudentId IS NOT NULL
GROUP BY AssignmentId, ClassId, StudentId
HAVING COUNT(*) > 1;
