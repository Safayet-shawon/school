import { http, HttpResponse } from 'msw';
import type { OwnRecord, RoleId } from '@/api/types';
import { workspaceOfRole } from '@/platform/navigation/workspaces';
import {
  enrollmentsOf,
  enrollmentView,
  mainEnrollment,
  memberOf,
  studentName,
  studentOfMember,
} from '../data/students';
import type { Dataset, GuardianLinkRow, StudentRow } from '../data/types';
import { missing, open, problem, url, type Context } from '../http';

/**
 * What a student may read about themself, and a guardian about a linked child.
 * No staff permission leads here, and nothing here depends on one: the only way
 * in is being that student, or holding a verified link that is still in force.
 * It is worked out from the saved records on every request.
 */
export const holdsRole = ({ session, modules }: Context, role: RoleId) =>
  modules.includes(workspaceOfRole[role]) &&
  (session.membership?.assignments.some((item) => item.role === role) ?? false);

export const forbidden = () => problem(403, 'forbidden', 'Only for a student or a linked guardian');

function ownView(data: Dataset, student: StudentRow, through?: GuardianLinkRow): OwnRecord {
  const main = mainEnrollment(data, student.id);
  // A guardian is told about their own link only. Who else is linked can be a sensitive matter.
  const links = through
    ? [through]
    : data.guardianLinks.filter((row) => row.studentId === student.id && row.status === 'verified');
  return {
    id: student.id,
    name: studentName(data, student),
    institutionalId: memberOf(data, student).institutionalId,
    status: student.status,
    dateOfBirth: student.personal.dateOfBirth,
    ...(through ? { relationship: through.relationship } : {}),
    enrollment: main && enrollmentView(data, main),
    enrollments: enrollmentsOf(data, student.id).map((row) => enrollmentView(data, row)),
    achievements: student.achievements.filter((row) => !row.withdrawnReason),
    guardians: links.map(({ name, relationship, primary }) => ({ name, relationship, primary })),
  };
}

export const linksInForce = (data: Dataset, { session }: Context) =>
  data.guardianLinks.filter(
    (row) => row.memberId === session.membership!.id && row.status === 'verified',
  );

/**
 * The student someone may ask about: themself, or a child whose link is in force. "self" stands
 * for the signed-in student, so that a student never has to name anybody. The ID in an address
 * only chooses among the records this person may read; it never opens one.
 */
export function ownStudent(context: Context, data: Dataset, studentId: unknown) {
  const self = holdsRole(context, 'student')
    ? studentOfMember(data, context.session.membership!.id)
    : undefined;
  if (self && (studentId === 'self' || studentId === self.id)) return self;
  const linked =
    holdsRole(context, 'guardian') &&
    linksInForce(data, context).some((row) => row.studentId === studentId);
  return linked ? data.students.find((row) => row.id === studentId) : undefined;
}

export const ownRecordHandlers = [
  http.get(url('/me/student'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!holdsRole(context, 'student')) return forbidden();
    const data = context.read();
    const student = studentOfMember(data, context.session.membership!.id);
    return student ? HttpResponse.json(ownView(data, student)) : missing();
  }),

  http.get(url('/me/children'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!holdsRole(context, 'guardian')) return forbidden();
    const data = context.read();
    const links = context.empty ? [] : linksInForce(data, context);
    return HttpResponse.json(
      links.map((link) =>
        ownView(
          data,
          data.students.find((row) => row.id === link.studentId)!,
          link,
        ),
      ),
    );
  }),

  http.get(url('/me/children/:studentId'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!holdsRole(context, 'guardian')) return forbidden();
    const data = context.read();
    const link = linksInForce(data, context).find((row) => row.studentId === info.params.studentId);
    const student = link && data.students.find((row) => row.id === link.studentId);
    return student ? HttpResponse.json(ownView(data, student, link)) : missing();
  }),
];
