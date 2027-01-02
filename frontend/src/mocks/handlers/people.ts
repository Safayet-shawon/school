import { http, HttpResponse } from 'msw';
import type {
  AccessRequest,
  AssignmentRecord,
  AssignmentStatus,
  AuditChange,
  LocalizedText,
  Member,
  MemberDetail,
  MemberInput,
  MemberStatusChange,
  MemberUpdate,
  Permission,
  ReasonOnly,
  RoleDefinition,
  RoleId,
  RoleUpdate,
  Scope,
  UserCategory,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { workspaceOfRole } from '@/platform/navigation/workspaces';
import { coversScope, neverDelegated } from '@/platform/access/scopes';
import { everything, isFamily, roleFits, roleTemplates } from '../access';
import { clock, today } from '../clock';
import { audit, changesBetween } from '../data/audit';
import { nameOfId, plain } from '../data/names';
import { reachesStudent, studentOfMember, titleOf } from '../data/students';
import {
  assignmentsInForce,
  grantsOf,
  grantsWhenOpen,
  holdsIn,
  ownScopes,
  sessionFor,
} from '../data/sessions';
import { readDataset } from '../data/store';
import type { AssignmentRow, Dataset, MemberRow } from '../data/types';
import { institutions } from '../fixtures/institutions';
import {
  fieldsProblem,
  nextId,
  open,
  paginate,
  problem,
  queryOf,
  url,
  type Context,
} from '../http';
import { checkCode, checkText, type Fields } from '../rules/academics';
import {
  escalations,
  leavesNobody,
  notAssignable,
  outranks,
  permissionsOfRole,
  refusalsFor,
  withoutGrants,
} from '../rules/access';
import { bodyOf } from '../rules/shape';
import { shapes } from '../rules/record-shapes';

const stale = () =>
  problem(409, 'stale_record', 'Someone changed this account after you opened it');
const missing = () => problem(404, 'not_found', 'No such account');
const escalation = (title: string, fields?: Record<string, string>) =>
  problem(403, 'escalation', title, fields);

const roleIds = Object.keys(roleTemplates) as RoleId[];

export const roleNames: Record<RoleId, LocalizedText> = {
  school_admin: { en: 'Full administrator', bn: 'পূর্ণ প্রশাসক' },
  delegated_admin: { en: 'Delegated administrator', bn: 'ভারপ্রাপ্ত প্রশাসক' },
  principal: { en: 'Principal', bn: 'অধ্যক্ষ' },
  assistant_head: { en: 'Assistant head', bn: 'সহকারী প্রধান' },
  class_teacher: { en: 'Class teacher', bn: 'শ্রেণি শিক্ষক' },
  subject_teacher: { en: 'Subject teacher', bn: 'বিষয় শিক্ষক' },
  exam_controller: { en: 'Examination controller', bn: 'পরীক্ষা নিয়ন্ত্রক' },
  student: { en: 'Student', bn: 'শিক্ষার্থী' },
  guardian: { en: 'Guardian', bn: 'অভিভাবক' },
  finance: { en: 'Accountant', bn: 'হিসাবরক্ষক' },
  inventory: { en: 'Inventory officer', bn: 'স্টোর কর্মকর্তা' },
  procurement: { en: 'Purchasing officer', bn: 'ক্রয় কর্মকর্তা' },
  cashier: { en: 'Shop cashier', bn: 'দোকানের ক্যাশিয়ার' },
  hr: { en: 'HR officer', bn: 'মানবসম্পদ কর্মকর্তা' },
  campus_services: { en: 'Campus services', bn: 'ক্যাম্পাস সেবা' },
  general_staff: { en: 'General staff', bn: 'সাধারণ কর্মী' },
};

function scopeText(data: Dataset, scope: Scope): LocalizedText {
  const names = (ids: readonly string[]) => {
    const found = ids.map((id) => nameOfId(data, id) ?? plain(id));
    return {
      en: found.map((item) => item.en).join('; '),
      bn: found.map((item) => item.bn).join('; '),
    };
  };
  switch (scope.kind) {
    case 'institution':
      return { en: 'Whole school', bn: 'পুরো স্কুল' };
    case 'campus':
      return names([scope.campusId]);
    case 'shift':
      return names([scope.shift]);
    case 'year':
      return names([scope.yearId]);
    case 'classes':
      return names(scope.classIds);
    case 'sections':
      return names(scope.sectionIds);
    case 'subject':
      return names([scope.subjectId, ...scope.sectionIds]);
  }
}

function statusOf(data: Dataset, row: AssignmentRow): AssignmentStatus {
  if (row.revokedAt) return 'revoked';
  if (row.delegation && row.delegation.endsOn < today()) return 'expired';
  const member = data.members.find((item) => item.id === row.memberId)!;
  if (member.status !== 'active' || !roleFits(member.category, row.role)) return 'paused';
  if (row.delegation) {
    const { grantedBy, permissions } = row.delegation;
    const some = permissions.some((permission) => holdsIn(data)(grantedBy, permission, row.scope));
    if (!some) return 'paused';
  }
  return 'active';
}

function assignmentView(data: Dataset, row: AssignmentRow): AssignmentRecord {
  const member = data.members.find((item) => item.id === row.memberId)!;
  const nameOf = (id: string) => data.people[id]!.name;
  return {
    id: row.id,
    memberId: row.memberId,
    person: nameOf(member.userId),
    role: row.role,
    scope: row.scope,
    status: statusOf(data, row),
    ...(row.delegation
      ? { permissions: row.delegation.permissions, endsOn: row.delegation.endsOn }
      : {}),
    grantedBy: row.grantedById ? nameOf(row.grantedById) : null,
    grantedAt: row.grantedAt,
    ...(row.grantReason ? { grantReason: row.grantReason } : {}),
    ...(row.revokedAt
      ? {
          revokedAt: row.revokedAt,
          revokedBy: nameOf(row.revokedById!),
          revokeReason: row.revokeReason ?? '',
        }
      : {}),
  };
}

const rowsOf = (data: Dataset, member: MemberRow) =>
  data.assignments.filter((item) => item.memberId === member.id);

const inForce = (data: Dataset, member: MemberRow) => assignmentsInForce(data, member.id, today());

function memberView(data: Dataset, member: MemberRow): Member {
  return {
    ...member,
    title: titleOf(data, member),
    name: data.people[member.userId]!.name,
    roles: [...new Set(inForce(data, member).map((item) => item.role))],
  };
}

/** The other schools this caller administers. Nothing is ever said about any further school. */
function sharedSchools(context: Context) {
  return institutions
    .filter((item) => item.slug !== context.slug)
    .flatMap((item) => {
      const read = (slug: string) => readDataset(context.owner, slug);
      const session = sessionFor(read, item.slug, context.session.user.id, today());
      return session && canEverywhere(session, 'members.manage') ? [read(item.slug)] : [];
    });
}

interface Linkable {
  userId: string;
  name: LocalizedText;
  institutions: LocalizedText[];
}

/**
 * Who may be given an account here because another of the caller's schools
 * already knows them: active staff only. The list people choose from and the
 * request that links someone both use this, so they can never disagree.
 */
function linkable(context: Context): Map<string, Linkable> {
  const found = new Map<string, Linkable>();
  for (const other of sharedSchools(context)) {
    for (const { userId, status, category } of other.members) {
      if (status !== 'active' || isFamily(category)) continue;
      const entry = found.get(userId) ?? {
        userId,
        name: other.people[userId]!.name,
        institutions: [],
      };
      entry.institutions.push(other.settings.profile.shortName);
      found.set(userId, entry);
    }
  }
  return found;
}

function detailView(context: Context, data: Dataset, member: MemberRow): MemberDetail {
  const active = member.status === 'active' ? inForce(data, member) : [];
  const student = studentOfMember(data, member.id);
  const sources = active.map((item) => ({ id: item.id, grants: grantsOf(data, [item]) }));
  return {
    ...memberView(data, member),
    isSelf: member.userId === context.session.user.id,
    manageable: outranks(data, context.session.user.id, inForce(data, member)),
    assignments: rowsOf(data, member)
      .map((row) => assignmentView(data, row))
      .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt)),
    effective: grantsOf(data, active).map((grant) => ({
      ...grant,
      sources: sources
        .filter((item) =>
          item.grants.some(
            (own) =>
              own.permission === grant.permission &&
              JSON.stringify(own.scope) === JSON.stringify(grant.scope),
          ),
        )
        .map((item) => item.id),
    })),
    classTeacherOf: data.sections
      .filter((row) => row.classTeacherId === member.userId && row.status === 'active')
      .map((row) => row.id),
    teaches: data.mappings
      .filter((row) => row.status === 'active')
      .flatMap((row) =>
        row.teachers
          .filter((item) => item.teacherId === member.userId)
          .map((item) => ({ subjectId: row.subjectId, sectionId: item.sectionId })),
      ),
    ...(student && reachesStudent(data, context.session, 'students.view', student)
      ? { studentId: student.id }
      : {}),
    otherInstitutions: sharedSchools(context)
      .filter((other) => other.members.some((row) => row.userId === member.userId))
      .map((other) => other.settings.profile.name),
  };
}

