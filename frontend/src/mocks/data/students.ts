import type {
  ApplicationField,
  DocumentKind,
  DocumentRecord,
  Enrollment,
  EnrollmentStatus,
  GuardianLink,
  GuardianState,
  LocalizedText,
  NamedRef,
  Permission,
  Placement,
  Registration,
  RegistrationStatus,
  Session,
  StudentSummary,
} from '@/api/types';
import { canEverywhere, scopesOf } from '@/platform/access/permissions';
import { reachesSection } from '@/platform/access/scopes';
import { actorName, plain, sectionName } from './names';
import type {
  ApplicationRow,
  Dataset,
  DocumentRow,
  EnrollmentRow,
  GuardianLinkRow,
  MemberRow,
  PlaceFacts,
  StudentRow,
} from './types';

type Named = { id: string; name: LocalizedText };

const named = (rows: readonly Named[], id: string): NamedRef => ({
  id,
  name: rows.find((row) => row.id === id)?.name ?? plain('—'),
});
const namedOrNull = (rows: readonly Named[], id: string | null) => (id ? named(rows, id) : null);

export const yearRef = (data: Dataset, id: string) => named(data.years, id);
export const classRef = (data: Dataset, id: string) => named(data.classes, id);
export const groupRef = (data: Dataset, id: string | null) => namedOrNull(data.groups, id);
export const shiftRef = (data: Dataset, id: string) => named(data.shifts, id);
export const campusRef = (data: Dataset, id: string) => named(data.campuses, id);
export const sessionRef = (data: Dataset, id: string | null) => namedOrNull(data.sessions, id);

export const sectionOf = (data: Dataset, row: { sectionId: string }) =>
  data.sections.find((section) => section.id === row.sectionId)!;

/** Year, class, group, shift and campus all come from the section, so they cannot disagree. */
export function placementOf(
  data: Dataset,
  row: { sectionId: string; sessionId: string | null },
): Placement {
  const section = sectionOf(data, row);
  return {
    year: yearRef(data, section.yearId),
    session: sessionRef(data, row.sessionId),
    campus: campusRef(data, section.campusId),
    class: classRef(data, section.classId),
    group: groupRef(data, section.groupId),
    shift: shiftRef(data, section.shiftId),
    section: { id: section.id, name: section.name },
  };
}

/** An open enrollment runs with its year, so opening or closing a year needs no second change. */
export function enrollmentStatus(data: Dataset, row: EnrollmentRow): EnrollmentStatus {
  if (row.closedAs) return row.closedAs;
  const year = data.years.find((item) => item.id === sectionOf(data, row).yearId);
  if (year?.status === 'active') return 'active';
  return year?.status === 'completed' || year?.status === 'archived' ? 'completed' : 'upcoming';
}

export const isOpen = (data: Dataset, row: EnrollmentRow) =>
  ['active', 'upcoming'].includes(enrollmentStatus(data, row));

export const enrollmentsOf = (data: Dataset, studentId: string) =>
  data.enrollments
    .filter((row) => row.studentId === studentId)
    .sort((a, b) => b.startsOn.localeCompare(a.startsOn));

/** The one that says where a student is now: running, else coming up, else the last one. */
export function mainEnrollment(
  data: Dataset,
  studentId: string,
  rows = enrollmentsOf(data, studentId),
): EnrollmentRow | null {
  const by = (status: EnrollmentStatus) =>
    rows.find((row) => enrollmentStatus(data, row) === status);
  return by('active') ?? by('upcoming') ?? rows[0] ?? null;
}

/** Everyone holding a seat in a section. */
export const seated = (data: Dataset, sectionId: string) =>
  data.enrollments.filter((row) => row.sectionId === sectionId && !row.closedAs);

export function enrollmentView(data: Dataset, row: EnrollmentRow): Enrollment {
  const { id, version, roll, startsOn, endsOn, source } = row;
  return {
    id,
    version,
    status: enrollmentStatus(data, row),
    placement: placementOf(data, row),
    roll,
    startsOn,
    endsOn,
    source,
  };
}

export const memberOf = (data: Dataset, student: StudentRow): MemberRow =>
  data.members.find((row) => row.id === student.memberId)!;

export const studentName = (data: Dataset, student: StudentRow) =>
  data.people[memberOf(data, student).userId]!.name;

export const studentOfMember = (data: Dataset, memberId: string) =>
  data.students.find((row) => row.memberId === memberId);

const reachesPlace = (session: Session, permission: Permission, place: PlaceFacts) =>
  scopesOf(session, permission).some((scope) => reachesSection(scope, place));

export { reachesPlace };

/** An application belongs to a class, a shift and a campus of the year it asks for. */
export const placeOfApplication = (data: Dataset, row: ApplicationRow): PlaceFacts => ({
  yearId: data.cycles.find((cycle) => cycle.id === row.cycleId)!.yearId,
  classId: row.classId,
  shiftId: row.shiftId,
  campusId: row.campusId,
});

/**
 * Whether a permission reaches a student. Someone responsible for one part of the
 * school reaches the students who are in it now or will be next year. A student
 * with no open enrollment is reached through the last one.
 */
export function reachesStudent(
  data: Dataset,
  session: Session,
  permission: Permission,
  student: StudentRow,
): boolean {
  if (canEverywhere(session, permission)) return true;
  if (scopesOf(session, permission).length === 0) return false;
  const rows = enrollmentsOf(data, student.id);
  const open = rows.filter((row) => isOpen(data, row));
  return (open.length > 0 ? open : rows.slice(0, 1)).some((row) =>
    reachesPlace(session, permission, sectionOf(data, row)),
  );
}

