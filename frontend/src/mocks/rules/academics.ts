import type { AcademicData, Dataset, Saved } from '../data/types';
import type {
  AcademicSessionInput,
  AcademicYearInput,
  AttendanceSession,
  CalendarEventInput,
  CampusInput,
  ClassGroupInput,
  ClassLevelInput,
  LocalizedText,
  RollScope,
  RoomInput,
  SectionInput,
  ShiftInput,
  SubjectInput,
  SubjectMappingInput,
  TermInput,
} from '@/api/types';
import { isCalendarDay } from '@/shared/calendar-day';

export type Fields = Record<string, string>;

type Place = Pick<SectionInput, 'yearId' | 'classId' | 'shiftId' | 'campusId'> & { id: string };

/** Whether two sections share a set of rolls, by the rule the school has chosen. */
export function sharesRolls(scope: RollScope, a: Place, b: Place): boolean {
  if (scope === 'section') return a.id === b.id;
  return (
    a.yearId === b.yearId &&
    a.classId === b.classId &&
    a.campusId === b.campusId &&
    (scope === 'class' || a.shiftId === b.shiftId)
  );
}

/** Checks one record against the others. Answers with a short code for each wrong field. */
type Check<Input> = (data: Dataset, input: Input, currentId: string | null) => Fields;

const active = { status: 'active' };
const isActive = (row: { status: string } | undefined) => row?.status === active.status;
const byId = <T extends { id: string }>(rows: readonly T[], id: string | null) =>
  rows.find((row) => row.id === id);

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const isTime = (value: unknown) =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const isWhole = (value: unknown, low: number, high: number) =>
  Number.isInteger(value) && (value as number) >= low && (value as number) <= high;

export function checkText(fields: Fields, key: string, value: LocalizedText | undefined) {
  if (!value?.en?.trim() || !value.bn?.trim()) fields[key] = 'required';
  else if (value.en.length > 120 || value.bn.length > 120) fields[key] = 'too_long';
}

export function checkCode(fields: Fields, key: string, value: string | undefined) {
  if (!value?.trim()) fields[key] = 'required';
  else if (!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._/-]{0,19}$/u.test(value.trim())) {
    fields[key] = 'code_format';
  }
}

interface Named {
  id: string;
  name: LocalizedText;
  code: string;
}

/** The name in either language and the code must each be new among the neighbours. */
function checkNamed(
  input: { name: LocalizedText; code: string },
  neighbours: readonly Named[],
  currentId: string | null,
): Fields {
  const fields: Fields = {};
  checkText(fields, 'name', input.name);
  checkCode(fields, 'code', input.code);
  const others = neighbours.filter((row) => row.id !== currentId);
  if (
    !fields.name &&
    others.some((row) => same(row.name.en, input.name.en) || same(row.name.bn, input.name.bn))
  ) {
    fields.name = 'duplicate';
  }
  if (!fields.code && others.some((row) => same(row.code, input.code))) fields.code = 'duplicate';
  return fields;
}

function checkRange(fields: Fields, { startsOn, endsOn }: Span) {
  if (!isCalendarDay(startsOn)) fields.startsOn = 'required';
  if (!isCalendarDay(endsOn)) fields.endsOn = 'required';
  else if (!fields.startsOn && endsOn < startsOn) fields.endsOn = 'range';
  return !fields.startsOn && !fields.endsOn;
}

const overlaps = (a: Span, b: Span) => a.startsOn <= b.endsOn && b.startsOn <= a.endsOn;

type Span = { startsOn: string; endsOn: string };

const within = (inner: Span, outer: Span) =>
  inner.startsOn >= outer.startsOn && inner.endsOn <= outer.endsOn;

/** A higher secondary session may end after the year it begins in. */
const beginsIn = (inner: Span, outer: Span) =>
  inner.startsOn >= outer.startsOn && inner.startsOn <= outer.endsOn;

/** The year must exist and still be open for changes. */
function checkYear(data: Dataset, fields: Fields, yearId: string) {
  const year = byId(data.years, yearId);
  if (!year) fields.yearId = 'required';
  else if (year.status === 'completed' || year.status === 'archived') fields.yearId = 'closed';
  return year;
}

