import { http, HttpResponse } from 'msw';
import type {
  AchievementInput,
  AchievementKind,
  ApplicantDetails,
  DocumentCheck,
  EnrollmentCorrection,
  GuardianLinkInput,
  Permission,
  Session,
  StatusChange,
  StudentAction,
  StudentCorrection,
  StudentDocumentInput,
  StudentEnrollmentInput,
  StudentHistoryPage,
  StudentPersonal,
  StudentProfile,
  StudentStatus,
  VersionedReason,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { isCalendarDay } from '@/shared/calendar-day';
import { latinDigits } from '@/shared/digits';
import { clock, today } from '../clock';
import { audit, changesBetween } from '../data/audit';
import {
  closeEnrollments,
  endRole,
  openEnrollment,
  requestLink,
  startRole,
} from '../data/lifecycle';
import { actorName, plain } from '../data/names';
import {
  documentsOf,
  documentView,
  enrollmentsOf,
  enrollmentView,
  guardianLinkView,
  isOpen,
  mainEnrollment,
  memberOf,
  placeOfApplication,
  reachesPlace,
  reachesStudent,
  registrationView,
  requiredDocuments,
  sectionOf,
  studentName,
  studentSummary,
  visibleEnrollments,
} from '../data/students';
import type { AuditRow, Dataset, StudentRow } from '../data/types';
import {
  fieldsProblem,
  missing,
  nextId,
  open,
  outOfScope,
  paginate,
  problem,
  queryOf,
  reasonNeeded,
  reasonOf,
  reasonProblem,
  stale,
  url,
  type Context,
} from '../http';
import { checkText, type Fields } from '../rules/academics';
import {
  cleanApplicant,
  cleanGuardian,
  guardianProblems,
  personalProblems,
  uploadProblem,
} from '../rules/admissions';
import { cleanId, idProblem, isLastClass, knownStudent, placeProblems } from '../rules/enrollment';
import { without } from '../without';
import { bodyOf, lateBodyOf } from '../rules/shape';
import { shapes } from '../rules/record-shapes';

type Info = Parameters<typeof open>[0] & {
  params: Record<string, string | readonly string[] | undefined>;
};

/** The steps a student's status may take. Each one needs a reason. */
export const studentMoves: Record<StudentStatus, readonly StudentStatus[]> = {
  active: ['inactive', 'completed'],
  inactive: ['active'],
  completed: ['alumni', 'active'],
  alumni: ['completed'],
};

/**
 * Finds the student of a request. Outside the part of the school this person may
 * see, the answer is the same as for a student who does not exist.
 */
export function reachStudent(
  data: Dataset,
  { session }: Context,
  studentId: unknown,
  ...needed: Permission[]
): StudentRow | Response {
  const student = data.students.find((row) => row.id === studentId);
  if (!student || !reachesStudent(data, session, 'students.view', student)) return missing();
  return needed.every((permission) => reachesStudent(data, session, permission, student))
    ? student
    : outOfScope();
}

function allowedFor(data: Dataset, session: Session, student: StudentRow): StudentAction[] {
  const may = (permission: Permission) => reachesStudent(data, session, permission, student);
  const actions: StudentAction[] = [];
  if (may('students.manage')) {
    actions.push('correct', 'change_status', 'add_achievement');
    if (may('student_documents.view')) actions.push('add_document', 'check_document');
  }
  if (may('enrollments.manage') && student.status === 'active') actions.push('enroll');
  if (may('guardians.manage') && may('guardians.view')) {
    actions.push('link_guardian', 'verify_guardian');
  }
  return actions;
}

export function profileView(data: Dataset, session: Session, student: StudentRow): StudentProfile {
  const may = (permission: Permission) => reachesStudent(data, session, permission, student);
  const shown = visibleEnrollments(data, session, 'students.view', student.id);
  const files = documentsOf(data, { studentId: student.id });
  return {
    ...studentSummary(data, session, student),
    version: student.version,
    // The account belongs to another screen, with a permission of its own.
    memberId: can(session, 'members.view') ? student.memberId : null,
    personal: student.personal,
    enrollments: shown.map((row) => enrollmentView(data, row)),
    hiddenEnrollments: shown.length < enrollmentsOf(data, student.id).length,
    guardians: may('guardians.view')
      ? data.guardianLinks
          .filter((row) => row.studentId === student.id)
          .map((row) => guardianLinkView(data, row))
          .reverse()
      : null,
    documents: may('student_documents.view') ? files.map((row) => documentView(data, row)) : null,
    missingDocuments: may('student_documents.view')
      ? requiredDocuments(data, student).filter(
          (kind) => !files.some((row) => row.kind === kind && row.status !== 'rejected'),
        )
      : [],
    achievements: student.achievements,
    allowed: allowedFor(data, session, student),
  };
}

const answer = (data: Dataset, { session }: Context, student: StudentRow, status = 200) =>
  HttpResponse.json(profileView(data, session, student), { status });

const cleanPersonal = (body: Partial<StudentPersonal> | undefined): StudentPersonal =>
  without(cleanApplicant(body as Partial<ApplicantDetails> | undefined), 'name');

const listHandlers = [
  http.get(url('/students'), async (info) => {
    const context = await open(info, 'students.view', { everywhere: false });
    if (context instanceof Response) return context;
    const { session } = context;
    const data = context.read();
    const params = queryOf(info.request);
    const q = latinDigits(params.get('q')?.trim().toLowerCase() ?? '');
    const wanted = {
      yearId: params.get('yearId'),
      classId: params.get('classId'),
      groupId: params.get('groupId'),
      shiftId: params.get('shiftId'),
      campusId: params.get('campusId'),
      id: params.get('sectionId'),
    };
    const items = data.students
      .filter((student) => {
        if (!reachesStudent(data, session, 'students.view', student)) return false;
        if (params.get('status') && student.status !== params.get('status')) return false;
        const { en, bn } = studentName(data, student);
        const code = memberOf(data, student).institutionalId;
        return !q || `${en} ${bn} ${code}`.toLowerCase().includes(q);
      })
      .map((student) => ({
        student,
        summary: studentSummary(data, session, student, wanted.yearId),
      }))
      .filter(({ summary }) => {
        const section =
          summary.enrollment &&
          data.sections.find((row) => row.id === summary.enrollment!.placement.section.id);
        return (
          Object.entries(wanted).every(
            ([key, value]) => !value || section?.[key as keyof typeof wanted] === value,
          ) &&
          (!params.get('registration') || summary.registration === params.get('registration')) &&
          (!params.get('guardian') || summary.guardian === params.get('guardian'))
        );
      });
    const byName = (a: (typeof items)[number], b: (typeof items)[number]) =>
      a.summary.name.en.localeCompare(b.summary.name.en) ||
      a.summary.institutionalId.localeCompare(b.summary.institutionalId);
    const sort = params.get('sort');
    if (sort === 'newest') items.reverse();
    else if (sort === 'roll') {
      items.sort(
        (a, b) =>
          (a.summary.enrollment?.roll ?? 1e6) - (b.summary.enrollment?.roll ?? 1e6) || byName(a, b),
      );
    } else items.sort(byName);
    const page = paginate(context.empty ? [] : items, info.request);
    return HttpResponse.json({ ...page, items: page.items.map((item) => item.summary) });
  }),

  http.get(url('/students/:studentId'), async (info) => {
    const context = await open(info, 'students.view', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const student = reachStudent(data, context, info.params.studentId);
    return student instanceof Response ? student : answer(data, context, student);
  }),

  http.get(url('/students/:studentId/registration'), async (info) => {
    const context = await open(info, 'students.view', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const student = reachStudent(data, context, info.params.studentId);
    if (student instanceof Response) return student;
    const main = mainEnrollment(
      data,
      student.id,
      visibleEnrollments(data, context.session, 'students.view', student.id),
    );
    return main ? HttpResponse.json(registrationView(data, student, main)) : missing();
  }),

  http.get(url('/students/:studentId/history'), async (info) => {
    const context = await open(info, 'students.view', { everywhere: false });
    if (context instanceof Response) return context;
    const { session } = context;
    const data = context.read();
    const student = reachStudent(data, context, info.params.studentId);
    if (student instanceof Response) return student;
    const rows = data.audit.filter((row) => knowsAbout(data, session, student, row));
    const page = paginate(context.empty ? [] : rows, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map(({ actorId, resourceId: _, ...row }) => ({
        ...row,
        actor: actorName(data, actorId),
      })),
    } satisfies StudentHistoryPage);
  }),
];

/** One line of the history follows the same rule as the record it is about. */
function knowsAbout(
  data: Dataset,
  session: Session,
  student: StudentRow,
  { resource, resourceId }: AuditRow,
): boolean {
  switch (resource) {
    case 'student':
      return resourceId === student.id;
    case 'enrollment':
      return visibleEnrollments(data, session, 'students.view', student.id).some(
        (row) => row.id === resourceId,
      );
    case 'guardian_link':
      return (
        data.guardianLinks.some((row) => row.id === resourceId && row.studentId === student.id) &&
        reachesStudent(data, session, 'guardians.view', student)
      );
    case 'student_document':
      return (
        documentsOf(data, { studentId: student.id }).some((row) => row.id === resourceId) &&
        reachesStudent(data, session, 'student_documents.view', student)
      );
    case 'application': {
      const own = data.applications.find((row) => row.id === student.applicationId);
      return (
        own?.id === resourceId &&
        reachesPlace(session, 'admissions.view', placeOfApplication(data, own))
      );
    }
    default:
      return false;
  }
}

const recordHandlers = [
  http.put(url('/students/:studentId'), async (info) => {
    const context = await open(info, 'students.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const { body, wrong } = await lateBodyOf<StudentCorrection>(info.request, shapes.student);
    return context.change((data) => {
      const student = reachStudent(data, context, info.params.studentId, 'students.manage');
      if (student instanceof Response) return student;
      if (wrong) return wrong;
      if (student.version !== body.version) return stale();
      const unfit = reasonProblem(body.reason);
      if (unfit) return unfit;
      const member = memberOf(data, student);
      const person = data.people[member.userId]!;
      const name = cleanApplicant({ name: body.name }).name;
      const personal = cleanPersonal(body.personal);
      const institutionalId = cleanId(body.institutionalId);
      const fields = personalProblems(personal);
      checkText(fields, 'name', name);
      const wrongId = idProblem(data, institutionalId, member.id);
      if (wrongId) fields.institutionalId = wrongId;
      const twin = knownStudent(data, name, personal.dateOfBirth);
      if (twin && twin !== student) fields.name ??= 'known_student';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);

      const blank = Object.fromEntries(Object.keys(student.personal).map((key) => [key, null]));
      const identity = changesBetween(
        data,
        { name: person.name, institutionalId: member.institutionalId },
        { name, institutionalId },
      );
      const changes = [
        ...identity,
        ...changesBetween(data, student.personal, { ...blank, ...personal }),
      ];
      if (changes.length === 0) return answer(data, context, student);
      const reason = reasonOf(body.reason);
      if (!reason) return reasonNeeded();
      person.name = name;
      student.personal = personal;
      student.version += 1;
      audit(data, context.session, {
        action: 'updated',
        resource: 'student',
        resourceId: student.id,
        resourceName: name,
        changes,
        reason,
      });
      // The account shows the same name and ID, so its own history has to say so too.
      if (identity.length > 0) {
        member.institutionalId = institutionalId;
        member.version += 1;
        audit(data, context.session, {
          action: 'updated',
          resource: 'member',
          resourceId: member.id,
          resourceName: name,
          changes: identity,
          reason,
          personal: true,
        });
      }
      return answer(data, context, student);
    });
  }),

  http.post(url('/students/:studentId/status'), async (info) => {
    const context = await open(info, 'students.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<StatusChange>(info.request, shapes.status);
    const status = body.status as StudentStatus;
    return context.change((data) => {
      const student = reachStudent(data, context, info.params.studentId, 'students.manage');
      if (student instanceof Response) return student;
      if (student.version !== body.version) return stale();
      const unfit = reasonProblem(body.reason);
      if (unfit) return unfit;
      if (!studentMoves[student.status].includes(status)) {
        return problem(409, 'conflict', `Cannot go from ${student.status} to ${status}`);
      }
      const running = enrollmentsOf(data, student.id).filter((row) => isOpen(data, row));
      const ends = status === 'inactive' || (status === 'completed' && student.status === 'active');
      if (ends && running.length > 0) {
        // Leaving also ends the enrollment, which is a right of its own.
        if (!reachesStudent(data, context.session, 'enrollments.manage', student)) {
          return outOfScope();
        }
      }
      if (status === 'completed' && student.status === 'active') {
        const last = mainEnrollment(data, student.id);
        if (last && !isLastClass(data, last)) return fieldsProblem({ status: 'not_last_class' });
      }
      const reason = reasonOf(body.reason);
      if (!reason) return reasonNeeded();
      const before = student.status;
      student.status = status;
      student.version += 1;
      if (ends) {
        const closedAs = status === 'completed' ? 'completed' : 'ended';
        closeEnrollments(data, context.session, student, closedAs, reason);
      }
      if (status === 'inactive') {
        endRole(data, context.session, student.memberId, 'student', reason);
      } else if (before === 'inactive') {
        startRole(data, context.session, student.memberId, 'student', reason);
      }
      audit(data, context.session, {
        action: 'status_changed',
        resource: 'student',
        resourceId: student.id,
        resourceName: studentName(data, student),
        changes: [{ field: 'status', before: plain(before), after: plain(status) }],
        reason,
      });
      return answer(data, context, student);
    });
  }),

  http.post(url('/students/:studentId/enrollments'), async (info) => {
    const context = await open(info, 'enrollments.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<StudentEnrollmentInput>(info.request, shapes.studentEnrollment);
    return context.change((data) => {
      const student = reachStudent(data, context, info.params.studentId, 'enrollments.manage');
      if (student instanceof Response) return student;
      if (student.version !== body.version) return stale();
      const unfit = reasonProblem(body.reason);
      if (unfit) return unfit;
      if (student.status !== 'active') {
        return problem(409, 'conflict', 'Only an active student can be enrolled', {
          status: 'inactive',
        });
      }
      const place = {
        sectionId: String(body.sectionId ?? ''),
        sessionId: body.sessionId || null,
        roll: body.roll,
      };
      const fields = placeProblems(data, place, { studentId: student.id });
      const section = data.sections.find((row) => row.id === place.sectionId);
      if (section && !reachesPlace(context.session, 'enrollments.manage', section)) {
        return outOfScope();
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const reason = reasonOf(body.reason);
      if (!reason) return reasonNeeded();
      openEnrollment(data, context.session, student, place, 'manual', reason);
      student.version += 1;
      return answer(data, context, student, 201);
    });
  }),

  /** Another section or roll of the same class and year. Finished enrollments are history. */
  http.put(url('/students/:studentId/enrollments/:enrollmentId'), async (info) => {
    const context = await open(info, 'enrollments.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<EnrollmentCorrection>(info.request, shapes.enrollmentCorrection);
    return context.change((data) => {
      const student = reachStudent(data, context, info.params.studentId, 'enrollments.manage');
      if (student instanceof Response) return student;
      const row = visibleEnrollments(data, context.session, 'students.view', student.id).find(
        (item) => item.id === info.params.enrollmentId,
      );
      if (!row) return missing();
      const from = sectionOf(data, row);
      const to = data.sections.find((item) => item.id === body.sectionId);
      const reaches = [from, to ?? from].every((section) =>
        reachesPlace(context.session, 'enrollments.manage', section),
      );
      if (!reaches) return outOfScope();
      if (row.version !== body.version) return stale();
      const unfit = reasonProblem(body.reason);
      if (unfit) return unfit;
      if (!isOpen(data, row)) {
        return problem(409, 'record_locked', 'A finished enrollment is history');
      }
      const next = { sectionId: String(body.sectionId ?? ''), roll: body.roll };
      const fields = placeProblems(
        data,
        { ...next, sessionId: row.sessionId },
        { studentId: student.id, current: row },
      );
      if (to && (to.yearId !== from.yearId || to.classId !== from.classId)) {
        fields.sectionId = 'other_class';
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const changes = changesBetween(data, row, next);
      if (changes.length === 0) return answer(data, context, student);
      const reason = reasonOf(body.reason);
      if (!reason) return reasonNeeded();
      Object.assign(row, next);
      row.version += 1;
      audit(data, context.session, {
        action: 'updated',
        resource: 'enrollment',
        resourceId: row.id,
        resourceName: studentName(data, student),
        changes,
        reason,
      });
      return answer(data, context, student);
    });
  }),
];

const kinds: readonly AchievementKind[] = ['academic', 'sports', 'culture', 'service', 'other'];

const fileHandlers = [
  http.post(url('/students/:studentId/documents'), async (info) => {
    const context = await open(info, 'students.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<StudentDocumentInput>(info.request, shapes.studentDocument);
    return context.change((data) => {
      const student = reachStudent(
        data,
        context,
        info.params.studentId,
        'students.manage',
        'student_documents.view',
      );
      if (student instanceof Response) return student;
      if (student.version !== body.version) return stale();
      const { kind, contentType, size } = body;
      const wrong = uploadProblem({ kind, contentType, size });
      if (wrong) return fieldsProblem({ document: wrong });
      const id = nextId(data, 'doc');
      data.documents.push({
        id,
        kind,
        contentType,
        size,
        status: 'submitted',
        receivedAt: clock.now,
        applicationId: null,
        studentId: student.id,
      });
      student.version += 1;
      audit(data, context.session, {
        action: 'created',
        resource: 'student_document',
        resourceId: id,
        resourceName: studentName(data, student),
        changes: [{ field: 'document', before: null, after: plain(kind) }],
      });
      return answer(data, context, student, 201);
    });
  }),

  http.post(url('/students/:studentId/documents/:documentId'), async (info) => {
    const context = await open(info, 'students.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<DocumentCheck>(info.request, shapes.documentCheck);
    return context.change((data) => {
      const student = reachStudent(
        data,
        context,
        info.params.studentId,
        'students.manage',
        'student_documents.view',
      );
      if (student instanceof Response) return student;
      const file = documentsOf(data, { studentId: student.id }).find(
        (row) => row.id === info.params.documentId,
      );
      if (!file) return missing();
      if (student.version !== body.version) return stale();
      const unfit = reasonProblem(body.note, 'note');
      if (unfit) return unfit;
      if (body.status !== 'verified' && body.status !== 'rejected') {
        return fieldsProblem({ status: 'unknown_value' });
      }
      const note = reasonOf(body.note);
      if (body.status === 'rejected' && !note) return fieldsProblem({ note: 'required' });
      const before = file.status;
      file.status = body.status;
      file.checkedById = context.session.user.id;
      file.checkedAt = clock.now;
      if (note) file.note = note;
      else delete file.note;
      student.version += 1;
      audit(data, context.session, {
        action: body.status,
        resource: 'student_document',
        resourceId: file.id,
        resourceName: studentName(data, student),
        changes: [
          { field: 'document', before: null, after: plain(file.kind) },
          { field: 'status', before: plain(before), after: plain(file.status) },
        ],
        reason: note,
      });
      return answer(data, context, student);
    });
  }),

  http.post(url('/students/:studentId/achievements'), async (info) => {
    const context = await open(info, 'students.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const { body, wrong } = await lateBodyOf<AchievementInput>(info.request, shapes.achievement);
    return context.change((data) => {
      const student = reachStudent(data, context, info.params.studentId, 'students.manage');
      if (student instanceof Response) return student;
      if (wrong) return wrong;
      const unfit = reasonProblem(body.note, 'note');
      if (unfit) return unfit;
      const title = cleanApplicant({ name: body.title }).name;
      const fields: Fields = {};
      checkText(fields, 'title', title);
      if (!kinds.includes(body.kind)) fields.kind = 'required';
      if (!isCalendarDay(body.awardedOn)) fields.awardedOn = 'required';
      else if (body.awardedOn > today()) fields.awardedOn = 'future';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const same = student.achievements.some(
        (row) =>
          !row.withdrawnReason &&
          row.awardedOn === body.awardedOn &&
          row.title.en.toLowerCase() === title.en.toLowerCase(),
      );
      if (same) return fieldsProblem({ title: 'duplicate' });
      student.achievements.unshift({
        id: nextId(data, 'ach'),
        version: 1,
        title,
        kind: body.kind,
        awardedOn: body.awardedOn,
        note: reasonOf(body.note),
      });
      student.version += 1;
      audit(data, context.session, {
        action: 'updated',
        resource: 'student',
        resourceId: student.id,
        resourceName: studentName(data, student),
        changes: [{ field: 'achievement', before: null, after: title }],
      });
      return answer(data, context, student, 201);
    });
  }),

  http.post(
    url('/students/:studentId/achievements/:achievementId/withdraw'),
    async (info: Info) => {
      const context = await open(info, 'students.manage', { everywhere: false });
      if (context instanceof Response) return context;
      const body = await bodyOf<VersionedReason>(info.request, shapes.versionedReason);
      return context.change((data) => {
        const student = reachStudent(data, context, info.params.studentId, 'students.manage');
        if (student instanceof Response) return student;
        const row = student.achievements.find((item) => item.id === info.params.achievementId);
        if (!row) return missing();
        if (row.version !== body.version) return stale();
        const unfit = reasonProblem(body.reason);
        if (unfit) return unfit;
        if (row.withdrawnReason) return problem(409, 'conflict', 'Already withdrawn');
        const reason = reasonOf(body.reason);
        if (!reason) return reasonNeeded();
        row.withdrawnReason = reason;
        row.version += 1;
        student.version += 1;
        audit(data, context.session, {
          action: 'updated',
          resource: 'student',
          resourceId: student.id,
          resourceName: studentName(data, student),
          changes: [{ field: 'achievement', before: row.title, after: null }],
          reason,
        });
        return answer(data, context, student);
      });
    },
  ),

  http.post(url('/students/:studentId/guardian-links'), async (info) => {
    const context = await open(info, 'guardians.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<GuardianLinkInput>(info.request, shapes.guardianLink);
    return context.change((data) => {
      const student = reachStudent(
        data,
        context,
        info.params.studentId,
        'guardians.manage',
        'guardians.view',
      );
      if (student instanceof Response) return student;
      const contact = cleanGuardian(body);
      const fields = guardianProblems(contact);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const digits = (value: string) => value.replace(/\D/g, '');
      const same = data.guardianLinks.some(
        (row) =>
          row.studentId === student.id &&
          ['pending', 'verified'].includes(row.status) &&
          row.relationship === contact.relationship &&
          digits(row.phone) === digits(contact.phone),
      );
      if (same) return fieldsProblem({ phone: 'duplicate' });
      const link = requestLink(data, context.session, student, contact);
      return HttpResponse.json(guardianLinkView(data, link), { status: 201 });
    });
  }),
];

export const studentHandlers = [...listHandlers, ...recordHandlers, ...fileHandlers];
