import type {
  AdmissionCycleInput,
  AdmissionState,
  ApplicantDetails,
  ApplicationField,
  ApplicationStatus,
  BloodGroup,
  DocumentKind,
  DocumentType,
  DocumentUpload,
  FieldRule,
  Gender,
  GuardianDetails,
  LocalizedText,
  Relationship,
  RoleId,
  SeatCount,
} from '@/api/types';
import { isCalendarDay } from '@/shared/calendar-day';
import { latinDigits, phoneFormat } from '@/shared/digits';
import { today } from '../clock';
import { yearClosed } from '../data/links';
import { fieldKeys, seated } from '../data/students';
import type { ApplicationRow, CycleRow, Dataset } from '../data/types';
import { checkText, type Fields } from './academics';

/** Every step an application may take. Anything else is refused, whoever asks. */
export const applicationMoves: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  submitted: ['under_review'],
  under_review: ['needs_information', 'assessment_pending', 'accepted', 'waitlisted', 'rejected'],
  needs_information: ['under_review'],
  assessment_pending: ['under_review'],
  waitlisted: ['accepted', 'rejected', 'under_review'],
  accepted: ['enrolled', 'under_review'],
  rejected: ['under_review'],
  enrolled: [],
};

export const cycleMoves: Record<CycleRow['status'], readonly CycleRow['status'][]> = {
  draft: ['published'],
  published: ['paused', 'closed'],
  paused: ['published', 'closed'],
  closed: ['published'],
};

/** What a family can do today: the status the school set, and then the dates. */
export function admissionState(row: CycleRow, day = today()): AdmissionState {
  if (row.status === 'paused') return 'paused';
  if (row.status !== 'published' || day > row.closesOn) return 'closed';
  return day < row.opensOn ? 'upcoming' : 'open';
}

export interface Choice {
  classId: string;
  groupId: string | null;
  shiftId: string;
  campusId: string;
}

/** The sections of the admission year that one choice leads to. */
export function sectionsFor(data: Dataset, cycle: CycleRow, choice: Choice) {
  const offer = cycle.offers.find((item) => item.classId === choice.classId);
  if (!offer) return [];
  return data.sections.filter(
    (row) =>
      row.yearId === cycle.yearId &&
      row.status === 'active' &&
      row.classId === choice.classId &&
      row.groupId === choice.groupId &&
      row.shiftId === choice.shiftId &&
      row.campusId === choice.campusId &&
      (offer.sectionIds.length === 0 || offer.sectionIds.includes(row.id)),
  );
}

const sameChoice = (a: Choice, b: Choice) =>
  a.classId === b.classId &&
  a.groupId === b.groupId &&
  a.shiftId === b.shiftId &&
  a.campusId === b.campusId;

/**
 * Seats of one choice, always worked out from the sections and who sits in them.
 * An accepted applicant holds a seat until the enrollment.
 */
export function seatsOf(data: Dataset, cycle: CycleRow, choice: Choice): SeatCount {
  const sections = sectionsFor(data, cycle, choice);
  const capacity = sections.reduce((sum, row) => sum + row.capacity, 0);
  const enrolled = sections.reduce((sum, row) => sum + seated(data, row.id).length, 0);
  const accepted = data.applications.filter(
    (row) =>
      row.status === 'accepted' &&
      sameChoice(row, choice) &&
      data.cycles.find((item) => item.id === row.cycleId)?.yearId === cycle.yearId,
  ).length;
  const { classId, groupId, shiftId, campusId } = choice;
  return {
    classId,
    groupId,
    shiftId,
    campusId,
    capacity,
    enrolled,
    accepted,
    available: Math.max(0, capacity - enrolled - accepted),
  };
}

/** Every combination an admission really offers: one that leads to at least one section. */
export function choicesOf(data: Dataset, cycle: CycleRow): Choice[] {
  return cycle.offers.flatMap(({ classId, groupIds, shiftIds, campusIds }) =>
    (groupIds.length > 0 ? groupIds : [null]).flatMap((groupId) =>
      shiftIds.flatMap((shiftId) =>
        campusIds
          .map((campusId) => ({ classId, groupId, shiftId, campusId }))
          .filter((choice) => sectionsFor(data, cycle, choice).length > 0),
      ),
    ),
  );
}