const categories: readonly UserCategory[] = [
  'leadership',
  'teacher',
  'staff',
  'student',
  'guardian',
];

export function memberProblems(
  data: Dataset,
  input: Omit<MemberInput, 'start' | 'existingUserId'>,
  current: MemberRow | null,
): Fields {
  const fields: Fields = {};
  checkText(fields, 'name', input.name);
  // What a student or a guardian is called follows from the enrollment and the link.
  if (!isFamily(current?.category)) checkText(fields, 'title', input.title);
  checkCode(fields, 'institutionalId', input.institutionalId);
  if (!categories.includes(input.category)) fields.category = 'required';
  // Student and guardian accounts begin with an enrollment or a verified link, not here.
  else if (isFamily(input.category) && current?.category !== input.category) {
    fields.category = 'by_admission';
  } else if (isFamily(current?.category) && current!.category !== input.category) {
    fields.category = 'on_profile';
  }
  // Their name and ID are part of an official record, so they are corrected there.
  if (current?.category === 'student') {
    const name = data.people[current.userId]!.name;
    if (JSON.stringify(trimmed(input.name)) !== JSON.stringify(name)) fields.name = 'on_profile';
    if (input.institutionalId?.trim().toUpperCase() !== current.institutionalId) {
      fields.institutionalId = 'on_profile';
    }
  }
  const id = input.institutionalId?.trim().toUpperCase();
  if (
    !fields.institutionalId &&
    data.members.some((row) => row !== current && row.institutionalId.toUpperCase() === id)
  ) {
    fields.institutionalId = 'duplicate';
  }
  return fields;
}