const campus: Check<CampusInput> = (data, input, id) => {
  const fields = checkNamed(input, data.campuses, id);
  checkText(fields, 'address', input.address);
  return fields;
};

const year: Check<AcademicYearInput> = (data, input, id) => {
  const fields = checkNamed(input, data.years, id);
  if (!checkRange(fields, input)) return fields;
  const days = (Date.parse(input.endsOn) - Date.parse(input.startsOn)) / 86_400_000;
  if (days < 27) fields.endsOn = 'too_short';
  if (days > 548) fields.endsOn = 'too_long_range';
  const others = data.years.filter((row) => row.id !== id && row.status !== 'archived');
  if (others.some((row) => overlaps(row, input))) fields.startsOn = 'overlap';
  // A term of a session is held to the dates of its session, which may run past the year.
  const inside = [...data.terms.filter((row) => !row.sessionId), ...data.events];
  const cut =
    inside.some((row) => row.yearId === id && !within(row, input)) ||
    data.sessions.some((row) => row.yearId === id && !beginsIn(row, input));
  if (!fields.endsOn && cut) fields.endsOn = 'cuts_records';
  return fields;
};

const session: Check<AcademicSessionInput> = (data, input, id) => {
  const inYear = data.sessions.filter((row) => row.yearId === input.yearId);
  const fields = checkNamed(input, inYear, id);
  const own = checkYear(data, fields, input.yearId);
  if (input.classIds.length === 0) fields.classIds = 'required';
  else if (!input.classIds.every((item) => byId(data.classes, item))) fields.classIds = 'unknown';
  const terms = data.terms.filter((row) => id !== null && row.sessionId === id);
  if (!fields.yearId && terms.some((row) => row.yearId !== input.yearId)) fields.yearId = 'in_use';
  // Students enrolled in this session and admissions for it stay where they are.
  const enrolled = data.enrollments
    .filter((row) => id !== null && row.sessionId === id)
    .map((row) => byId(data.sections, row.sectionId)!);
  if (enrolled.some((row) => row.yearId !== input.yearId)) fields.yearId = 'in_use';
  if (data.cycles.some((row) => id && row.sessionId === id && row.yearId !== input.yearId)) {
    fields.yearId = 'in_use';
  }
  if (enrolled.some((row) => !input.classIds.includes(row.classId))) fields.classIds = 'in_use';
  if (checkRange(fields, input)) {
    if (own && !beginsIn(input, own)) fields.startsOn = 'outside';
    if (terms.some((row) => !within(row, input))) fields.endsOn = 'cuts_records';
  }
  return fields;
};

const term: Check<TermInput> = (data, input, id) => {
  const beside = data.terms.filter(
    (row) => row.yearId === input.yearId && row.sessionId === input.sessionId,
  );
  const fields = checkNamed(input, beside, id);
  const own = checkYear(data, fields, input.yearId);
  const inside = byId(data.sessions, input.sessionId);
  const parent = input.sessionId ? inside : own;
  if (input.sessionId && (inside?.yearId !== input.yearId || !isActive(inside))) {
    fields.sessionId = 'unknown';
  }
  if (checkRange(fields, input)) {
    if (parent && !within(input, parent)) {
      fields.startsOn = 'outside';
    } else if (
      beside.some((row) => row.id !== id && row.status !== 'archived' && overlaps(row, input))
    ) {
      fields.startsOn = 'overlap';
    }
  }
  return fields;
};

function checkSessions(input: ShiftInput): string | null {
  const list: AttendanceSession[] = input.attendanceSessions ?? [];
  if (list.length === 0) return 'required';
  const sorted = [...list].sort((a, b) => a.opensAt.localeCompare(b.opensAt));
  for (const [index, item] of sorted.entries()) {
    if (!item.name.en.trim() || !item.name.bn.trim()) return 'required';
    if (!isTime(item.opensAt) || !isTime(item.closesAt)) return 'required';
    if (item.closesAt <= item.opensAt) return 'range';
    if (item.opensAt < input.startsAt || item.closesAt > input.endsAt) return 'outside_shift';
    if (sorted[index + 1] && sorted[index + 1]!.opensAt < item.closesAt) return 'overlap';
  }
  return null;
}