const fieldNames = Object.keys(fieldKeys) as ApplicationField[];
export const documentKinds: readonly DocumentKind[] = [
  'student_photo',
  'birth_registration',
  'previous_result',
  'guardian_identity',
  'address_proof',
  'other',
];
const rules: readonly FieldRule[] = ['required', 'optional', 'hidden'];
/** Roles that can be named as deciding. Holding admissions.decide is needed as well. */
export const decidingRoles: readonly RoleId[] = [
  'school_admin',
  'principal',
  'assistant_head',
  'delegated_admin',
];

/** Cuts an admission down to what it may hold, so nothing else is ever saved. */
export function cleanCycle(body: Partial<AdmissionCycleInput>): AdmissionCycleInput {
  const text = (value: Partial<LocalizedText> | undefined): LocalizedText => ({
    en: String(value?.en ?? '').trim(),
    bn: String(value?.bn ?? '').trim(),
  });
  const ids = (value: unknown) => (Array.isArray(value) ? [...new Set(value.map(String))] : []);
  const list = <T>(value: readonly T[] | undefined) => (Array.isArray(value) ? value : []);
  return {
    name: text(body.name),
    yearId: String(body.yearId ?? ''),
    sessionId: body.sessionId || null,
    opensOn: String(body.opensOn ?? ''),
    closesOn: String(body.closesOn ?? ''),
    offers: list(body.offers).map((item) => ({
      classId: String(item.classId ?? ''),
      groupIds: ids(item.groupIds),
      shiftIds: ids(item.shiftIds),
      campusIds: ids(item.campusIds),
      sectionIds: ids(item.sectionIds),
    })),
    fields: fieldNames.map((field) => ({
      field,
      rule: list(body.fields).find((item) => item.field === field)?.rule ?? 'hidden',
    })),
    documents: documentKinds.flatMap((kind) => {
      const own = list(body.documents).find((item) => item.kind === kind);
      return own ? [{ kind, required: own.required === true }] : [];
    }),
    instructions: text(body.instructions),
    assessment: body.assessment === true,
    waitlist: body.waitlist === true,
    decisionRoles: decidingRoles.filter((role) => list(body.decisionRoles).includes(role)),
  };
}

export function cycleProblems(
  data: Dataset,
  input: AdmissionCycleInput,
  current: CycleRow | null,
): Fields {
  const fields: Fields = {};
  const known = (rows: readonly { id: string; status: string }[], ids: readonly string[]) =>
    ids.every((id) => rows.some((row) => row.id === id && row.status === 'active'));
  checkText(fields, 'name', input.name);
  const year = data.years.find((row) => row.id === input.yearId);
  if (!year) fields.yearId = 'required';
  else if (yearClosed(data, year.id)) fields.yearId = 'closed';
  const used = current && data.applications.some((row) => row.cycleId === current.id);
  if (used && current.yearId !== input.yearId) fields.yearId = 'in_use';
  const session = data.sessions.find((row) => row.id === input.sessionId);
  if (input.sessionId && (session?.yearId !== input.yearId || session.status !== 'active')) {
    fields.sessionId = 'unknown';
  }
  if (!isCalendarDay(input.opensOn)) fields.opensOn = 'required';
  if (!isCalendarDay(input.closesOn)) fields.closesOn = 'required';
  else if (!fields.opensOn && input.closesOn < input.opensOn) fields.closesOn = 'range';
  for (const language of ['en', 'bn'] as const) {
    if (!input.instructions[language]) fields.instructions = 'text';
    else if (input.instructions[language].length > 2000) fields.instructions = 'too_long';
  }
  if (input.offers.length === 0) fields.offers = 'nothing_chosen';
  const seen = new Set<string>();
  for (const [index, offer] of input.offers.entries()) {
    const level = data.classes.find((row) => row.id === offer.classId);
    const key = `offers.${index}`;
    if (level?.status !== 'active') fields[`${key}.classId`] = 'required';
    else if (seen.has(offer.classId)) fields[`${key}.classId`] = 'duplicate_class';
    else if (session && !session.classIds.includes(offer.classId)) {
      fields[`${key}.classId`] = 'outside_session';
    }
    seen.add(offer.classId);
    if (level && !offer.groupIds.every((id) => level.groupIds.includes(id))) {
      fields[`${key}.groupIds`] = 'group_not_in_class';
    } else if (level && level.groupIds.length > 0 && offer.groupIds.length === 0) {
      fields[`${key}.groupIds`] = 'nothing_chosen';
    }
    if (offer.shiftIds.length === 0) fields[`${key}.shiftIds`] = 'nothing_chosen';
    else if (!known(data.shifts, offer.shiftIds)) fields[`${key}.shiftIds`] = 'unknown';
    if (offer.campusIds.length === 0) fields[`${key}.campusIds`] = 'nothing_chosen';
    else if (!known(data.campuses, offer.campusIds)) fields[`${key}.campusIds`] = 'unknown';
    const fits = offer.sectionIds.every((id) =>
      data.sections.some(
        (row) =>
          row.id === id &&
          row.status === 'active' &&
          row.yearId === input.yearId &&
          row.classId === offer.classId,
      ),
    );
    if (!fits) fields[`${key}.sectionIds`] = 'unknown';
  }
  if (input.fields.some((item) => !rules.includes(item.rule))) fields.fields = 'unknown_value';
  if (input.decisionRoles.length === 0) fields.decisionRoles = 'nothing_chosen';
  return fields;
}

