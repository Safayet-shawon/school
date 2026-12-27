import type {
  PeriodTemplate,
  ScheduleConflict,
  Session,
  Timetable,
  TimetableAction,
  TimetableSummary,
} from '@/api/types';
import { today } from '../clock';
import {
  coursesOf,
  findConflicts,
  isHistory,
  ownWindow,
  type Candidate,
  type FoundConflict,
  type Window,
} from '../rules/scheduling';
import { yearClosed } from './links';
import { actorName } from './names';
import {
  personRef,
  reachesCourse,
  sectionBy,
  sectionRef,
  seesDrafts,
  spanOf,
  stateOf,
  subjectRef,
  templateBy,
} from './schedule';
import type { Dataset, PeriodTemplateRow, TimetableRow } from './types';

/** A published routine is for everyone who may see the section. Anything else only for its makers. */
export function seesTimetable(data: Dataset, session: Session, row: TimetableRow) {
  const section = sectionBy(data, row.sectionId);
  if (seesDrafts(session, section)) return true;
  return row.status === 'published' && reachesCourse(session, 'timetables.view', section);
}

/** Whether a lesson of another section may be named to this caller. */
const seesLesson = (data: Dataset, session: Session, sectionId: string, subjectId: string) => {
  const section = sectionBy(data, sectionId);
  return (
    seesDrafts(session, section) || reachesCourse(session, 'timetables.view', section, subjectId)
  );
};

/**
 * Conflicts as this caller may read them. A clash with something outside their part of
 * the school still blocks, or they could publish it. It is only said that the teacher or
 * the room is taken at that time. A plan they may not see is not mentioned at all.
 */
export function conflictViews(
  data: Dataset,
  session: Session,
  found: readonly FoundConflict[],
): ScheduleConflict[] {
  const used = new Map<string, number>();
  return found.flatMap(({ other, subjectId, ...rest }) => {
    const open = other && seesLesson(data, session, other.sectionId, other.subjectId);
    if (other?.draft && !seesDrafts(session, sectionBy(data, other.sectionId))) return [];
    const key = [rest.code, ...rest.entryIds, rest.weekday, rest.startsAt, subjectId]
      .filter((part) => part !== null)
      .join('.');
    const count = (used.get(key) ?? 0) + 1;
    used.set(key, count);
    return {
      ...rest,
      id: count > 1 ? `${key}.${count}` : key,
      subject: subjectId ? subjectRef(data, subjectId).name : null,
      other: open
        ? {
            timetableId: other.timetableId,
            section: sectionRef(data, other.sectionId).name,
            subject: subjectRef(data, other.subjectId).name,
          }
        : null,
    };
  });
}

export const checkFor = (
  data: Dataset,
  session: Session,
  own: Candidate,
  window: Window,
): ScheduleConflict[] =>
  conflictViews(
    data,
    session,
    findConflicts(data, own, {
      window,
      counts: (sectionId, subjectId) => seesLesson(data, session, sectionId, subjectId),
    }),
  );

export const countOf = (conflicts: readonly { severity: string }[], severity: string) =>
  conflicts.filter((item) => item.severity === severity).length;

/** What is wrong with a saved version today. History and other people's routines have nothing. */
function conflictsOf(data: Dataset, session: Session, row: TimetableRow) {
  if (isHistory(data, row) || !seesDrafts(session, sectionBy(data, row.sectionId))) return [];
  return checkFor(data, session, row, ownWindow(data, row, today()));
}

export function templateView(
  data: Dataset,
  session: Session,
  row: PeriodTemplateRow,
): PeriodTemplate {
  const using = data.timetables.filter((item) => item.templateId === row.id);
  return {
    ...row,
    uses: using.filter((item) => seesTimetable(data, session, item)).length,
    locked: yearClosed(data, row.yearId) || using.some((item) => item.status === 'published'),
  };
}

export function timetableSummary(
  data: Dataset,
  session: Session,
  row: TimetableRow,
  conflicts = conflictsOf(data, session, row),
): TimetableSummary {
  const section = sectionBy(data, row.sectionId)!;
  return {
    id: row.id,
    version: row.version,
    revision: row.revision,
    status: row.status,
    state: stateOf(data, row),
    section: sectionRef(data, row.sectionId),
    yearId: section.yearId,
    classId: section.classId,
    shiftId: section.shiftId,
    campusId: section.campusId,
    templateId: row.templateId,
    effectiveFrom: row.effectiveFrom,
    effectiveTo: row.status === 'published' ? spanOf(data, row).to : null,
    lessons: row.entries.length,
    blocking: countOf(conflicts, 'blocking'),
    warnings: countOf(conflicts, 'warning'),
    updatedAt: row.updatedAt,
  };
}

/** The version someone is still working on. A section has at most one. */
export const openDraft = (data: Dataset, sectionId: string) =>
  data.timetables.find(
    (row) => row.sectionId === sectionId && (row.status === 'draft' || row.status === 'reviewed'),
  );

export function timetableActions(
  data: Dataset,
  session: Session,
  row: TimetableRow,
): TimetableAction[] {
  const section = sectionBy(data, row.sectionId)!;
  if (yearClosed(data, section.yearId)) return [];
  const { requireReview, separateReviewer } = data.scheduling;
  const makes = reachesCourse(session, 'timetables.manage', section);
  const publishes = reachesCourse(session, 'timetables.publish', section);
  const actions: TimetableAction[] = [];
  if (row.status === 'draft') {
    if (makes) actions.push('edit');
    if (publishes) {
      if (!requireReview) actions.push('publish');
      else if (!separateReviewer || row.changedById !== session.user.id) actions.push('approve');
    }
    if (makes) actions.push('discard');
  } else if (row.status === 'reviewed') {
    if (publishes) actions.push('publish', 'return');
  } else {
    if (stateOf(data, row) === 'upcoming' && publishes) actions.push('withdraw');
    if (makes && !openDraft(data, row.sectionId)) actions.push('revise');
  }
  return actions;
}

export function timetableView(data: Dataset, session: Session, row: TimetableRow): Timetable {
  const conflicts = conflictsOf(data, session, row);
  const section = sectionBy(data, row.sectionId)!;
  return {
    ...timetableSummary(data, session, row, conflicts),
    entries: row.entries,
    template: templateView(data, session, templateBy(data, row.templateId)!),
    subjects: coursesOf(data, row.sectionId).map((course) => ({
      subject: subjectRef(data, course.subjectId),
      teacher: course.teacherIds[0] ? personRef(data, course.teacherIds[0]) : null,
      requiredPeriods: course.requiredPeriods,
      recommendedPeriods: course.recommendedPeriods,
    })),
    homeRoomId: section.roomId,
    conflicts,
    events: row.events.map(({ actorId, ...event }) => ({
      ...event,
      actor: actorName(data, actorId),
    })),
    actions: timetableActions(data, session, row),
    versions: data.timetables
      .filter((item) => item.sectionId === row.sectionId && seesTimetable(data, session, item))
      .sort((a, b) => b.revision - a.revision)
      .map((item) => ({
        id: item.id,
        revision: item.revision,
        state: stateOf(data, item),
        effectiveFrom: item.effectiveFrom,
        effectiveTo: item.status === 'published' ? spanOf(data, item).to : null,
      })),
  };
}