const shift: Check<ShiftInput> = (data, input, id) => {
  const fields = checkNamed(input, data.shifts, id);
  if (!isTime(input.startsAt)) fields.startsAt = 'required';
  if (!isTime(input.endsAt)) fields.endsAt = 'required';
  else if (!fields.startsAt && input.endsAt <= input.startsAt) fields.endsAt = 'time_range';
  if (!fields.startsAt && !fields.endsAt) {
    const wrong = checkSessions(input);
    if (wrong) fields.attendanceSessions = wrong;
  }
  return fields;
};

const classLevel: Check<ClassLevelInput> = (data, input, id) => {
  const fields = checkNamed(input, data.classes, id);
  if (!isWhole(input.level, 0, 20)) fields.level = 'number';
  if (!input.groupIds.every((item) => isActive(byId(data.groups, item)))) {
    fields.groupIds = 'unknown';
  }
  const used = data.sections.filter((row) => row.classId === id && row.status === 'active');
  if (used.some((row) => row.groupId && !input.groupIds.includes(row.groupId))) {
    fields.groupIds = 'in_use';
  }
  return fields;
};

const group: Check<ClassGroupInput> = (data, input, id) => checkNamed(input, data.groups, id);

/** Whether a user may stand in front of a class: an active teacher or school leader. */
export function isTeacher(data: Dataset, userId: string) {
  const member = data.members.find((row) => row.userId === userId);
  return (
    member?.status === 'active' &&
    (member.category === 'teacher' || member.category === 'leadership')
  );
}

const section: Check<SectionInput> = (data, input, id) => {
  const fields: Fields = {};
  checkText(fields, 'name', input.name);
  checkCode(fields, 'code', input.code);
  checkYear(data, fields, input.yearId);
  const level = byId(data.classes, input.classId);
  if (!isActive(level)) fields.classId = 'required';
  if (!isActive(byId(data.shifts, input.shiftId))) fields.shiftId = 'required';
  if (!isActive(byId(data.campuses, input.campusId))) fields.campusId = 'required';
  if (!isWhole(input.capacity, 1, 500)) fields.capacity = 'number';
  if (input.groupId && level && !level.groupIds.includes(input.groupId)) {
    fields.groupId = 'group_not_in_class';
  }

  const inYear = data.sections.filter((row) => row.id !== id && row.yearId === input.yearId);
  const current = inYear.filter((row) => row.status === 'active');
  if (!fields.code && inYear.some((row) => same(row.code, input.code))) fields.code = 'duplicate';
  const twin = inYear.some(
    (row) =>
      row.classId === input.classId &&
      row.shiftId === input.shiftId &&
      row.groupId === input.groupId &&
      row.campusId === input.campusId &&
      (same(row.name.en, input.name?.en ?? '') || same(row.name.bn, input.name?.bn ?? '')),
  );
  if (!fields.name && twin) fields.name = 'duplicate';

  if (input.roomId) {
    const room = byId(data.rooms, input.roomId);
    if (!isActive(room) || room?.availability === 'maintenance') fields.roomId = 'unavailable';
    else if (room!.campusId !== input.campusId) fields.roomId = 'other_campus';
    else if (room!.capacity < input.capacity) fields.roomId = 'too_small';
    else if (current.some((row) => row.roomId === input.roomId && row.shiftId === input.shiftId)) {
      fields.roomId = 'room_taken';
    }
  }
  if (input.classTeacherId) {
    if (!isTeacher(data, input.classTeacherId)) fields.classTeacherId = 'not_teacher';
    else if (current.some((row) => row.classTeacherId === input.classTeacherId)) {
      fields.classTeacherId = 'teacher_taken';
    }
  }

  const before = byId(data.sections, id);
  const moved = before && (before.classId !== input.classId || before.yearId !== input.yearId);
  const linked = data.mappings.some(
    (row) => row.sectionIds.includes(id!) || row.teachers.some((item) => item.sectionId === id),
  );
  if (moved && linked) fields.classId = 'in_use';
  else if (before && before.groupId !== input.groupId && linked) {
    const left = data.mappings.some(
      (row) =>
        row.groupIds.length > 0 &&
        !(input.groupId && row.groupIds.includes(input.groupId)) &&
        row.teachers.some((item) => item.sectionId === id),
    );
    if (left) fields.groupId = 'in_use';
  }

  // Enrollments take their class, group and year from the section, so those stay as they are.
  const students = data.enrollments.filter((row) => row.sectionId === id);
  if (before && students.length > 0) {
    if (moved) fields.classId = 'in_use';
    if (before.groupId !== input.groupId) fields.groupId = 'in_use';
    const open = students.filter((row) => !row.closedAs);
    if (!fields.capacity && input.capacity < open.length) fields.capacity = 'below_enrolled';
    if (before.shiftId !== input.shiftId || before.campusId !== input.campusId) {
      const next = { ...before, ...input };
      const clash = data.enrollments.some((row) => {
        if (row.closedAs || row.sectionId === id) return false;
        const other = byId(data.sections, row.sectionId)!;
        return (
          sharesRolls(data.enrollmentRules.rollScope, next, other) &&
          open.some((item) => item.roll === row.roll)
        );
      });
      if (clash) fields.shiftId ??= 'rolls_clash';
    }
  }
  return fields;
};

