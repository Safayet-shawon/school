import type {
  ClearanceReview,
  ClearanceState,
  DisciplineCategory,
  DisciplineReport,
  Session,
} from '@/api/types';
import { addDays, weekdayOf } from '@/shared/school-time';
import {
  actsAs,
  contactState,
  isActive,
  mayOverride,
  rulesOn,
  taskState,
  warningOf,
  wordsOf,
} from './discipline';
import { yearClosed } from './links';
import { actorName } from './names';
import { studentRef } from './registers';
import { reachesCourse, sectionBy, sectionRef } from './schedule';
import { mainEnrollment } from './students';
import type { ClearanceRow, Dataset, DisciplineCaseRow } from './types';

/* ---------------------------------------------------------------- Reports */

/** Whether a case was open at the end of a day, read from its history and not from today. */
function openAtEndOf(row: DisciplineCaseRow, day: string) {
  if (row.incident.reportedAt.slice(0, 10) > day) return false;
  const last = row.events
    .filter(
      (event) => ['resolved', 'reopened'].includes(event.kind) && event.at.slice(0, 10) <= day,
    )
    .at(-1);
  return last?.kind !== 'resolved';
}

/**
 * Every figure counts records of the period: an incident on its own date, everything else on the
 * day it was written down. What is waiting is asked as of today, because only today can answer it.
 */
export function disciplineReport(
  data: Dataset,
  rows: readonly DisciplineCaseRow[],
  { from, to }: { from: string; to: string },
): DisciplineReport {
  const inside = (at: string | null) =>
    at !== null && at.slice(0, 10) >= from && at.slice(0, 10) <= to;
  const incidents = rows.filter((row) => inside(row.incident.occurredOn));
  const resolutions = (list: readonly DisciplineCaseRow[]) =>
    list.flatMap((row) => row.resolutions.filter((item) => inside(item.at)));
  const tasks = rows.flatMap((row) =>
    row.tasks
      .filter((task) => inside(task.assignedAt))
      .map((task) => ({ task, state: taskState(data, row, task) })),
  );
  const tasksIn = (state: string) => tasks.filter((item) => item.state === state).length;
  const completed = tasksIn('verified_completed');
  const incomplete = tasksIn('verified_incomplete');
  const meetings = rows.flatMap((row) => row.meetings.filter((item) => inside(item.requestedAt)));
  const contacts = rows.flatMap((row) =>
    row.contacts.filter((item) => inside(item.sentAt)).map(contactState),
  );
  const support = rows.flatMap((row) =>
    row.interventions.filter((item) => inside(item.startedAt)).map((item) => item.outcome),
  );
  const count = <T>(list: readonly T[], value: T) => list.filter((item) => item === value).length;
  const categories = new Map<DisciplineCategory, number>();
  for (const row of incidents) {
    const { category } = wordsOf(row);
    categories.set(category, (categories.get(category) ?? 0) + 1);
  }

  const weeks: DisciplineReport['weeks'] = [];
  const first = (weekdayOf(from) - data.settings.preferences.weekStartsOn + 7) % 7;
  for (let start = addDays(from, -first); start <= to; start = addDays(start, 7)) {
    const week = {
      from: start < from ? from : start,
      to: addDays(start, 6) > to ? to : addDays(start, 6),
    };
    const within = (day: string) => day >= week.from && day <= week.to;
    weeks.push({
      ...week,
      incidents: incidents.filter((row) => within(row.incident.occurredOn)).length,
      resolved: resolutions(rows).filter((item) => within(item.at.slice(0, 10))).length,
    });
  }

  const sectionIds = [...new Set(rows.map((row) => row.sectionId))];
  return {
    from,
    to,
    incidents: incidents.length,
    open: rows.filter((row) => openAtEndOf(row, to)).length,
    resolved: resolutions(rows).length,
    tasks: {
      assigned: tasks.length,
      completed,
      incomplete,
      pending: tasksIn('awaiting_review'),
      cancelled: tasksIn('cancelled'),
    },
    completionPercent:
      completed + incomplete === 0
        ? null
        : Math.round((completed * 100) / (completed + incomplete)),
    escalations: [2, 3, 4].map((level) => ({
      level,
      count: rows.flatMap((row) =>
        row.events.filter(
          (event) => event.kind === 'escalated' && event.level === level && inside(event.at),
        ),
      ).length,
    })),
    meetings: {
      requested: meetings.length,
      completed: count(
        meetings.map((item) => item.status),
        'completed',
      ),
      notAttended: count(
        meetings.map((item) => item.status),
        'not_attended',
      ),
      cancelled: count(
        meetings.map((item) => item.status),
        'cancelled',
      ),
    },
    contacts: {
      sent: contacts.length,
      acknowledged: count(contacts, 'acknowledged'),
      waiting: count(contacts, 'waiting'),
      noAnswer: count(contacts, 'no_answer'),
    },
    interventions: {
      started: support.length,
      ongoing: count(support, 'ongoing'),
      improved: count(support, 'improved'),
      partlyImproved: count(support, 'partly_improved'),
      notImproved: count(support, 'not_improved'),
    },
    categories: [...categories].map(([category, number]) => ({ category, count: number })),
    weeks,
    sections: sectionIds
      .map((id) => {
        const own = rows.filter((row) => row.sectionId === id);
        return {
          section: sectionRef(data, id),
          incidents: own.filter((row) => inside(row.incident.occurredOn)).length,
          open: own.filter((row) => openAtEndOf(row, to)).length,
          resolved: resolutions(own).length,
        };
      })
      // By name, never by number: this is no ranking of classes.
      .filter((item) => item.incidents + item.open + item.resolved > 0)
      .sort((a, b) => a.section.name.en.localeCompare(b.section.name.en, 'en', { numeric: true })),
  };
}

