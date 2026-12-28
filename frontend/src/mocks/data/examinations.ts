import type {
  ExamConfig,
  ExamConflict,
  ExamDetail,
  ExamHistoryEntry,
  ExamPolicy,
  ExamScheduleItem,
  ExamSessionInput,
  ExamStage,
  ExamSubjectInput,
  ExamSummary,
  LocalizedText,
  NamedRef,
  Permission,
  RegisterCounts,
  Session,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { timesOverlap } from '@/shared/school-time';
import { clock, today } from '../clock';
import type { Fields } from '../rules/academics';
import type { ExamEventRow, ExamRow, MarksRegisterRow } from './exam-types';
import { yearClosed } from './links';
import { actorName, nameOfId, plain } from './names';
import { currentPolicy } from './policies';
import { rosterOn } from './registers';
import {
  calendarOn,
  reachesCourse,
  roomRef,
  sectionBy,
  sectionRef,
  subjectRef,
  type PlanningPermission,
} from './schedule';
import { classRef } from './students';
import type { Dataset } from './types';

const nextId = (data: Dataset, prefix: string) => `${prefix}_new_${(data.created += 1)}`;

/* ---------------------------------------------------------------- History */

export const addExamEvent = (
  data: Dataset,
  session: Pick<Session, 'user'>,
  events: ExamEventRow[],
  kind: string,
  reason = '',
) => events.push({ id: nextId(data, 'exh'), at: clock.now, byId: session.user.id, kind, reason });

export const historyOf = (data: Dataset, events: readonly ExamEventRow[]): ExamHistoryEntry[] =>
  [...events].reverse().map(({ byId, ...event }) => ({ ...event, by: actorName(data, byId) }));

/** Says that something waits. Never a mark, a name of a child or a word of a question. */
export function tellAbout(
  data: Dataset,
  title: LocalizedText,
  to: Dataset['notifications'][number]['to'],
  target: Dataset['notifications'][number]['target'],
) {
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'examination',
    title,
    at: clock.now,
    target,
    to,
  });
}

/* ----------------------------------------------------------------- Policy */

/** The rules an examination is calculated with. It keeps its revision whatever is saved later. */
export function examPolicy(
  data: Dataset,
  { gradingRevision, templateId }: Pick<ExamConfig, 'gradingRevision' | 'templateId'>,
): ExamPolicy | null {
  const row = data.policies.grading.find((item) => item.revision === gradingRevision);
  const template = row?.grading?.templates.find((item) => item.id === templateId);
  const rules = row?.grading?.examinations;
  return template && rules
    ? { revision: gradingRevision, sample: row!.demonstration, template, rules }
    : null;
}

/* ------------------------------------------------------------------ Reach */

export const examBy = (data: Dataset, id: string) => data.exams.find((row) => row.id === id);
export const subjectOf = (row: Pick<ExamRow, 'config'>, id: string) =>
  row.config.subjects.find((item) => item.id === id);
export const publishedSchedule = (row: ExamRow) => row.schedules.at(-1) ?? null;
export const sessionOfExam = (row: ExamRow, sessionId: string) =>
  publishedSchedule(row)?.sessions.find((item) => item.id === sessionId);

/** Whether a permission reaches one section of an examination, in one of its subjects. */
export const reachesExam = (
  data: Dataset,
  session: Session,
  permission: PlanningPermission,
  row: Pick<ExamRow, 'config'>,
) =>
  canEverywhere(session, permission as Permission) ||
  row.config.subjects.some((subject) =>
    subject.sectionIds.some((id) =>
      reachesCourse(session, permission, sectionBy(data, id), subject.subjectId),
    ),
  );

/** Whoever prepares examinations sees drafts. Everybody else only what has been published. */
export const seesExam = (data: Dataset, session: Session, row: ExamRow) =>
  canEverywhere(session, 'exams.manage') ||
  (row.schedules.length > 0 && reachesExam(data, session, 'exams.view', row));

/* --------------------------------------------------------------- Students */

/** The day whose class list counts: the first session of the subject, or the first day. */
export function rosterDay(row: ExamRow, examSubjectId: string, sectionId: string) {
  const days = (publishedSchedule(row)?.sessions ?? [])
    .filter((item) => item.examSubjectId === examSubjectId && item.sectionIds.includes(sectionId))
    .map((item) => item.date)
    .sort();
  return days[0] ?? row.config.startsOn;
}