const subject: Check<SubjectInput> = (data, input, id) => {
  const fields = checkNamed(input, data.subjects, id);
  if (!input.category) fields.category = 'required';
  if (!isWhole(input.theoryMarks, 0, 1000)) fields.theoryMarks = 'number';
  if (!isWhole(input.practicalMarks, 0, 1000)) fields.practicalMarks = 'number';
  if (input.format !== 'practical' && input.theoryMarks === 0) fields.theoryMarks = 'marks';
  if (input.format !== 'theory' && input.practicalMarks === 0) fields.practicalMarks = 'marks';
  if (input.format === 'theory' && input.practicalMarks > 0) fields.practicalMarks = 'no_marks';
  if (input.format === 'practical' && input.theoryMarks > 0) fields.theoryMarks = 'no_marks';
  return fields;
};

type Covers = Pick<SubjectMappingInput, 'yearId' | 'classId' | 'groupIds' | 'sectionIds'>;

/** The sections a subject is taught in: the ones named, or else the class or its groups. */
export const sectionsOf = (data: Dataset, mapping: Covers) =>
  data.sections.filter(
    (row) =>
      row.yearId === mapping.yearId &&
      row.classId === mapping.classId &&
      (mapping.sectionIds.length === 0 || mapping.sectionIds.includes(row.id)) &&
      (mapping.groupIds.length === 0 ||
        (row.groupId !== null && mapping.groupIds.includes(row.groupId))),
  );

const shares = (a: readonly string[], b: readonly string[]) =>
  a.length === 0 || b.length === 0 || a.some((item) => b.includes(item));

const mapping: Check<SubjectMappingInput> = (data, input, id) => {
  const fields: Fields = {};
  checkYear(data, fields, input.yearId);
  const level = byId(data.classes, input.classId);
  if (!isActive(level)) fields.classId = 'required';
  if (!isActive(byId(data.subjects, input.subjectId))) fields.subjectId = 'required';
  if (level && !input.groupIds.every((item) => level.groupIds.includes(item))) {
    fields.groupIds = 'group_not_in_class';
  }
  const covered = sectionsOf(data, input);
  if (!input.sectionIds.every((item) => covered.some((row) => row.id === item))) {
    fields.sectionIds = 'unknown';
  }
  const repeated = data.mappings.some(
    (row) =>
      row.id !== id &&
      row.status === 'active' &&
      row.yearId === input.yearId &&
      row.classId === input.classId &&
      row.subjectId === input.subjectId &&
      shares(row.groupIds, input.groupIds) &&
      shares(row.sectionIds, input.sectionIds),
  );
  if (!fields.subjectId && repeated) fields.subjectId = 'duplicate';
  const seen = new Set<string>();
  for (const { sectionId, teacherId } of input.teachers) {
    if (!covered.some((row) => row.id === sectionId) || seen.has(sectionId)) {
      fields.teachers = 'unknown';
    } else if (!isTeacher(data, teacherId)) fields.teachers = 'not_teacher';
    seen.add(sectionId);
  }
  return fields;
};

