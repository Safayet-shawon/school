import { roleTemplates } from '../access';
import { importKinds, maxImportRows } from '@/platform/imports/columns';
import {
  bothWords,
  flag,
  version as integer,
  list,
  nullable,
  number,
  oneOf,
  optional,
  record,
  version,
  weekday,
  words,
  type Check,
} from './shape';
import { limits } from '@/shared/academic-planning/limits';

/**
 * What the older modules may be sent: school setup, people, admissions, students, imports and
 * sign-in. These say of which kind each value is and how large it may be, so that no rule ever
 * meets a value it cannot read. What the words have to say is still decided by the rules.
 */

/** A name, a code, a day or an ID. The rules know how long each of them may really be. */
const line = words(1000);
const long = words(5000);
const reason = words(limits.reason);
/**
 * How long these may be is said after the record was looked up. Otherwise somebody who may not
 * see the record would learn about it from the answer.
 */
const note = long;
const shortNote = words(300);
const both = bothWords(5000);
const many = (check: Check, most = 1000) => list(check, { most, tooMany: 'too_many' });
const ids = many(line);
const roles = Object.keys(roleTemplates);
const role = oneOf(roles);
const start = oneOf(['active', 'invited']);
const documentKind = oneOf([
  'student_photo',
  'birth_registration',
  'previous_result',
  'guardian_identity',
  'address_proof',
  'other',
]);
const documentStatus = oneOf(['submitted', 'verified', 'rejected']);

const scopeParts: Record<string, Record<string, Check>> = {
  institution: {},
  campus: { campusId: line },
  year: { yearId: line },
  classes: { classIds: ids },
  shift: { shift: line },
  sections: { sectionIds: ids },
  subject: { subjectId: line, sectionIds: ids },
};
const scope: Check = (value, at, fields) => {
  const kind = (value as { kind?: unknown } | null | undefined)?.kind;
  const parts =
    typeof kind === 'string' && Object.hasOwn(scopeParts, kind) ? scopeParts[kind]! : undefined;
  if (parts) record(parts)(value, at, fields);
  else fields[at] = value === undefined ? 'required' : 'malformed';
};

/** The cells of one row of a file, by the name of their column. */
const cells: Check = (value, at, fields) => {
  record({})(value, at, fields);
  if (fields[at]) return;
  for (const cell of Object.values(value as object)) long(cell, at, fields);
};

const personal = {
  dateOfBirth: line,
  gender: optional(line),
  bloodGroup: optional(line),
  religion: optional(line),
  nationality: optional(line),
  previousInstitution: optional(line),
  address: optional(line),
  phone: optional(line),
};
const applicant = record({ name: both, ...personal });
const upload = record({ kind: line, contentType: line, size: integer });
/** One more than the rules allow, so that the rules can say what is too much. */
const uploads = many(upload, 50);
const guardian = record({
  name: both,
  relationship: line,
  phone: line,
  email: optional(line),
  occupation: optional(line),
  primary: flag,
});

const named = { name: both, code: line };
const dated = { startsOn: line, endsOn: line };
const inputs = {
  campuses: { ...named, address: both },
  years: { ...named, ...dated },
  sessions: { ...named, ...dated, yearId: line, classIds: ids },
  terms: {
    ...named,
    ...dated,
    yearId: line,
    sessionId: nullable(line),
    kind: oneOf(['term', 'semester']),
  },
  shifts: {
    ...named,
    startsAt: line,
    endsAt: line,
    attendanceSessions: many(record({ name: both, opensAt: line, closesAt: line }), 50),
  },
  classes: { ...named, level: integer, groupIds: ids },
  groups: named,
  sections: {
    ...named,
    yearId: line,
    classId: line,
    groupId: nullable(line),
    shiftId: line,
    campusId: line,
    capacity: integer,
    roomId: nullable(line),
    classTeacherId: nullable(line),
  },
  subjects: {
    ...named,
    category: oneOf([
      'language',
      'mathematics',
      'science',
      'business',
      'humanities',
      'religion',
      'technology',
      'arts',
      'physical',
      'other',
    ]),
    format: oneOf(['theory', 'practical', 'both']),
    theoryMarks: integer,
    practicalMarks: integer,
  },
  mappings: {
    yearId: line,
    subjectId: line,
    classId: line,
    requirement: oneOf(['compulsory', 'optional']),
    groupIds: ids,
    sectionIds: ids,
    teachers: many(record({ sectionId: line, teacherId: line })),
  },
  rooms: {
    ...named,
    campusId: line,
    building: line,
    floor: line,
    capacity: integer,
    category: oneOf([
      'classroom',
      'science_lab',
      'computer_lab',
      'language_lab',
      'hall',
      'activity_room',
      'other',
    ]),
    availability: oneOf(['available', 'reserved', 'maintenance']),
  },
  events: {
    yearId: line,
    title: both,
    details: long,
    category: oneOf(['event', 'holiday', 'closure', 'examination', 'important_date']),
    ...dated,
  },
};