export const studentsOf = (
  data: Dataset,
  row: ExamRow,
  { examSubjectId, sectionId }: Pick<MarksRegisterRow, 'examSubjectId' | 'sectionId'>,
) =>
  rosterOn(data, sectionId, rosterDay(row, examSubjectId, sectionId)).map(
    ({ studentId, roll }) => ({ studentId, roll }),
  );

/** Everybody who sits one session, with the section they sit it for. */
export const studentsOfSession = (data: Dataset, item: ExamSessionInput) =>
  item.sectionIds.flatMap((sectionId) =>
    rosterOn(data, sectionId, item.date).map(({ studentId, roll }) => ({
      studentId,
      roll,
      sectionId,
    })),
  );

/* ------------------------------------------------------------------ State */

export const registersOf = (data: Dataset, examId: string) =>
  data.marksRegisters.filter((row) => row.examId === examId);

export function stageOf(data: Dataset, row: ExamRow): ExamStage {
  if (row.cancelled) return 'cancelled';
  if (row.results.length > 0) return 'published';
  if (row.schedules.length === 0) return 'draft';
  const states = registersOf(data, row.id).map((item) => item.state);
  const some = (...wanted: MarksRegisterRow['state'][]) =>
    states.some((state) => wanted.includes(state));
  if (today() < row.config.marksOpenOn && !some('draft', 'submitted', 'verified', 'approved')) {
    return 'scheduled';
  }
  if (some('not_started', 'draft')) return 'marks_entry';
  if (some('submitted')) return 'verification';
  return some('verified') ? 'approval' : 'ready';
}

const actions: Partial<Record<ExamStage, ExamSummary['nextAction']>> = {
  draft: 'publish_schedule',
  marks_entry: 'follow_marks',
  verification: 'verify_marks',
  approval: 'approve_marks',
  ready: 'publish_results',
};

function countsOf(row: ExamRow, registers: readonly MarksRegisterRow[]): RegisterCounts {
  const of = (state: MarksRegisterRow['state']) =>
    registers.filter((item) => item.state === state).length;
  const published = row.results.length > 0;
  return {
    total: registers.length,
    notStarted: of('not_started'),
    draft: of('draft'),
    submitted: of('submitted'),
    verified: of('verified'),
    approved: published ? 0 : of('approved'),
    published: published ? registers.length : 0,
  };
}

const sameSessions = (a: readonly ExamSessionInput[], b: readonly ExamSessionInput[]) =>
  JSON.stringify(a) === JSON.stringify(b);

export function examSummary(data: Dataset, session: Session, row: ExamRow): ExamSummary {
  const { config } = row;
  const type = data.examTypes.find((item) => item.id === config.typeId)!;
  const manages = canEverywhere(session, 'exams.view');
  const registers = registersOf(data, row.id).filter(
    (item) =>
      manages ||
      reachesCourse(
        session,
        'exams.view',
        sectionBy(data, item.sectionId),
        subjectOf(row, item.examSubjectId)?.subjectId,
      ),
  );
  const stage = stageOf(data, row);
  const classIds = [...new Set(config.subjects.map((item) => item.classId))];
  const published = publishedSchedule(row);
  const term = config.termId;
  return {
    id: row.id,
    version: row.version,
    reference: row.reference,
    name: config.name,
    type: { id: type.id, name: type.name },
    category: type.category,
    year: { id: config.yearId, name: nameOfId(data, config.yearId) ?? plain('—') },
    term: term ? { id: term, name: nameOfId(data, term) ?? plain('—') } : null,
    stage,
    startsOn: config.startsOn,
    endsOn: config.endsOn,
    marksOpenOn: config.marksOpenOn,
    marksCloseOn: config.marksCloseOn,
    classes: classIds.map((id) => classRef(data, id)),
    sections: config.sectionIds.length,
    sessions: (published?.sessions ?? row.sessions).length,
    registers: countsOf(row, registers),
    scheduleVersion: published?.version ?? 0,
    scheduleChanged:
      canEverywhere(session, 'exams.manage') &&
      published !== null &&
      !sameSessions(published.sessions, row.sessions),
    resultVersion: row.results.at(-1)?.version ?? 0,
    nextAction: actions[stage] ?? null,
  };
}

/* --------------------------------------------------------------- Schedule */

