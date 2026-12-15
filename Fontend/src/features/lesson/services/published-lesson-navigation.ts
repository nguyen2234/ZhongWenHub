import type { CurriculumTopicData } from '../../learning-path/services/published-curriculum.service';

/** Adjacent lessons must come from the published curriculum returned by the server. */
export function getPublishedLessonNeighbors(topics: CurriculumTopicData[], lessonId: string) {
  const lessons = topics.flatMap((topic) => [...topic.lessons].sort((a, b) => a.lessonNumber - b.lessonNumber));
  const normalized = lessonId.toLowerCase();
  const index = lessons.findIndex((lesson) => (lesson.dbId || lesson.id).toLowerCase() === normalized || lesson.id.toLowerCase() === normalized);
  const idAt = (position: number) => lessons[position]?.dbId || lessons[position]?.id || null;
  const nextLesson = index >= 0 ? lessons[index + 1] : undefined;
  return {
    found: index >= 0,
    previous: index > 0 ? idAt(index - 1) : null,
    next: nextLesson ? idAt(index + 1) : null,
    nextLessonNumber: nextLesson?.lessonNumber ?? null,
  };
}