const genders: readonly Gender[] = ['female', 'male', 'other'];
const bloodGroups: readonly BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const relationships: readonly Relationship[] = [
  'father',
  'mother',
  'grandparent',
  'sibling',
  'relative',
  'legal_guardian',
  'other',
];
const documentTypes: readonly DocumentType[] = ['application/pdf', 'image/jpeg', 'image/png'];
export const maxDocumentSize = 5 * 1024 * 1024;

const word = (value: unknown) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const both = (value: Partial<LocalizedText> | undefined) => ({
  en: word(value?.en),
  bn: word(value?.bn),
});
const emailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function cleanApplicant(body: Partial<ApplicantDetails> | undefined): ApplicantDetails {
  const { gender, bloodGroup, religion, nationality, previousInstitution, address, phone } =
    body ?? {};
  const rest = {
    gender,
    bloodGroup,
    religion: word(religion),
    nationality: word(nationality),
    previousInstitution: word(previousInstitution),
    address: word(address),
    phone: latinDigits(word(phone)),
  };
  return {
    name: both(body?.name),
    dateOfBirth: word(body?.dateOfBirth),
    ...(Object.fromEntries(Object.entries(rest).filter(([, value]) => value)) as Partial<
      typeof rest
    >),
  };
}

export const cleanGuardian = (body: Partial<GuardianDetails>): GuardianDetails => ({
  name: both(body.name),
  relationship: body.relationship as Relationship,
  phone: latinDigits(word(body.phone)),
  ...(word(body.email) ? { email: word(body.email) } : {}),
  ...(word(body.occupation) ? { occupation: word(body.occupation) } : {}),
  primary: body.primary === true,
});

/** Old enough for school and young enough for one, measured on the demo's own day. */
export function birthdayProblem(value: string, day = today()): string | null {
  if (!isCalendarDay(value)) return 'required';
  const years = Number(day.slice(0, 4)) - Number(value.slice(0, 4));
  return value >= day || years < 3 || years > 30 ? 'age' : null;
}

const limits = { religion: 40, nationality: 40, previousInstitution: 120, address: 240 } as const;

/** The personal details that are there. Which ones have to be there is up to the admission. */
export function personalProblems(student: Partial<ApplicantDetails>): Fields {
  const fields: Fields = {};
  const birthday = birthdayProblem(student.dateOfBirth ?? '');
  if (birthday) fields.dateOfBirth = birthday;
  if (student.gender && !genders.includes(student.gender)) fields.gender = 'unknown_value';
  if (student.bloodGroup && !bloodGroups.includes(student.bloodGroup)) {
    fields.bloodGroup = 'unknown_value';
  }
  for (const [key, limit] of Object.entries(limits)) {
    if ((student[key as keyof typeof limits] ?? '').length > limit) fields[key] = 'too_long';
  }
  if (student.phone && !phoneFormat.test(student.phone)) fields.phone = 'phone';
  return fields;
}

export function guardianProblems(guardian: GuardianDetails): Fields {
  const fields: Fields = {};
  checkText(fields, 'name', guardian.name);
  if (!relationships.includes(guardian.relationship)) fields.relationship = 'required';
  if (!phoneFormat.test(guardian.phone)) fields.phone = 'phone';
  if (guardian.email && !emailFormat.test(guardian.email)) fields.email = 'email';
  if ((guardian.occupation ?? '').length > 120) fields.occupation = 'too_long';
  return fields;
}