/** The enrollments inside the part of the school someone may see. */
export function visibleEnrollments(
  data: Dataset,
  session: Session,
  permission: Permission,
  studentId: string,
): EnrollmentRow[] {
  const rows = enrollmentsOf(data, studentId);
  if (canEverywhere(session, permission)) return rows;
  return rows.filter((row) => reachesPlace(session, permission, sectionOf(data, row)));
}

/** Asked of a student who did not come through an online application. */
const usualDocuments: readonly DocumentKind[] = ['birth_registration'];

export function requiredDocuments(
  data: Dataset,
  owner: { cycleId?: string; applicationId?: string | null },
): readonly DocumentKind[] {
  const cycleId =
    owner.cycleId ?? data.applications.find((row) => row.id === owner.applicationId)?.cycleId;
  const cycle = data.cycles.find((row) => row.id === cycleId);
  if (!cycle) return usualDocuments;
  return cycle.documents.filter((item) => item.required).map((item) => item.kind);
}

export const documentsOf = (
  data: Dataset,
  owner: { applicationId: string } | { studentId: string },
) =>
  data.documents.filter((row) =>
    'studentId' in owner
      ? row.studentId === owner.studentId
      : row.applicationId === owner.applicationId,
  );

/** Required documents that nobody has verified yet, whether they came or not. */
export const unverified = (required: readonly DocumentKind[], rows: readonly DocumentRow[]) =>
  required.filter((kind) => !rows.some((row) => row.kind === kind && row.status === 'verified'));

export const documentView = (
  data: Dataset,
  { checkedById, applicationId: _, studentId: __, ...rest }: DocumentRow,
): DocumentRecord => ({
  ...rest,
  ...(checkedById ? { checkedBy: actorName(data, checkedById) } : {}),
});

export const registrationOf = (data: Dataset, student: StudentRow): RegistrationStatus =>
  unverified(requiredDocuments(data, student), documentsOf(data, { studentId: student.id }))
    .length === 0
    ? 'complete'
    : 'documents_due';

export function guardianState(data: Dataset, studentId: string): GuardianState {
  const own = data.guardianLinks.filter((row) => row.studentId === studentId);
  if (own.some((row) => row.status === 'verified')) return 'verified';
  return own.some((row) => row.status === 'pending') ? 'pending' : 'none';
}

export function guardianLinkView(data: Dataset, row: GuardianLinkRow): GuardianLink {
  const { studentId, memberId, decidedById, endedById, ...rest } = row;
  const student = data.students.find((item) => item.id === studentId)!;
  return {
    ...rest,
    student: { id: studentId, name: studentName(data, student) },
    institutionalId: data.members.find((item) => item.id === memberId)?.institutionalId ?? null,
    ...(decidedById ? { decidedBy: actorName(data, decidedById) } : {}),
    ...(endedById ? { endedBy: actorName(data, endedById) } : {}),
    simulated: true,
  };
}

/** A line of the directory. It never carries a birthday, an address, a contact or a document. */
export function studentSummary(
  data: Dataset,
  session: Session,
  student: StudentRow,
  /** The year a list was limited to, so the line shows the class of that year. */
  yearId?: string | null,
): StudentSummary {
  const member = memberOf(data, student);
  const seen = visibleEnrollments(data, session, 'students.view', student.id);
  const main = mainEnrollment(
    data,
    student.id,
    yearId ? seen.filter((row) => sectionOf(data, row).yearId === yearId) : seen,
  );
  return {
    id: student.id,
    name: data.people[member.userId]!.name,
    institutionalId: member.institutionalId,
    status: student.status,
    registration: registrationOf(data, student),
    guardian: reachesStudent(data, session, 'guardians.view', student)
      ? guardianState(data, student.id)
      : null,
    enrollment: main && enrollmentView(data, main),
  };
}

/** What the office prints and hands over after an enrollment. */
export function registrationView(
  data: Dataset,
  student: StudentRow,
  row: EnrollmentRow,
): Registration {
  const member = memberOf(data, student);
  return {
    studentId: student.id,
    name: studentName(data, student),
    institutionalId: member.institutionalId,
    dateOfBirth: student.personal.dateOfBirth,
    enrollment: enrollmentView(data, row),
    applicationReference:
      data.applications.find((item) => item.id === student.applicationId)?.reference ?? null,
    registration: registrationOf(data, student),
    accountStatus: member.status,
  };
}

const general: Record<'student' | 'guardian', LocalizedText> = {
  student: { en: 'Student', bn: 'শিক্ষার্থী' },
  guardian: { en: 'Guardian', bn: 'অভিভাবক' },
};

/**
 * What an account is called. A student's class follows from the enrollment. A
 * guardian's account does not say whose guardian it is, because reading accounts
 * is not the same as being allowed to know family relationships.
 */
export function titleOf(data: Dataset, member: MemberRow): LocalizedText {
  if (member.category === 'guardian') return general.guardian;
  if (member.category !== 'student') return member.title;
  const student = studentOfMember(data, member.id);
  const main = student && mainEnrollment(data, student.id);
  return main ? sectionName(data, sectionOf(data, main)) : general.student;
}

/** Where each field a school can ask for is kept. */
export const fieldKeys = {
  gender: ['student', 'gender'],
  blood_group: ['student', 'bloodGroup'],
  religion: ['student', 'religion'],
  nationality: ['student', 'nationality'],
  previous_institution: ['student', 'previousInstitution'],
  address: ['student', 'address'],
  student_phone: ['student', 'phone'],
  guardian_email: ['guardian', 'email'],
  guardian_occupation: ['guardian', 'occupation'],
} as const satisfies Record<ApplicationField, readonly ['student' | 'guardian', string]>;