/** One for each list of the school's setup, without the version an update adds. */
export const setupShapes: Record<keyof typeof inputs, Record<string, Check>> = inputs;

const member = {
  name: both,
  institutionalId: line,
  category: line,
  title: both,
  department: both,
};
const cycle = {
  name: both,
  yearId: line,
  sessionId: nullable(line),
  opensOn: line,
  closesOn: line,
  offers: many(
    record({ classId: line, groupIds: ids, shiftIds: ids, campusIds: ids, sectionIds: ids }),
    100,
  ),
  fields: many(record({ field: line, rule: line }), 50),
  documents: many(record({ kind: line, required: flag }), 50),
  instructions: both,
  assessment: flag,
  waitlist: flag,
  decisionRoles: many(line, 50),
};
const promotionLines = many(
  record({
    studentId: line,
    decision: oneOf(['promote', 'repeat', 'complete']),
    sectionId: nullable(line),
    roll: nullable(integer),
    note: reason,
  }),
);
const gradeTemplate = record({
  id: line,
  name: both,
  maxPoint: number,
  passPercent: number,
  optionalSubjectBonus: flag,
  isDefault: flag,
  bands: many(record({ grade: line, from: number, to: number, point: number }), 50),
});
const step = record({
  name: both,
  afterIncidents: integer,
  handledBy: role,
  informGuardian: flag,
});
/** The parts of these two that came later are checked in full by the policy rules themselves. */
const laterPart = optional(record({}));

