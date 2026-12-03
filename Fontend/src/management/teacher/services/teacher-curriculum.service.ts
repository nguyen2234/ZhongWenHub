import { httpClient } from '../../../core/api/client/http-client';

export interface SystemCurriculumSummary { id: string; code: string; title: string; description?: string | null; hskLevel: number; unitCount: number; lessonCount: number; }
export interface SystemCurriculumUnit { id: string; unitNumber: number; title: string; lessons: Array<{ id: string; lessonNumber: number; title: string; pinyinTitle: string; vietnameseTitle: string; isPublished: boolean }>; }
export interface SystemCurriculumDetail extends SystemCurriculumSummary { units: SystemCurriculumUnit[]; }
export interface TeacherCurriculumLesson { id: string; curriculumId: string; sourceSystemLessonId?: string | null; unitNumber: number; unitTitle: string; lessonNumber: number; title: string; pinyinTitle: string; vietnameseTitle: string; contentSummary: string; teacherLessonPlanId?: string | null; }
export interface TeacherCurriculum { id: string; teacherId: string; sourceSystemCourseId?: string | null; title: string; description: string; hskLevelId: string; version: number; status: string; createdAt: string; updatedAt?: string | null; lessons: TeacherCurriculumLesson[]; }
export interface SaveTeacherCurriculum { title: string; description?: string; hskLevelId: string; }
export interface SaveTeacherCurriculumLesson { unitNumber: number; unitTitle?: string; lessonNumber: number; title: string; pinyinTitle?: string; vietnameseTitle?: string; contentSummary?: string; teacherLessonPlanId?: string | null; }

export const teacherCurriculumService = {
  getSystemCurricula: () => httpClient.get<SystemCurriculumSummary[]>('/teacher/curricula/system'),
  getSystemCurriculum: (courseId: string) => httpClient.get<SystemCurriculumDetail>(`/teacher/curricula/system/${encodeURIComponent(courseId)}`),
  copySystemCurriculum: (courseId: string) => httpClient.post<TeacherCurriculum>(`/teacher/curricula/system/${encodeURIComponent(courseId)}/copy`, {}),
  getMyCurricula: () => httpClient.get<TeacherCurriculum[]>('/teacher/curricula'),
  getMyCurriculum: (curriculumId: string) => httpClient.get<TeacherCurriculum>(`/teacher/curricula/${encodeURIComponent(curriculumId)}`),
  create: (payload: SaveTeacherCurriculum) => httpClient.post<TeacherCurriculum>('/teacher/curricula', payload),
  update: (curriculumId: string, payload: SaveTeacherCurriculum) => httpClient.put<TeacherCurriculum>(`/teacher/curricula/${encodeURIComponent(curriculumId)}`, payload),
  addLesson: (curriculumId: string, payload: SaveTeacherCurriculumLesson) => httpClient.post<TeacherCurriculumLesson>(`/teacher/curricula/${encodeURIComponent(curriculumId)}/lessons`, payload),
  updateLesson: (curriculumId: string, lessonId: string, payload: SaveTeacherCurriculumLesson) => httpClient.put<TeacherCurriculumLesson>(`/teacher/curricula/${encodeURIComponent(curriculumId)}/lessons/${encodeURIComponent(lessonId)}`, payload),
  deleteLesson: (curriculumId: string, lessonId: string) => httpClient.delete<void>(`/teacher/curricula/${encodeURIComponent(curriculumId)}/lessons/${encodeURIComponent(lessonId)}`),
};