export function scheduleItem(
  data: Dataset,
  row: ExamRow,
  item: ExamSessionInput,
): ExamScheduleItem {
  const subject = subjectOf(row, item.examSubjectId);
  return {
    exam: { id: row.id, name: row.config.name },
    sessionId: item.id,
    date: item.date,
    startsAt: item.startsAt,
    endsAt: item.endsAt,
    subject: subjectRef(data, subject?.subjectId ?? ''),
    class: classRef(data, subject?.classId ?? ''),
    components: (subject?.components ?? [])
      .filter((component) => item.componentIds.includes(component.id))
      .map((component) => component.name),
    sections: item.sectionIds.map((id) => sectionRef(data, id)),
    rooms: item.roomIds.map((id) => roomRef(data, id)!),
    published: publishedSchedule(row)?.sessions.some((other) => other.id === item.id) ?? false,
  };
}

export const bySessionTime = (
  a: Pick<ExamScheduleItem, 'date' | 'startsAt'>,
  b: Pick<ExamScheduleItem, 'date' | 'startsAt'>,
) => a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt);

const atOnce = (a: ExamSessionInput, b: ExamSessionInput) =>
  a.date === b.date && timesOverlap(a, b);
const shared = (a: readonly string[], b: readonly string[]) => a.filter((id) => b.includes(id));

/** Sessions of other examinations that other people already rely on. */
export const otherSessions = (data: Dataset, examId: string) =>
  data.exams
    .filter((row) => row.id !== examId && !row.cancelled)
    .flatMap((row) => publishedSchedule(row)?.sessions ?? []);

/** Everything that speaks against a schedule. Only what is "blocking" stops it. */
export function scheduleConflicts(
  data: Dataset,
  row: ExamRow,
  sessions: readonly ExamSessionInput[],
): ExamConflict[] {
  const found: ExamConflict[] = [];
  const add = (
    code: ExamConflict['code'],
    severity: ExamConflict['severity'],
    item: ExamSessionInput | null,
    about: LocalizedText | null = null,
    other: ExamSessionInput | null = null,
  ) =>
    found.push({
      code,
      severity,
      sessionId: item?.id ?? null,
      otherSessionId: other?.id ?? null,
      about,
    });
  const year = data.years.find((item) => item.id === row.config.yearId);
  const elsewhere = otherSessions(data, row.id);

  sessions.forEach((item, index) => {
    const subject = subjectOf(row, item.examSubjectId);
    const known = item.componentIds.every((id) =>
      subject?.components.some((component) => component.id === id),
    );
    if (!subject || !known) add('wrong_subject', 'blocking', item);
    for (const id of item.sectionIds) {
      if (!subject?.sectionIds.includes(id)) {
        add('wrong_section', 'blocking', item, sectionRef(data, id).name);
      }
    }
    if (item.startsAt >= item.endsAt) add('time_order', 'blocking', item);
    if (item.date < row.config.startsOn || item.date > row.config.endsOn) {
      add('outside_exam', 'blocking', item);
    }
    if (!year || item.date < year.startsOn || item.date > year.endsOn) {
      add('outside_year', 'blocking', item);
    }
    const { open, events } = calendarOn(data, item.date);
    if (!open) add('closed_day', 'blocking', item, events[0]?.title ?? null);

    const places = item.sectionIds.flatMap((id) => sectionBy(data, id) ?? []);
    const shiftIds = [...new Set(places.map((section) => section.shiftId))];
    if (shiftIds.length > 1) add('cross_shift', 'warning', item);
    for (const id of shiftIds) {
      const shift = data.shifts.find((one) => one.id === id)!;
      if (item.startsAt < shift.startsAt || item.endsAt > shift.endsAt) {
        add('outside_shift', 'warning', item, shift.name);
      }
    }

    if (item.roomIds.length === 0) add('no_room', 'warning', item);
    const rooms = item.roomIds.flatMap((id) => data.rooms.find((room) => room.id === id) ?? []);
    for (const id of item.roomIds) {
      const room = rooms.find((one) => one.id === id);
      const right =
        room?.status === 'active' &&
        room.availability === 'available' &&
        places.every((section) => section.campusId === room.campusId);
      if (!right) add('room_unavailable', 'blocking', item, roomRef(data, id)?.name ?? null);
    }
    const seats = rooms.reduce((sum, room) => sum + room.capacity, 0);
    if (rooms.length > 0 && seats < studentsOfSession(data, item).length) {
      add('room_too_small', 'warning', item);
    }

    for (const other of sessions.slice(index + 1)) {
      const sections = shared(item.sectionIds, other.sectionIds);
      const twice =
        item.examSubjectId === other.examSubjectId &&
        shared(item.componentIds, other.componentIds).length > 0;
      if (twice && sections.length > 0) {
        add('duplicate_session', 'blocking', item, sectionRef(data, sections[0]!).name, other);
      }
      if (!atOnce(item, other)) continue;
      for (const id of sections) {
        add('section_twice', 'blocking', item, sectionRef(data, id).name, other);
      }
      for (const id of shared(item.roomIds, other.roomIds)) {
        add('room_twice', 'blocking', item, roomRef(data, id)!.name, other);
      }
    }
    for (const other of elsewhere.filter((one) => atOnce(item, one))) {
      for (const id of shared(item.sectionIds, other.sectionIds)) {
        add('section_other_exam', 'blocking', item, sectionRef(data, id).name);
      }
      for (const id of shared(item.roomIds, other.roomIds)) {
        add('room_other_exam', 'blocking', item, roomRef(data, id)!.name);
      }
    }
  });

  for (const subject of row.config.subjects) {
    for (const sectionId of subject.sectionIds) {
      const own = sessions.filter(
        (item) => item.examSubjectId === subject.id && item.sectionIds.includes(sectionId),
      );
      const missing = subject.components.filter(
        (component) => !own.some((item) => item.componentIds.includes(component.id)),
      );
      if (missing.length === 0) continue;
      const [section, name] = [sectionRef(data, sectionId), subjectRef(data, subject.subjectId)];
      // A practical or an assignment may be marked without a session of its own.
      add('not_scheduled', own.length === 0 ? 'blocking' : 'warning', null, {
        en: `${name.name.en}, ${section.name.en}`,
        bn: `${name.name.bn}, ${section.name.bn}`,
      });
    }
  }
  return found;
}