export const shapes = {
  login: { institutionalId: line, password: line },
  recovery: { institutionalId: line },
  passwordReset: { reference: line, code: line, newPassword: line },

  approval: { decision: oneOf(['approved', 'declined']), reason: optional(reason) },
  notice: { title: line, body: long, audience: line, publishOn: line, important: flag },
  read: { ids: many(line) },

  status: { status: line, version, reason: optional(note) },
  versionOnly: { version },
  versionedReason: { version, reason: note },
  reasonOnly: { reason: shortNote },

  profile: {
    version,
    profile: record({
      name: both,
      shortName: both,
      code: line,
      eiin: line,
      kind: oneOf(['school', 'college', 'school_college']),
      address: both,
      phone: line,
      email: line,
      website: line,
    }),
  },
  theme: { version, theme: record({ primary: line, signature: line, secondary: line, sun: line }) },
  preferences: {
    version,
    preferences: record({
      defaultLanguage: oneOf(['en', 'bn']),
      timeZone: oneOf(['Asia/Dhaka', 'Asia/Kolkata', 'Asia/Karachi', 'Asia/Dubai', 'UTC']),
      weekStartsOn: weekday,
      weekend: many(weekday, 50),
      defaultSectionCapacity: integer,
    }),
  },
  modules: { version, enabledWorkspaces: many(line, 50) },
  policy: {
    expectedRevision: version,
    effectiveFrom: line,
    note: shortNote,
    attendance: optional(record({})),
    grading: optional(record({ templates: many(gradeTemplate, 50), examinations: laterPart })),
    discipline: optional(
      record({ countWithinDays: integer, steps: many(step, 50), warnings: laterPart }),
    ),
    approvals: optional(
      record({
        rules: many(
          record({
            kind: line,
            approvers: many(role, 50),
            secondApprover: nullable(role),
            answerWithinDays: integer,
          }),
          50,
        ),
      }),
    ),
    corrections: optional(
      record({
        requestedBy: many(role, 50),
        approvedBy: many(role, 50),
        windowDays: integer,
        reasonRequired: flag,
        allowInClosedYear: flag,
      }),
    ),
  },

  member: { ...member, start, existingUserId: optional(line) },
  memberUpdate: { ...member, version },
  memberStatus: { status: line, version, reason: optional(reason) },
  access: {
    memberId: line,
    // The rules refuse an unknown role and a wrong last day, with reasons the form knows.
    role: line,
    scope,
    permissions: optional(many(line, 500)),
    endsOn: () => {},
    reason: optional(shortNote),
  },
  role: { version, permissions: many(line, 500), reason: shortNote },

  importRequest: {
    kind: oneOf(importKinds),
    fileName: line,
    rows: list(record({ line: integer, values: cells }), {
      most: maxImportRows,
      tooMany: 'too_many',
    }),
  },

  application: {
    submissionKey: line,
    cycleId: line,
    classId: line,
    groupId: nullable(line),
    shiftId: line,
    campusId: line,
    student: applicant,
    guardians: many(guardian, 20),
    documents: uploads,
    declaration: record({ accurate: flag, privacy: flag }),
  },
  /** Something left out is the same as something wrong: no application is found. */
  lookup: { reference: optional(line), dateOfBirth: optional(line) },
  answer: { reference: line, dateOfBirth: line, note, documents: uploads },

  cycle,
  cycleUpdate: { ...cycle, version },
  correction: { version, reason: note, student: applicant },
  review: {
    version,
    step: oneOf(['start', 'ask', 'resume']),
    message: note,
    documents: many(documentKind, 50),
  },
  documentCheck: { version, status: documentStatus, note },
  assessment: { version, heldOn: line, note },
  assessmentResult: {
    version,
    status: oneOf(['scheduled', 'completed', 'absent']),
    score: nullable(integer),
    note,
  },
  decision: {
    version,
    // Whether it may follow the present state is decided with the state at hand.
    decision: line,
    reason: note,
    exceptional: flag,
  },
  enrollment: {
    version,
    sectionId: line,
    sessionId: nullable(line),
    roll: integer,
    institutionalId: line,
    start,
  },
  enrollmentRules: {
    version,
    rollScope: oneOf(['section', 'class_shift', 'class']),
    idPrefix: line,
    reason: note,
  },

  student: {
    version,
    reason: note,
    name: both,
    institutionalId: line,
    personal: record(personal),
  },
  studentEnrollment: {
    version,
    sectionId: line,
    sessionId: nullable(line),
    roll: integer,
    reason: note,
  },
  enrollmentCorrection: { version, sectionId: line, roll: integer, reason: note },
  studentDocument: { version, kind: line, contentType: line, size: integer },
  achievement: {
    title: both,
    kind: oneOf(['academic', 'sports', 'culture', 'service', 'other']),
    awardedOn: line,
    note,
  },
  guardianLink: {
    name: both,
    relationship: line,
    phone: line,
    email: optional(line),
    primary: flag,
  },
  verification: {
    version,
    decision: oneOf(['verified', 'rejected']),
    method: oneOf(['seen_in_person', 'school_record', 'court_order']),
    institutionalId: line,
    existing: flag,
    start,
    note,
  },
  revocation: {
    version,
    basis: oneOf(['family_request', 'court_order', 'wrong_person', 'other']),
    reason: note,
  },
  promotion: { fromYearId: line, toYearId: line, lines: promotionLines },
  promotionUpdate: { version, lines: promotionLines },
} satisfies Record<string, Record<string, Check>>;