const inside = (prefix: string, fields: Fields): Fields =>
  Object.fromEntries(Object.entries(fields).map(([key, code]) => [`${prefix}.${key}`, code]));

/** The most documents one application or answer can bring. More are refused, never dropped. */
export const maxUploads = 12;

export const cleanUploads = (list: unknown): DocumentUpload[] =>
  (Array.isArray(list) ? (list as Partial<DocumentUpload>[]) : []).map((item) => ({
    kind: item.kind as DocumentKind,
    contentType: item.contentType as DocumentType,
    size: Number(item.size),
  }));

export function uploadProblem({ kind, contentType, size }: DocumentUpload): string | null {
  if (!documentKinds.includes(kind)) return 'unknown_value';
  if (!documentTypes.includes(contentType)) return 'document_type';
  return Number.isInteger(size) && size > 0 && size <= maxDocumentSize ? null : 'document_size';
}

/** What the school asks about the student, checked the same way for the form and a correction. */
export function studentProblems(cycle: CycleRow, student: ApplicantDetails): Fields {
  const fields = personalProblems(student);
  checkText(fields, 'name', student.name);
  for (const { field, rule } of cycle.fields) {
    const [owner, key] = fieldKeys[field];
    if (rule === 'required' && owner === 'student' && !student[key]) fields[key] ??= 'required';
  }
  return fields;
}

/** Everything that stops a family's form from becoming an application. */
export function applicationProblems(
  cycle: CycleRow,
  student: ApplicantDetails,
  guardians: readonly GuardianDetails[],
  documents: readonly DocumentUpload[],
): Fields {
  const fields = inside('student', studentProblems(cycle, student));
  if (guardians.length === 0) fields.guardians = 'required';
  if (guardians.length > 4) fields.guardians = 'too_many_guardians';
  if (guardians.length > 0 && guardians.filter((item) => item.primary).length !== 1) {
    fields.guardians = 'one_primary';
  }
  guardians.forEach((item, index) =>
    Object.assign(fields, inside(`guardians.${index}`, guardianProblems(item))),
  );
  for (const { field, rule } of cycle.fields) {
    const [owner, key] = fieldKeys[field];
    if (rule !== 'required' || owner !== 'guardian') continue;
    guardians.forEach((item, index) => {
      if (!item[key]) fields[`guardians.${index}.${key}`] ??= 'required';
    });
  }
  if (documents.length > maxUploads) fields.documents = 'too_many_documents';
  const asked = new Set(cycle.documents.map((item) => item.kind));
  for (const item of documents) {
    const wrong = uploadProblem(item) ?? (asked.has(item.kind) ? null : 'unknown_value');
    if (wrong) fields[`documents.${asked.has(item.kind) ? item.kind : 'other'}`] = wrong;
  }
  for (const { kind, required } of cycle.documents) {
    if (required && !documents.some((item) => item.kind === kind)) {
      fields[`documents.${kind}`] ??= 'document_missing';
    }
  }
  return fields;
}

/** Leaves out anything the school chose not to ask, however it was sent. */
export function onlyAsked(
  cycle: CycleRow,
  student: ApplicantDetails,
  guardians: readonly GuardianDetails[],
) {
  const hidden = cycle.fields.filter((item) => item.rule === 'hidden').map(({ field }) => field);
  const cut = (owner: 'student' | 'guardian', record: object) =>
    Object.fromEntries(
      Object.entries(record).filter(
        ([key]) =>
          !hidden.some((field) => fieldKeys[field][0] === owner && fieldKeys[field][1] === key),
      ),
    );
  return {
    student: cut('student', student) as ApplicantDetails,
    guardians: guardians.map((item) => cut('guardian', item) as GuardianDetails),
  };
}

const sameText = (a: LocalizedText, b: LocalizedText) =>
  a.en.toLowerCase() === b.en.toLowerCase() || a.bn === b.bn;

/** The same child asking for the same class twice, while the first request is still alive. */
export const sameApplication = (
  data: Dataset,
  cycleId: string,
  classId: string,
  student: ApplicantDetails,
  exceptId?: string,
): ApplicationRow | undefined =>
  data.applications.find(
    (row) =>
      row.cycleId === cycleId &&
      row.classId === classId &&
      row.id !== exceptId &&
      row.status !== 'rejected' &&
      row.student.dateOfBirth === student.dateOfBirth &&
      sameText(row.student.name, student.name),
  );