/* -------------------------------------------------------------- Clearance */

const casesOf = (data: Dataset, studentId: string) =>
  data.disciplineCases.filter((row) => row.studentId === studentId);

/** Names the active cases with their levels. A decision holds for exactly these. */
export function basisOf(data: Dataset, studentId: string) {
  const { warnings } = rulesOn(data);
  if (!warnings) return '';
  return casesOf(data, studentId)
    .filter((row) => isActive(row, warnings))
    .map((row) => `${row.id}:${row.level}`)
    .sort()
    .join(' ');
}

export const placeOfClearance = (data: Dataset, studentId: string) => {
  const main = mainEnrollment(data, studentId);
  return main && sectionBy(data, main.sectionId);
};

export const reachesClearance = (data: Dataset, session: Session, studentId: string) =>
  reachesCourse(session, 'discipline.clearance', placeOfClearance(data, studentId) ?? undefined);

/**
 * Whether a student is cleared. An active warning only ever asks for a review. A restriction exists
 * when an authorized person decided it, and only as long as an approved policy allows one: the
 * example rules of the demo never do.
 *
 * A review and a decision hold for the cases they were made for. Once these change, a review or a
 * restriction asks for a person again, whichever way they changed: it is never carried over to new
 * cases, and never lifted without anybody looking. What was decided stays in the history.
 */
export function clearanceState(
  data: Dataset,
  studentId: string,
  row: ClearanceRow | undefined,
): ClearanceState {
  const { warnings, sample } = rulesOn(data);
  const last = row?.events.at(-1)?.kind;
  const changed = row?.basis !== basisOf(data, studentId);
  if (last === 'review_started') return changed ? 'review_required' : 'decision_pending';
  if (last === 'restricted') {
    const holds = !changed && warnings?.allowRestriction && !sample;
    return holds ? 'restricted' : 'review_required';
  }
  const { level } = warningOf(casesOf(data, studentId), data);
  const asks = warnings !== null && level >= warnings.clearanceFromLevel;
  if (asks && changed) return 'review_required';
  return last === 'overridden' ? 'cleared_by_override' : 'clear';
}

export function clearanceView(data: Dataset, session: Session, studentId: string): ClearanceReview {
  const row = data.clearances.find((item) => item.studentId === studentId);
  const main = mainEnrollment(data, studentId)!;
  const { warnings, revision, sample } = rulesOn(data);
  const warning = warningOf(casesOf(data, studentId), data);
  const state = clearanceState(data, studentId, row);
  const course = { sectionId: main.sectionId, subjectId: null };
  const open = warnings !== null && !yearClosed(data, sectionBy(data, main.sectionId)!.yearId);
  const decides =
    open &&
    reachesClearance(data, session, studentId) &&
    actsAs(data, session, warnings.clearanceBy, course);
  return {
    version: row?.version ?? 0,
    student: studentRef(data, studentId, main.roll),
    section: sectionRef(data, main.sectionId),
    state,
    level: warning.level,
    activeCases: warning.activeCases,
    policyRevision: revision,
    history: (row?.events ?? []).map(({ byId, ...event }) => ({
      ...event,
      by: actorName(data, byId),
    })),
    may: {
      review: open && state === 'review_required' && reachesClearance(data, session, studentId),
      clear: decides && (state === 'decision_pending' || state === 'restricted'),
      restrict: decides && state === 'decision_pending' && warnings.allowRestriction && !sample,
      override:
        open &&
        state !== 'clear' &&
        state !== 'cleared_by_override' &&
        mayOverride(data, session, course, warnings),
    },
  };
}

/** Students a person has to look at, or already did. Nobody else is on this list. */
export const clearanceStudents = (data: Dataset) => {
  const { warnings } = rulesOn(data);
  const ids = new Set(data.clearances.map((row) => row.studentId));
  for (const { studentId } of data.disciplineCases) {
    if (
      warnings &&
      warningOf(casesOf(data, studentId), data).level >= warnings.clearanceFromLevel
    ) {
      ids.add(studentId);
    }
  }
  return [...ids];
};