/* ------------------------------------------------------------------ Setup */

/** Everything that is wrong with the setup of an examination, by field. */
export function configProblems(data: Dataset, config: ExamConfig, current?: ExamRow): Fields {
  const fields: Fields = {};
  const type = data.examTypes.find((item) => item.id === config.typeId);
  if (!type || (!type.active && current?.config.typeId !== type.id)) fields.typeId = 'unknown';
  const year = data.years.find((item) => item.id === config.yearId);
  if (!year) return { ...fields, yearId: 'unknown' };
  if (yearClosed(data, year.id)) return { ...fields, yearId: 'closed' };
  const term = data.terms.find((item) => item.id === config.termId);
  if (config.termId && term?.yearId !== year.id) fields.termId = 'other_year';
  const inYear = (day: string) => day >= year.startsOn && day <= year.endsOn;
  if (!inYear(config.startsOn)) fields.startsOn = 'outside_year';
  if (config.endsOn < config.startsOn) fields.endsOn = 'before_start';
  else if (!inYear(config.endsOn)) fields.endsOn = 'outside_year';
  Object.assign(fields, marksDateProblems(config));

  // The rules in force on the first day count, not whichever revision looks best.
  if (currentPolicy(data, 'grading', config.startsOn).revision !== config.gradingRevision) {
    fields.gradingRevision = 'not_in_force';
  }
  const policy = examPolicy(data, config);
  if (!policy) fields.templateId = 'unknown';

  config.sectionIds.forEach((id, index) => {
    const section = sectionBy(data, id);
    if (section?.yearId !== year.id || section.status !== 'active') {
      fields[`sectionIds.${index}`] = 'unknown';
    }
  });
  const ids = config.subjects.map((item) => item.id);
  const parts = config.subjects.flatMap((item) => item.components.map(({ id }) => id));
  if (new Set(ids).size < ids.length || new Set(parts).size < parts.length) {
    fields.subjects = 'twice';
  }
  const used = new Set<string>();
  config.subjects.forEach((subject, index) => {
    const at = `subjects.${index}`;
    Object.assign(fields, componentProblems(subject, at, policy));
    const taught = data.mappings.filter(
      (item) =>
        item.status === 'active' &&
        item.yearId === year.id &&
        item.classId === subject.classId &&
        item.subjectId === subject.subjectId,
    );
    for (const id of subject.sectionIds) {
      const section = sectionBy(data, id);
      const right =
        section?.classId === subject.classId &&
        config.sectionIds.includes(id) &&
        taught.some((item) => mappingReaches(item, section));
      const key = `${id} ${subject.subjectId}`;
      if (!right) fields[`${at}.sectionIds`] = 'not_taught';
      else if (used.has(key)) fields[`${at}.sectionIds`] = 'twice';
      used.add(key);
    }
  });
  const examined = new Set(config.subjects.flatMap((item) => item.sectionIds));
  if (config.sectionIds.some((id) => !examined.has(id)) && !fields.sectionIds) {
    fields.sectionIds = 'without_subject';
  }
  return fields;
}