const trimmed = (text: LocalizedText | undefined): LocalizedText => ({
  en: text?.en?.trim() ?? '',
  bn: text?.bn?.trim() ?? '',
});

const memberFields = (input: MemberUpdate | MemberInput) => ({
  institutionalId: input.institutionalId?.trim().toUpperCase() ?? '',
  category: input.category,
  title: trimmed(input.title),
  department: trimmed(input.department),
});

export function addMember(
  data: Dataset,
  input: MemberInput,
  person: { id: string; name: LocalizedText } | null,
): MemberRow {
  const userId = person?.id ?? `usr_${data.institution}_${data.created + 1}`;
  const member: MemberRow = {
    id: nextId(data, 'mbr'),
    userId,
    version: 1,
    ...memberFields(input),
    status: input.start === 'active' ? 'active' : 'invited',
  };
  data.people[userId] = { id: userId, name: person?.name ?? trimmed(input.name) };
  data.members.push(member);
  return member;
}

const tell = (data: Dataset, userId: string, title: LocalizedText) =>
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'access',
    title,
    at: clock.now,
    target: 'overview',
    to: { userId },
  });

const memberHandlers = [
  http.get(url('/members'), async (info) => {
    const context = await open(info, 'members.view');
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const q = params.get('q')?.trim().toLowerCase();
    const items = data.members
      .map((member) => memberView(data, member))
      .filter(
        (member) =>
          (!params.get('status') || member.status === params.get('status')) &&
          (!params.get('category') || member.category === params.get('category')) &&
          (!params.get('role') || member.roles.includes(params.get('role') as RoleId)) &&
          (params.get('assignable') !== 'true' ||
            (member.status !== 'suspended' && !isFamily(member.category))) &&
          (!q ||
            [
              member.name.en,
              member.name.bn,
              member.institutionalId,
              member.title.en,
              member.title.bn,
              member.department.en,
              member.department.bn,
            ].some((value) => value.toLowerCase().includes(q))),
      )
      .sort((a, b) => a.name.en.localeCompare(b.name.en));
    return HttpResponse.json(paginate(context.empty ? [] : items, info.request));
  }),

  http.get(url('/members/linkable'), async (info) => {
    const context = await open(info, 'members.manage');
    if (context instanceof Response) return context;
    const here = new Set(context.read().members.map((row) => row.userId));
    const q = queryOf(info.request).get('q')?.trim().toLowerCase();
    const found = [...linkable(context).values()].filter(
      ({ userId, name }) =>
        !here.has(userId) && (!q || `${name.en} ${name.bn}`.toLowerCase().includes(q)),
    );
    return HttpResponse.json(found.slice(0, 50));
  }),

  http.post(url('/members'), async (info) => {
    const context = await open(info, 'members.manage');
    if (context instanceof Response) return context;
    const input = await bodyOf<MemberInput>(info.request, shapes.member);
    const known = input.existingUserId ? linkable(context).get(input.existingUserId) : null;
    // One answer for "unknown", "at a school you do not administer" and "may not be linked".
    if (known === undefined) return missing();
    return context.change((data) => {
      const fields = memberProblems(data, { ...input, name: known?.name ?? input.name }, null);
      if (known && data.members.some((row) => row.userId === known.userId)) {
        fields.existingUserId = 'duplicate';
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const member = addMember(data, input, known && { id: known.userId, name: known.name });
      audit(data, context.session, {
        action: member.status === 'invited' ? 'invited' : 'created',
        resource: 'member',
        resourceId: member.id,
        resourceName: data.people[member.userId]!.name,
        changes: changesBetween(data, {}, { ...memberFields(input), status: member.status }),
      });
      return HttpResponse.json(detailView(context, data, member), { status: 201 });
    });
  }),

  http.get(url('/members/:memberId'), async (info) => {
    const context = await open(info, 'members.view');
    if (context instanceof Response) return context;
    const data = context.read();
    const member = data.members.find((row) => row.id === info.params.memberId);
    return member ? HttpResponse.json(detailView(context, data, member)) : missing();
  }),

  http.put(url('/members/:memberId'), async (info) => {
    const context = await open(info, 'members.manage');
    if (context instanceof Response) return context;
    const input = await bodyOf<MemberUpdate>(info.request, shapes.memberUpdate);
    return context.change((data) => {
      const member = data.members.find((row) => row.id === info.params.memberId);
      if (!member) return missing();
      if (!outranks(data, context.session.user.id, inForce(data, member))) {
        return escalation('This person holds access you do not have');
      }
      if (member.version !== input.version) return stale();
      const fields = memberProblems(data, input, member);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const person = data.people[member.userId]!;
      const next = { name: trimmed(input.name), ...memberFields(input) };
      if (isFamily(member.category)) next.title = member.title;
      const changes = changesBetween(data, { ...member, name: person.name }, next);
      if (changes.length > 0) {
        const { name, ...rest } = next;
        person.name = name;
        Object.assign(member, rest);
        member.version += 1;
        audit(data, context.session, {
          action: 'updated',
          resource: 'member',
          resourceId: member.id,
          resourceName: name,
          changes,
        });
      }
      return HttpResponse.json(detailView(context, data, member));
    });
  }),

  http.post(url('/members/:memberId/status'), async (info) => {
    const context = await open(info, 'members.manage');
    if (context instanceof Response) return context;
    const { status, version, reason } = await bodyOf<MemberStatusChange>(
      info.request,
      shapes.memberStatus,
    );
    return context.change((data) => {
      const member = data.members.find((row) => row.id === info.params.memberId);
      if (!member) return missing();
      if (member.userId === context.session.user.id) {
        return escalation('Nobody can suspend or reactivate themselves', { status: 'self' });
      }
      if (!outranks(data, context.session.user.id, inForce(data, member))) {
        return escalation('This person holds access you do not have');
      }
      if (member.version !== version) return stale();
      const allowed = member.status === 'active' ? 'suspended' : 'active';
      if (status !== allowed) return problem(409, 'conflict', `Already ${member.status}`);
      if (status === 'suspended' && !reason?.trim()) {
        return problem(422, 'validation_failed', 'A reason is required', { reason: 'required' });
      }
      if (status === 'suspended' && leavesNobody(data, { memberId: member.id })) {
        return problem(409, 'conflict', 'Someone must stay able to manage access', {
          status: 'last_admin',
        });
      }
      const before = member.status;
      member.status = status;
      member.version += 1;
      audit(data, context.session, {
        action: status === 'suspended' ? 'suspended' : 'reactivated',
        resource: 'member',
        resourceId: member.id,
        resourceName: data.people[member.userId]!.name,
        changes: [{ field: 'status', before: plain(before), after: plain(status) }],
        reason,
      });
      return HttpResponse.json(detailView(context, data, member));
    });
  }),

  http.post(url('/members/:memberId/credential-resets'), async (info) => {
    const context = await open(info, 'members.manage');
    if (context instanceof Response) return context;
    const { reason } = await bodyOf<ReasonOnly>(info.request, shapes.reasonOnly);
    return context.change((data) => {
      const member = data.members.find((row) => row.id === info.params.memberId);
      if (!member) return missing();
      if (!outranks(data, context.session.user.id, inForce(data, member))) {
        return escalation('This person holds access you do not have');
      }
      if (!reason?.trim()) {
        return problem(422, 'validation_failed', 'A reason is required', { reason: 'required' });
      }
      // A reset also opens an ID that was locked after wrong passwords.
      delete data.failedLogins[member.institutionalId];
      audit(data, context.session, {
        action: 'credential_reset',
        resource: 'member',
        resourceId: member.id,
        resourceName: data.people[member.userId]!.name,
        reason,
      });
      return HttpResponse.json(
        { reference: nextId(data, 'rst'), simulated: true },
        { status: 202 },
      );
    });
  }),
];

/** Kept as they are, so a school can never lock itself out or widen a delegation by accident. */
const fixedRoles: readonly RoleId[] = ['school_admin', 'principal', 'delegated_admin'];

const roleView = (data: Dataset, id: RoleId): RoleDefinition => ({
  id,
  version: data.roleVersions[id] ?? 1,
  workspace: workspaceOfRole[id],
  permissions: [...permissionsOfRole(data, id)],
  defaultPermissions: [...roleTemplates[id]],
  holders: data.members.filter((member) => inForce(data, member).some((item) => item.role === id))
    .length,
  editable: !fixedRoles.includes(id) && !notAssignable.includes(id),
  assignable: !notAssignable.includes(id),
});

const accessHandlers = [
  http.get(url('/access/roles'), async (info) => {
    const context = await open(info, 'members.view');
    if (context instanceof Response) return context;
    const data = context.read();
    return HttpResponse.json(roleIds.map((id) => roleView(data, id)));
  }),

  http.put(url('/access/roles/:roleId'), async (info) => {
    const context = await open(info, 'access.delegate');
    if (context instanceof Response) return context;
    const id = info.params.roleId as RoleId;
    const input = await bodyOf<RoleUpdate>(info.request, shapes.role);
    return context.change((data) => {
      if (!roleIds.includes(id)) return missing();
      const role = roleView(data, id);
      if (!role.editable) return problem(409, 'conflict', 'This role cannot be changed');
      if (role.version !== input.version) return stale();
      const giver = context.session.user.id;
      const own = data.members.find((row) => row.userId === giver)!;
      if (inForce(data, own).some((item) => item.role === id)) {
        return escalation('Nobody can change a role they hold', { permissions: 'self' });
      }
      const next = everything.filter((permission) => input.permissions.includes(permission));
      const added = next.filter((permission) => !role.permissions.includes(permission));
      const refused = Object.fromEntries(
        added.flatMap((permission: Permission) => {
          if (neverDelegated.includes(permission)) return [[permission, 'never_delegated']];
          const whole = coversScope(
            ownScopes(data, giver, permission),
            { kind: 'institution' },
            data.sections,
          );
          return whole ? [] : [[permission, 'not_held']];
        }),
      );
      if (Object.keys(refused).length > 0) {
        return escalation('A role cannot gain more than you hold', refused);
      }
      if (!next.includes('notices.view')) return fieldsProblem({ permissions: 'notices' });
      if (!input.reason?.trim()) {
        return problem(422, 'validation_failed', 'A reason is required', { reason: 'required' });
      }
      const removed = role.permissions.filter((permission) => !next.includes(permission));
      const changes: AuditChange[] = [
        ...added.map((item) => ({ field: 'permission', before: null, after: plain(item) })),
        ...removed.map((item) => ({ field: 'permission', before: plain(item), after: null })),
      ];
      if (changes.length > 0) {
        data.roleOverrides[id] = next;
        data.roleVersions[id] = role.version + 1;
        audit(data, context.session, {
          action: 'updated',
          resource: 'role',
          resourceId: id,
          resourceName: roleNames[id],
          changes,
          reason: input.reason,
        });
      }
      return HttpResponse.json(roleView(data, id));
    });
  }),

  http.post(url('/access/preview'), async (info) => {
    const context = await open(info, 'access.delegate', { everywhere: false });
    if (context instanceof Response) return context;
    const request = await bodyOf<AccessRequest>(info.request, shapes.access);
    const data = context.read();
    if (!data.members.some((row) => row.id === request.memberId)) return missing();
    const refusals = refusalsFor(data, context.session, request, today());
    const unusable = refusals.some((item) => withoutGrants.has(item.code));
    return HttpResponse.json({
      refusals,
      grants: unusable ? [] : grantsWhenOpen(data, [assignmentFrom('preview', context, request)]),
      workspaceEnabled: data.settings.enabledWorkspaces.includes(workspaceOfRole[request.role]),
    });
  }),

  http.get(url('/access/assignments'), async (info) => {
    const context = await open(info, 'members.view');
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const q = params.get('q')?.trim().toLowerCase();
    const kind = params.get('kind') ?? 'all';
    const items = data.assignments
      .map((row) => assignmentView(data, row))
      .filter(
        (item) =>
          (kind === 'all' || (kind === 'delegation') === (item.role === 'delegated_admin')) &&
          (!params.get('status') || item.status === params.get('status')) &&
          (!params.get('role') || item.role === params.get('role')) &&
          (!q || `${item.person.en} ${item.person.bn}`.toLowerCase().includes(q)),
      )
      .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt));
    return HttpResponse.json(paginate(context.empty ? [] : items, info.request));
  }),

  http.post(url('/access/assignments'), async (info) => {
    const context = await open(info, 'access.delegate', { everywhere: false });
    if (context instanceof Response) return context;
    const request = await bodyOf<AccessRequest>(info.request, shapes.access);
    return context.change((data) => {
      const member = data.members.find((row) => row.id === request.memberId);
      if (!member) return missing();
      const refusals = refusalsFor(data, context.session, request, today());
      if (refusals.length > 0) {
        const fields = Object.fromEntries(
          refusals.map(({ code, permission }) => [permission ?? 'request', code]),
        );
        return refusals.some((item) => escalations.has(item.code))
          ? escalation('More than you may give', fields)
          : problem(422, 'validation_failed', 'This access cannot be given', fields);
      }
      const row = assignmentFrom(nextId(data, 'asg'), context, request);
      data.assignments.push(row);
      audit(data, context.session, {
        action: 'granted',
        resource: 'assignment',
        resourceId: member.id,
        resourceName: data.people[member.userId]!.name,
        changes: [
          { field: 'role', before: null, after: roleNames[row.role] },
          { field: 'scope', before: null, after: scopeText(data, row.scope) },
          ...(row.delegation
            ? [
                {
                  field: 'permissions',
                  before: null,
                  after: plain(row.delegation.permissions.join('; ')),
                },
                { field: 'endsOn', before: null, after: plain(row.delegation.endsOn) },
              ]
            : []),
        ],
        reason: request.reason,
      });
      tell(data, member.userId, {
        en: `You now have access as ${roleNames[row.role].en}`,
        bn: `আপনি এখন ${roleNames[row.role].bn} হিসেবে কাজ করতে পারবেন`,
      });
      return HttpResponse.json(assignmentView(data, row), { status: 201 });
    });
  }),

  http.post(url('/access/assignments/:assignmentId/revoke'), async (info) => {
    const context = await open(info, 'access.delegate', { everywhere: false });
    if (context instanceof Response) return context;
    const { reason } = await bodyOf<ReasonOnly>(info.request, shapes.reasonOnly);
    return context.change((data) => {
      const row = data.assignments.find((item) => item.id === info.params.assignmentId);
      if (!row) return missing();
      const member = data.members.find((item) => item.id === row.memberId)!;
      const giver = context.session.user.id;
      if (member.userId === giver) {
        return escalation('Nobody can end their own access', { request: 'self' });
      }
      const reach = coversScope(
        ownScopes(data, giver, 'access.delegate'),
        row.scope,
        data.sections,
      );
      if (!reach || !outranks(data, giver, [row])) {
        return escalation('This is more access than you hold');
      }
      if (['revoked', 'expired'].includes(statusOf(data, row))) {
        return problem(409, 'conflict', 'This access has already ended');
      }
      if (notAssignable.includes(row.role)) {
        return problem(409, 'conflict', 'Student and guardian access follows admission');
      }
      if (!reason?.trim()) {
        return problem(422, 'validation_failed', 'A reason is required', { reason: 'required' });
      }
      if (leavesNobody(data, { assignmentId: row.id })) {
        return problem(409, 'conflict', 'Someone must stay able to manage access', {
          status: 'last_admin',
        });
      }
      row.revokedAt = clock.now;
      row.revokedById = giver;
      row.revokeReason = reason.trim();
      audit(data, context.session, {
        action: 'revoked',
        resource: 'assignment',
        resourceId: member.id,
        resourceName: data.people[member.userId]!.name,
        changes: [
          { field: 'role', before: roleNames[row.role], after: null },
          { field: 'scope', before: scopeText(data, row.scope), after: null },
        ],
        reason,
      });
      tell(data, member.userId, {
        en: `Your access as ${roleNames[row.role].en} has ended`,
        bn: `${roleNames[row.role].bn} হিসেবে আপনার অনুমতি শেষ হয়েছে`,
      });
      return HttpResponse.json(assignmentView(data, row));
    });
  }),
];

function assignmentFrom(id: string, context: Context, request: AccessRequest): AssignmentRow {
  const { memberId, role, scope, permissions = [], endsOn = '', reason } = request;
  const giver = context.session.user.id;
  return {
    id,
    memberId,
    role,
    scope,
    ...(role === 'delegated_admin'
      ? { delegation: { grantedBy: giver, permissions: [...new Set(permissions)], endsOn } }
      : {}),
    grantedById: giver,
    grantedAt: clock.now,
    ...(reason?.trim() ? { grantReason: reason.trim() } : {}),
  };
}

export const peopleHandlers = [...memberHandlers, ...accessHandlers];
