# T06 — Curriculum Management API Contract

## 1. Overview
- System curriculum (`CourseEntity` / `Units` / `Lessons`) is **read-only** for Teachers.
- Teachers can copy a system curriculum into an independent personal `TeacherCurriculum`, edit it and its lessons, and assign either a system or personal curriculum to a class.
- When assigned to a class, the backend stores an immutable snapshot (`CurriculumSnapshotJson`, `CurriculumSourceType`, `CurriculumVersion`) on `TeachingClass` so subsequent updates to system or personal curricula do not alter the class's active curriculum or learning history.

## 2. Teacher Curriculum Endpoints (`/api/v1/teacher/curricula`, `TeacherAccess`)
- `GET /api/v1/teacher/curricula/system` -> `SystemCurriculumSummaryDto[]`
- `GET /api/v1/teacher/curricula/system/{courseId}` -> `SystemCurriculumDetailDto`
- `POST /api/v1/teacher/curricula/system/{courseId}/copy` -> `201 Created` (`TeacherCurriculumDto`, `SourceSystemCourseId = courseId`, `Version = 1`)
- `GET /api/v1/teacher/curricula` -> `TeacherCurriculumDto[]` (current teacher's personal curricula)
- `GET /api/v1/teacher/curricula/{curriculumId}` -> `TeacherCurriculumDto` (owner only)
- `POST /api/v1/teacher/curricula` (`SaveTeacherCurriculumDto`) -> `201 Created` (`TeacherCurriculumDto`)
- `PUT /api/v1/teacher/curricula/{curriculumId}` (`SaveTeacherCurriculumDto`) -> `200 OK` (increments `Version`)
- `POST /api/v1/teacher/curricula/{curriculumId}/lessons` (`SaveTeacherCurriculumLessonDto`) -> `200 OK` (`TeacherCurriculumLessonDto`, increments `Version`)
- `PUT /api/v1/teacher/curricula/{curriculumId}/lessons/{lessonId}` (`SaveTeacherCurriculumLessonDto`) -> `200 OK` (`TeacherCurriculumLessonDto`, increments `Version`)
- `DELETE /api/v1/teacher/curricula/{curriculumId}/lessons/{lessonId}` -> `204 No Content` (increments `Version`)

## 3. Class Curriculum Selection & Student Read
- `GET /api/v1/teacher/classes/{classId}/curriculum` (`TeacherAccess`) -> `ClassCurriculumDto` (reads `CurriculumSnapshotJson` if present)
- `PUT /api/v1/teacher/classes/{classId}/curriculum` (`SetClassCurriculumDto`: `{ courseId?, teacherCurriculumId? }`) -> `200 OK` (snapshots units/lessons and locks version on class)
- `GET /api/v1/teacher/classes/my-enrolled-classes/{classId}/curriculum` (`StudentAccess`, `ACTIVE` member only) -> `ClassCurriculumDto`