const room: Check<RoomInput> = (data, input, id) => {
  const beside = data.rooms.filter((row) => row.campusId === input.campusId);
  const fields = checkNamed(input, beside, id);
  if (!isActive(byId(data.campuses, input.campusId))) fields.campusId = 'required';
  if (!input.building?.trim()) fields.building = 'required';
  if (!input.category) fields.category = 'required';
  if (!isWhole(input.capacity, 1, 5000)) fields.capacity = 'number';
  // A new room has no ID yet. A section without a room is not inside it.
  const inside = data.sections.filter(
    (row) => id !== null && row.roomId === id && row.status === 'active',
  );
  if (!fields.capacity && inside.some((row) => row.capacity > input.capacity)) {
    fields.capacity = 'below_section';
  }
  if (inside.some((row) => row.campusId !== input.campusId)) fields.campusId = 'in_use';
  if (inside.length > 0 && input.availability === 'maintenance') fields.availability = 'in_use';
  return fields;
};

const event: Check<CalendarEventInput> = (data, input, id) => {
  const fields: Fields = {};
  checkText(fields, 'title', input.title);
  if (!input.category) fields.category = 'required';
  if ((input.details ?? '').length > 1000) fields.details = 'too_long';
  const own = checkYear(data, fields, input.yearId);
  if (checkRange(fields, input) && own) {
    if (!within(input, own)) fields.startsOn = 'outside';
  }
  const twin = data.events.some(
    (row) =>
      row.id !== id &&
      row.status === 'scheduled' &&
      row.startsOn === input.startsOn &&
      same(row.title.en, input.title?.en ?? ''),
  );
  if (!fields.title && twin) fields.title = 'duplicate';
  return fields;
};

const checks = {
  campuses: campus,
  years: year,
  sessions: session,
  terms: term,
  shifts: shift,
  classes: classLevel,
  groups: group,
  sections: section,
  subjects: subject,
  mappings: mapping,
  rooms: room,
  events: event,
};

export type ListKey = keyof AcademicData;
export type RowOf<K extends ListKey> = AcademicData[K][number];
export type AnyRow = Saved<{ id: string; version: number; status: string }>;

/** Checks an input for any of the lists. The input's shape has already been cut to its own keys. */
export const checkRecord = (
  key: ListKey,
  data: Dataset,
  input: unknown,
  currentId: string | null,
): Fields => (checks[key] as Check<unknown>)(data, input, currentId);

/** The fields someone may send, so nothing else can be written into a record. */
export const inputKeys: Record<ListKey, readonly string[]> = {
  campuses: ['name', 'code', 'address'],
  years: ['name', 'code', 'startsOn', 'endsOn'],
  sessions: ['yearId', 'name', 'code', 'startsOn', 'endsOn', 'classIds'],
  terms: ['yearId', 'sessionId', 'kind', 'name', 'code', 'startsOn', 'endsOn'],
  shifts: ['name', 'code', 'startsAt', 'endsAt', 'attendanceSessions'],
  classes: ['name', 'code', 'level', 'groupIds'],
  groups: ['name', 'code'],
  sections: [
    'yearId',
    'classId',
    'groupId',
    'shiftId',
    'campusId',
    'name',
    'code',
    'capacity',
    'roomId',
    'classTeacherId',
  ],
  subjects: ['name', 'code', 'category', 'format', 'theoryMarks', 'practicalMarks'],
  mappings: ['yearId', 'subjectId', 'classId', 'requirement', 'groupIds', 'sectionIds', 'teachers'],
  rooms: ['name', 'code', 'campusId', 'building', 'floor', 'capacity', 'category', 'availability'],
  events: ['yearId', 'title', 'details', 'category', 'startsOn', 'endsOn'],
};

const lists = new Set(['classIds', 'groupIds', 'sectionIds', 'teachers', 'attendanceSessions']);
const optional = new Set(['groupId', 'roomId', 'classTeacherId', 'sessionId']);

export function cleanInput(key: ListKey, body: Record<string, unknown>) {
  return Object.fromEntries(
    inputKeys[key].map((field) => {
      const value = body[field];
      if (lists.has(field)) return [field, Array.isArray(value) ? value : []];
      if (optional.has(field)) return [field, value || null];
      return [field, typeof value === 'string' ? value.trim() : (value ?? '')];
    }),
  );
}
