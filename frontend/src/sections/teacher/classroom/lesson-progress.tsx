'use client';

import type { Classroom } from '@/api/types';
import { useSyllabus, useSyllabusProgress } from '@/shared/academic-planning/queries';
import { ProgressForm } from '@/shared/academic-planning/syllabus/progress-form';

interface LessonProgressProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classroom: Classroom;
  curriculumId: string;
  /** The lesson may already be in the number of lessons taught. Then none is added. */
  counted: boolean;
}

/**
 * The same form the syllabus page has, filled in with what the lesson record says. Nothing is
 * changed until the teacher saves it.
 */
export function LessonProgress({
  open,
  onOpenChange,
  classroom: { lesson, record, syllabus },
  curriculumId,
  counted,
}: LessonProgressProps) {
  const whole = useSyllabus(curriculumId).data;
  const all = useSyllabusProgress(curriculumId, lesson.section.id).data;
  const asked = record?.chapter?.id ?? syllabus?.current?.chapter.id ?? syllabus?.next?.chapter.id;
  const chapter = whole?.chapters.find((item) => item.id === asked);
  const progress = all?.chapters.find((item) => item.chapterId === asked);
  if (!chapter || !progress) return null;
  const topics = record?.chapter?.id === chapter.id ? record.topics.map((topic) => topic.id) : [];
  return (
    <ProgressForm
      open={open}
      onOpenChange={onOpenChange}
      curriculumId={curriculumId}
      sectionId={lesson.section.id}
      chapter={chapter}
      progress={progress}
      suggested={{
        status: progress.status === 'not_started' ? 'in_progress' : progress.status,
        topicIds: [...new Set([...progress.topicIds, ...topics])],
        lessonsTaught: progress.lessonsTaught + (counted ? 0 : 1),
      }}
    />
  );
}
