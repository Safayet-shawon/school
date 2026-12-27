import type {
  HomeworkFollowUp,
  HomeworkFollowUpSummary,
  HomeworkState,
  Session,
} from '@/api/types';
import { today } from '../clock';
import { yearClosed } from './links';
import { actorName } from './names';
import { rosterOn, studentRef } from './registers';
import { reachesCourse, sectionBy } from './schedule';
import type { Dataset, HomeworkRow } from './types';

type Work = Pick<HomeworkRow, 'id' | 'sectionId' | 'subjectId' | 'assignedOn' | 'dueOn' | 'status'>;

export const followUpOf = (data: Dataset, homeworkId: string) =>
  data.followUps.find((row) => row.homeworkId === homeworkId);

/**
 * The students a piece of work was for: the section on the day it was due, or today while that
 * day is still to come. A mark that was saved keeps its student, also after they moved away.
 */
export function workRoster(data: Dataset, work: Work) {
  const day = work.dueOn < today() ? work.dueOn : today();
  const rolls = new Map(
    rosterOn(data, work.sectionId, day).map((row) => [row.studentId, row.roll]),
  );
  for (const { studentId } of followUpOf(data, work.id)?.marks ?? []) {
    if (rolls.has(studentId)) continue;
    const seat = data.enrollments
      .filter((row) => row.studentId === studentId && row.sectionId === work.sectionId)
      .at(-1);
    if (seat) rolls.set(studentId, seat.roll);
  }
  return [...rolls].map(([studentId, roll]) => ({ studentId, roll }));
}

const marksOf = (data: Dataset, work: Work) => {
  const saved = new Map(followUpOf(data, work.id)?.marks.map((item) => [item.studentId, item]));
  return workRoster(data, work).map(({ studentId, roll }) => ({
    studentId,
    roll,
    mark: saved.get(studentId)?.mark ?? ('pending' as const),
    note: saved.get(studentId)?.note ?? '',
  }));
};

function stateOfWork(data: Dataset, work: Work, marks: ReturnType<typeof marksOf>): HomeworkState {
  if (followUpOf(data, work.id)?.reviewed) return 'reviewed';
  if (marks.length > 0 && marks.every((item) => item.mark !== 'pending')) return 'recorded';
  return work.dueOn <= today() ? 'pending' : 'assigned';
}

/** Marks are for whoever teaches the subject. Others who see the work see only the numbers. */
export const mayFollowUp = (data: Dataset, session: Session, work: Work) =>
  work.status === 'published' &&
  work.assignedOn <= today() &&
  reachesCourse(session, 'planning.manage', sectionBy(data, work.sectionId), work.subjectId) &&
  !yearClosed(data, sectionBy(data, work.sectionId)!.yearId);

/** Only work the students can see has anything to follow up. */
export function followUpSummary(
  data: Dataset,
  session: Session,
  work: Work,
): HomeworkFollowUpSummary | null {
  if (work.status !== 'published') return null;
  const marks = marksOf(data, work);
  const state = stateOfWork(data, work, marks);
  return {
    state,
    overdue: state === 'pending' && work.dueOn < today(),
    done: marks.filter((item) => item.mark === 'done').length,
    marked: marks.filter((item) => item.mark !== 'pending').length,
    total: marks.length,
    mayFollowUp: mayFollowUp(data, session, work),
  };
}

export function followUpView(data: Dataset, work: Work): HomeworkFollowUp {
  const saved = followUpOf(data, work.id);
  const marks = marksOf(data, work);
  return {
    homeworkId: work.id,
    version: saved?.version ?? 0,
    state: stateOfWork(data, work, marks),
    reviewed: saved?.reviewed ?? false,
    savedBy: saved ? actorName(data, saved.savedById) : null,
    savedAt: saved?.savedAt ?? null,
    students: marks.map(({ studentId, roll, mark, note }) => ({
      student: studentRef(data, studentId, roll),
      mark,
      note,
    })),
  };
}
