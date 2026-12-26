import type {
  AccountStart,
  AppNotification,
  EnrollmentSource,
  LocalizedText,
  RoleId,
  Session,
  StudentPersonal,
} from '@/api/types';
import { clock, today } from '../clock';
import { audit, changesBetween } from './audit';
import { plain } from './names';
import { enrollmentStatus, sectionOf, studentName } from './students';
import type {
  Dataset,
  EnrollmentRow,
  GuardianLinkRow,
  MemberRow,
  NotificationRecord,
  StudentRow,
} from './types';

/**
 * The steps that make someone a student or a guardian here. Admission, import and
 * verification use the same ones, so an account, its role and the record behind
 * them always appear together. All of them run inside one saved change.
 */
const nextId = (data: Dataset, prefix: string) => `${prefix}_new_${(data.created += 1)}`;

export const tellAbout = (
  data: Dataset,
  to: NotificationRecord['to'],
  target: AppNotification['target'],
  title: LocalizedText,
) =>
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'admission',
    title,
    at: clock.now,
    target,
    to,
  });

export function createIdentity(
  data: Dataset,
  session: Session,
  category: 'student' | 'guardian',
  {
    name,
    institutionalId,
    start,
  }: { name: LocalizedText; institutionalId: string; start: AccountStart },
): MemberRow {
  const userId = `usr_${data.institution}_${data.created + 1}`;
  const member: MemberRow = {
    id: nextId(data, 'mbr'),
    userId,
    version: 1,
    institutionalId,
    category,
    title: { en: '', bn: '' },
    department: { en: '', bn: '' },
    status: start === 'active' ? 'active' : 'invited',
  };
  data.people[userId] = { id: userId, name };
  data.members.push(member);
  audit(data, session, {
    action: member.status === 'invited' ? 'invited' : 'created',
    resource: 'member',
    resourceId: member.id,
    resourceName: name,
    changes: changesBetween(data, {}, { institutionalId, category, status: member.status }),
    personal: true,
  });
  return member;
}

const held = (data: Dataset, memberId: string, role: RoleId) =>
  data.assignments.filter(
    (row) => row.memberId === memberId && row.role === role && !row.revokedAt,
  );

/** Student and guardian roles start here and nowhere else. */
export function startRole(
  data: Dataset,
  session: Session,
  memberId: string,
  role: 'student' | 'guardian',
  reason: string,
) {
  if (held(data, memberId, role).length > 0) return;
  data.assignments.push({
    id: nextId(data, 'asg'),
    memberId,
    role,
    scope: { kind: 'institution' },
    grantedById: session.user.id,
    grantedAt: clock.now,
    grantReason: reason,
  });
}

export function endRole(
  data: Dataset,
  session: Session,
  memberId: string,
  role: 'student' | 'guardian',
  reason: string,
) {
  for (const row of held(data, memberId, role)) {
    row.revokedAt = clock.now;
    row.revokedById = session.user.id;
    row.revokeReason = reason;
  }
}

export function createStudent(
  data: Dataset,
  session: Session,
  input: {
    name: LocalizedText;
    institutionalId: string;
    personal: StudentPersonal;
    start: AccountStart;
    applicationId: string | null;
    reason: string;
  },
): StudentRow {
  const member = createIdentity(data, session, 'student', input);
  startRole(data, session, member.id, 'student', input.reason);
  const student: StudentRow = {
    id: nextId(data, 'std'),
    version: 1,
    memberId: member.id,
    status: 'active',
    personal: input.personal,
    applicationId: input.applicationId,
    achievements: [],
  };
  data.students.push(student);
  audit(data, session, {
    action: 'created',
    resource: 'student',
    resourceId: student.id,
    resourceName: input.name,
    changes: changesBetween(
      data,
      {},
      { institutionalId: input.institutionalId, name: input.name, status: 'active' },
    ),
    reason: input.reason,
  });
  return student;
}

export function openEnrollment(
  data: Dataset,
  session: Session,
  student: StudentRow,
  place: { sectionId: string; sessionId: string | null; roll: number },
  source: EnrollmentSource,
  reason?: string,
): EnrollmentRow {
  const section = sectionOf(data, place);
  const year = data.years.find((row) => row.id === section.yearId)!;
  const row: EnrollmentRow = {
    id: nextId(data, 'enr'),
    version: 1,
    studentId: student.id,
    ...place,
    startsOn: year.startsOn > today() ? year.startsOn : today(),
    endsOn: null,
    closedAs: null,
    source,
  };
  data.enrollments.push(row);
  audit(data, session, {
    action: 'created',
    resource: 'enrollment',
    resourceId: row.id,
    resourceName: studentName(data, student),
    changes: changesBetween(data, {}, { yearId: section.yearId, ...place }),
    ...(reason ? { reason } : {}),
  });
  return row;
}

/** Ends the enrollments that are still open. The rows stay as they were, with a last day added. */
export function closeEnrollments(
  data: Dataset,
  session: Session,
  student: StudentRow,
  closedAs: 'completed' | 'ended',
  reason: string,
) {
  for (const row of data.enrollments) {
    if (row.studentId !== student.id || row.closedAs) continue;
    const before = enrollmentStatus(data, row);
    if (before === 'completed') continue;
    row.closedAs = closedAs;
    row.endsOn = row.startsOn > today() ? row.startsOn : today();
    row.version += 1;
    audit(data, session, {
      action: 'status_changed',
      resource: 'enrollment',
      resourceId: row.id,
      resourceName: studentName(data, student),
      changes: [{ field: 'status', before: plain(before), after: plain(closedAs) }],
      reason,
    });
  }
}

/** Asks for a guardian to be linked. It gives nobody access until it has been verified. */
export function requestLink(
  data: Dataset,
  session: Session,
  student: StudentRow,
  contact: Pick<GuardianLinkRow, 'name' | 'relationship' | 'phone' | 'email' | 'primary'>,
): GuardianLinkRow {
  const { name, relationship, phone, email, primary } = contact;
  const others = data.guardianLinks.filter(
    (row) => row.studentId === student.id && ['pending', 'verified'].includes(row.status),
  );
  const first = primary || others.length === 0;
  if (first) for (const row of others) row.primary = false;
  const link: GuardianLinkRow = {
    id: nextId(data, 'gln'),
    version: 1,
    studentId: student.id,
    memberId: null,
    status: 'pending',
    name,
    relationship,
    phone,
    ...(email ? { email } : {}),
    primary: first,
    requestedAt: clock.now,
  };
  data.guardianLinks.push(link);
  audit(data, session, {
    action: 'created',
    resource: 'guardian_link',
    resourceId: link.id,
    resourceName: name,
    changes: changesBetween(data, {}, { student: studentName(data, student), relationship, phone }),
  });
  return link;
}