/** A subject plan is for a whole class, for groups of it, or for named sections. */
export const mappingReaches = (
  item: Pick<Dataset['mappings'][number], 'groupIds' | 'sectionIds'>,
  section: Dataset['sections'][number],
) =>
  (item.groupIds.length === 0 ||
    (section.groupId !== null && item.groupIds.includes(section.groupId))) &&
  (item.sectionIds.length === 0 || item.sectionIds.includes(section.id));

export function marksDateProblems(
  config: Pick<ExamConfig, 'startsOn' | 'marksOpenOn' | 'marksCloseOn'>,
): Fields {
  if (config.marksOpenOn < config.startsOn) return { marksOpenOn: 'before_exam' };
  return config.marksCloseOn < config.marksOpenOn ? { marksCloseOn: 'before_start' } : {};
}

function componentProblems(
  subject: ExamSubjectInput,
  at: string,
  policy: ExamPolicy | null,
): Fields {
  const fields: Fields = {};
  subject.components.forEach((component, index) => {
    if (component.passMarks !== null && component.passMarks > component.maxMarks) {
      fields[`${at}.components.${index}.passMarks`] = 'above_max';
    }
  });
  const weights = subject.components.reduce((sum, item) => sum + item.weight, 0);
  if (subject.combine === 'weights' && weights !== 100) fields[`${at}.components`] = 'weights';
  // Below the general pass mark a "passed" subject would still get the failing grade.
  if (subject.passPercent !== null && policy && subject.passPercent < policy.template.passPercent) {
    fields[`${at}.passPercent`] = 'below_general';
  }
  return fields;
}

/** Whoever teaches a subject in a section, as the subject plan says. */
export const teacherOf = (data: Dataset, sectionId: string, subjectId: string) => {
  const section = sectionBy(data, sectionId)!;
  return (
    data.mappings
      .filter(
        (item) =>
          item.status === 'active' &&
          item.yearId === section.yearId &&
          item.classId === section.classId &&
          item.subjectId === subjectId,
      )
      .flatMap((item) => item.teachers)
      .find((item) => item.sectionId === sectionId)?.teacherId ?? null
  );
};

/** One register for every section and subject, from the first published schedule on. */
export function openRegisters(data: Dataset, row: ExamRow) {
  for (const subject of row.config.subjects) {
    for (const sectionId of subject.sectionIds) {
      const id = `mrk_${row.id}_${subject.id}_${sectionId}`;
      if (data.marksRegisters.some((item) => item.id === id)) continue;
      data.marksRegisters.push({
        id,
        version: 1,
        examId: row.id,
        examSubjectId: subject.id,
        sectionId,
        teacherId: teacherOf(data, sectionId, subject.subjectId),
        state: 'not_started',
        draft: [],
        submissions: [],
        adjustments: [],
        verifiedById: null,
        approvals: [],
        returned: null,
        events: [],
      });
    }
  }
}

/* ----------------------------------------------------------------- Detail */

export function examDetail(data: Dataset, session: Session, row: ExamRow): ExamDetail {
  const summary = examSummary(data, session, row);
  const manages = canEverywhere(session, 'exams.manage');
  const { config } = row;
  const open = !row.cancelled && !yearClosed(data, config.yearId);
  const before = open && row.results.length === 0;
  const names = new Map<string, NamedRef>();
  const name = (item: NamedRef | null) => item && names.set(item.id, item);
  for (const id of config.sectionIds) name(sectionRef(data, id));
  for (const subject of config.subjects) {
    name(subjectRef(data, subject.subjectId));
    name(classRef(data, subject.classId));
  }
  const everySession = [...row.sessions, ...row.schedules.flatMap((item) => item.sessions)];
  for (const id of everySession.flatMap((item) => item.roomIds)) name(roomRef(data, id));
  const sessions = manages ? row.sessions : (publishedSchedule(row)?.sessions ?? []);
  return {
    summary,
    config,
    policy: examPolicy(data, config)!,
    names: [...names.values()],
    sessions,
    conflicts: manages && before ? scheduleConflicts(data, row, row.sessions) : [],
    scheduleVersions: [...row.schedules].reverse().map(({ byId, ...version }) => ({
      ...version,
      by: actorName(data, byId),
    })),
    history: manages ? historyOf(data, row.events) : [],
    may: {
      configure: manages && before && row.schedules.length === 0,
      changeDates: manages && before && row.schedules.length > 0,
      schedule: manages && before,
      publishSchedule: canEverywhere(session, 'exams.publish') && before,
      cancel: manages && before,
    },
  };
}
