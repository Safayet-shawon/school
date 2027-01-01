import { http, HttpResponse } from 'msw';
import type {
  AcademicReadiness,
  AcademicReference,
  AuditAction,
  AuditResource,
  LocalizedText,
  Permission,
  ReferenceItem,
  Scope,
  StatusChange,
  SubjectMapping,
} from '@/api/types';
import { can, canEverywhere, scopesOf } from '@/platform/access/permissions';
import { coversScope, reachesSection } from '@/platform/access/scopes';
import { today } from '../clock';
import { audit, changesBetween } from '../data/audit';
import { visibleAssets } from '../data/asset-views';
import { dependenciesOf, yearClosed } from '../data/links';
import { seesCurriculum } from '../data/curriculum';
import { reachesCourse, sectionBy } from '../data/schedule';
import { seesTimetable } from '../data/timetables';
import { seesPlan } from './planning';
import { mappingName, plain, sectionName } from '../data/names';
import { reachesPlace, sectionOf } from '../data/students';
import type { Dataset } from '../data/types';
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
import {
  checkRecord,
  cleanInput,
  isTeacher,
  sectionsOf,
  type AnyRow,
  type ListKey,
} from '../rules/academics';
import { bodyOf } from '../rules/shape';
import { setupShapes, shapes } from '../rules/record-shapes';

interface Resource {
  path: string;
  key: ListKey;
  resource: AuditResource;
  prefix: string;
  /** Query parameters that match a field of the same name. */
  filters: readonly string[];
}

export const resources: readonly Resource[] = [
  { path: '/campuses', key: 'campuses', resource: 'campus', prefix: 'cmp', filters: [] },
  { path: '/academics/years', key: 'years', resource: 'academic_year', prefix: 'yr', filters: [] },
  {
    path: '/academics/sessions',
    key: 'sessions',
    resource: 'academic_session',
    prefix: 'ses',
    filters: ['yearId'],
  },
  { path: '/academics/terms', key: 'terms', resource: 'term', prefix: 'trm', filters: ['yearId'] },
  { path: '/academics/shifts', key: 'shifts', resource: 'shift', prefix: 'shf', filters: [] },
  { path: '/academics/classes', key: 'classes', resource: 'class', prefix: 'cls', filters: [] },
  { path: '/academics/groups', key: 'groups', resource: 'group', prefix: 'grp', filters: [] },
  {
    path: '/academics/sections',
    key: 'sections',
    resource: 'section',
    prefix: 'sec',
    filters: ['yearId', 'classId', 'shiftId', 'groupId', 'campusId'],
  },
  {
    path: '/academics/subjects',
    key: 'subjects',
    resource: 'subject',
    prefix: 'sub',
    filters: ['category'],
  },
  {
    path: '/academics/subject-mappings',
    key: 'mappings',
    resource: 'subject_mapping',
    prefix: 'map',
    filters: ['yearId', 'classId', 'subjectId'],
  },
  {
    path: '/academics/rooms',
    key: 'rooms',
    resource: 'room',
    prefix: 'rom',
    filters: ['category', 'campusId'],
  },
  {
    path: '/calendar/events',
    key: 'events',
    resource: 'calendar_event',
    prefix: 'evt',
    filters: ['yearId', 'category'],
  },
];

type Row = AnyRow & Record<string, unknown>;

const rowsOf = (data: Dataset, key: ListKey) => data[key] as unknown as Row[];

/** The two lists a scoped administrator can work with. Everything else is shared by the school. */
const scopedLists = new Set<ListKey>(['sections', 'mappings']);

const permissionFor = (key: ListKey, action: 'view' | 'manage'): Permission => {
  if (key === 'events') return `calendar.${action}`;
  if (key === 'campuses') return `settings.${action}`;
  return `academics.${action}`;
};

const labelOf = (data: Dataset, key: ListKey, row: Row): LocalizedText => {
  if (key === 'sections') return sectionName(data, row as never);
  if (key === 'mappings') return mappingName(data, row as never);
  return (key === 'events' ? row.title : row.name) as LocalizedText;
};

const isLocked = (data: Dataset, key: ListKey, row: Row) =>
  row.yearId ? yearClosed(data, row.yearId as string) : key === 'years' && yearClosed(data, row.id);

/** A record as this caller may see it, on every address that returns one. */
function viewOf(context: Context, data: Dataset, { key, resource }: Resource, row: Row) {
  return {
    ...row,
    ...(key === 'mappings' ? ownPart(context, data, row) : {}),
    dependents: usesOf(context, data, resource, row.id).length,
    locked: isLocked(data, key, row),
  };
}

/**
 * The sections and teachers of a subject plan that lie in the caller's part of
 * the school. One plan often spans several shifts, so reaching the plan does not
 * mean reaching everything it names. What someone may change they also see, or
 * saving the plan again would drop the part that was left out.
 */
function ownPart(context: Context, data: Dataset, row: Row) {
  const { sectionIds, teachers, subjectId } = row as unknown as SubjectMapping;
  const scopes = (['academics.view', 'academics.manage'] as const).flatMap((permission) =>
    scopesOf(context.session, permission),
  );
  if (scopes.some((scope) => scope.kind === 'institution')) return { sectionIds, teachers };
  const mine = new Set(
    data.sections
      .filter((section) => scopes.some((scope) => reachesSection(scope, section, subjectId)))
      .map((section) => section.id),
  );
  return {
    sectionIds: sectionIds.filter((id) => mine.has(id)),
    teachers: teachers.filter((item) => mine.has(item.sectionId)),
  };
}

/**
 * What uses a record, as this caller may know it. Each item needs the permission
 * and the scope that opening it would need, so holding one permission for the
 * whole school says nothing about the others. Who holds access needs members.view.
 */
function usesOf(context: Context, data: Dataset, resource: AuditResource, id: string) {
  const found = dependenciesOf(data, resource, id);
  const open = new Set<string>();
  for (const kind of new Set(found.map((item) => item.resource))) {
    const list = resources.find((item) => item.resource === kind);
    if (!list || !can(context.session, permissionFor(list.key, 'view'))) continue;
    for (const row of visible(context, data, list.key, rowsOf(data, list.key))) open.add(row.id);
  }
  const { session } = context;
  if (can(session, 'admissions.view') || can(session, 'admissions.configure')) {
    for (const row of data.cycles) open.add(row.id);
  }
  for (const row of data.enrollments) {
    if (reachesPlace(session, 'students.view', sectionOf(data, row))) open.add(row.id);
  }
  if (can(session, 'timetables.view')) for (const row of data.periodTemplates) open.add(row.id);
  for (const row of data.timetables) if (seesTimetable(data, session, row)) open.add(row.id);
  for (const row of data.curriculums) if (seesCurriculum(data, session, row)) open.add(row.id);
  for (const row of [...data.lessonPlans, ...data.homework]) {
    if (seesPlan(data, session, row)) open.add(row.id);
  }
  for (const row of data.covers) {
    const section = sectionBy(data, row.sectionId);
    if (reachesCourse(session, 'cover.assign', section, row.subjectId)) open.add(row.id);
  }
  for (const row of visibleAssets(data, session)) open.add(row.id);
  const seesAccess = canEverywhere(session, 'members.view');
  return found.filter((item) => (item.resource === 'assignment' ? seesAccess : open.has(item.id)));
}

/** Whether someone's scopes reach a section, or every section a subject plan is about. */
function reaches(data: Dataset, scopes: readonly Scope[], key: ListKey, row: Row, all: boolean) {
  if (key === 'sections') {
    return scopes.some((scope) => reachesSection(scope, row as never));
  }
  const mapping = row as unknown as SubjectMapping;
  const covered = sectionsOf(data, mapping);
  const one = (section: (typeof covered)[number]) =>
    scopes.some((scope) => reachesSection(scope, section, mapping.subjectId));
  if (!all) return covered.some(one);
  // A plan for a whole class also covers sections added later, so the class itself is needed.
  const wanted: Scope =
    mapping.sectionIds.length > 0
      ? { kind: 'subject', subjectId: mapping.subjectId, sectionIds: mapping.sectionIds }
      : { kind: 'classes', classIds: [mapping.classId] };
  return coversScope(scopes, wanted, data.sections);
}

function visible(context: Context, data: Dataset, key: ListKey, rows: Row[]) {
  const permission = permissionFor(key, 'view');
  if (!scopedLists.has(key) || canEverywhere(context.session, permission)) return rows;
  const scopes = scopesOf(context.session, permission);
  return rows.filter((row) => reaches(data, scopes, key, row, false));
}

function mayChange(context: Context, data: Dataset, key: ListKey, row: Row) {
  const permission = permissionFor(key, 'manage');
  if (canEverywhere(context.session, permission)) return true;
  return (
    scopedLists.has(key) && reaches(data, scopesOf(context.session, permission), key, row, true)
  );
}

const outOfScope = () => problem(403, 'forbidden', 'Outside the part of the school you manage');

function sorted(data: Dataset, key: ListKey, rows: Row[]): Row[] {
  const text = (row: Row, field: string) => String(row[field] ?? '');
  const level = (row: Row) =>
    data.classes.find((item) => item.id === (row.classId ?? row.id))?.level ?? 0;
  const by: Partial<Record<ListKey, (a: Row, b: Row) => number>> = {
    years: (a, b) => text(b, 'startsOn').localeCompare(text(a, 'startsOn')),
    terms: (a, b) => text(a, 'startsOn').localeCompare(text(b, 'startsOn')),
    sessions: (a, b) => text(a, 'startsOn').localeCompare(text(b, 'startsOn')),
    events: (a, b) => text(a, 'startsOn').localeCompare(text(b, 'startsOn')),
    shifts: (a, b) => text(a, 'startsAt').localeCompare(text(b, 'startsAt')),
    classes: (a, b) => level(a) - level(b),
    mappings: (a, b) => level(a) - level(b),
    sections: (a, b) => level(a) - level(b) || text(a, 'code').localeCompare(text(b, 'code')),
    subjects: (a, b) => text(a, 'code').localeCompare(text(b, 'code')),
    rooms: (a, b) => text(a, 'code').localeCompare(text(b, 'code'), 'en', { numeric: true }),
  };
  return by[key] ? [...rows].sort(by[key]) : rows;
}

/** Moves that each kind of record allows. */
const moves: Record<'years' | 'events' | 'other', Record<string, readonly string[]>> = {
  years: {
    draft: ['upcoming', 'active', 'archived'],
    upcoming: ['draft', 'active', 'archived'],
    active: ['completed'],
    completed: ['active', 'archived'],
    archived: ['completed', 'draft'],
  },
  events: {
    scheduled: ['cancelled', 'archived'],
    cancelled: ['scheduled', 'archived'],
    archived: ['scheduled'],
  },
  other: { active: ['archived'], archived: ['active'] },
};

/** Changes that go against the plan and therefore need a written reason. */
function needsReason(key: ListKey, row: Row, status: string) {
  if (key === 'events') return status === 'cancelled';
  if (key !== 'years') return false;
  return (
    (status === 'completed' && row.status === 'active' && (row.endsOn as string) > today()) ||
    (status === 'active' && row.status === 'completed')
  );
}

function changeStatus(context: Context, data: Dataset, resource: Resource, row: Row) {
  return ({ status, version, reason }: StatusChange): Response => {
    const { key } = resource;
    const own = key === 'years' || key === 'events' ? key : 'other';
    if (row.version !== version) return stale();
    if (!moves[own][row.status]?.includes(status)) {
      return problem(409, 'conflict', `Cannot go from ${row.status} to ${status}`);
    }
    if (row.yearId && yearClosed(data, row.yearId as string)) return locked();
    if (needsReason(key, row, status) && !reason?.trim()) {
      return problem(422, 'validation_failed', 'A reason is required', { reason: 'required' });
    }
    if (status === 'archived' && key !== 'years') {
      const active = dependenciesOf(data, resource.resource, row.id).filter((item) => item.active);
      if (active.length > 0) return inUse(active.length);
    }
    if (key === 'years' && status === 'active') {
      const other = data.years.find((item) => item.status === 'active');
      if (other) {
        return problem(409, 'conflict', 'Another year is active', { status: 'other_active' });
      }
      if (!data.terms.some((item) => item.yearId === row.id && item.status === 'active')) {
        return problem(422, 'validation_failed', 'Add its terms first', { status: 'no_terms' });
      }
    }
    // Coming back from the archive has to pass the same checks as being added.
    if (row.status === 'archived') {
      const fields = checkRecord(key, data, cleanInput(key, row), row.id);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
    }
    const before = row.status;
    row.status = status;
    row.version += 1;
    if (key === 'events') {
      if (status === 'cancelled') row.cancelReason = reason!.trim();
      if (status === 'scheduled') delete row.cancelReason;
    }
    const action: AuditAction =
      status === 'archived' ? 'archived' : before === 'archived' ? 'restored' : 'status_changed';
    audit(data, context.session, {
      action,
      resource: resource.resource,
      resourceId: row.id,
      resourceName: labelOf(data, key, row),
      changes: [{ field: 'status', before: plain(before), after: plain(status) }],
      reason,
    });
    return HttpResponse.json(viewOf(context, data, resource, row));
  };
}

const stale = () => problem(409, 'stale_record', 'Someone changed this record after you opened it');
const locked = () => problem(409, 'record_locked', 'This academic year is closed');
const inUse = (count: number) => problem(409, 'in_use', 'Used elsewhere', { count: String(count) });
const missing = () => problem(404, 'not_found', 'No such record');

function handlersFor(resource: Resource) {
  const { key, path } = resource;
  const view = permissionFor(key, 'view');
  const manage = permissionFor(key, 'manage');
  const scope = { everywhere: !scopedLists.has(key) };
  // Shared records can be read by anyone who works with one part of the school.
  const readScope = { everywhere: false };

  return [
    http.get(url(path), async (info) => {
      const context = await open(info, view, readScope);
      if (context instanceof Response) return context;
      const data = context.read();
      const params = queryOf(info.request);
      const q = params.get('q')?.trim().toLowerCase();
      const status = params.get('status');
      const [from, to] = [params.get('from'), params.get('to')];
      const rows = visible(context, data, key, rowsOf(data, key)).filter((row) => {
        if (status ? row.status !== status : row.status === 'archived' && key === 'events') {
          return false;
        }
        for (const field of resource.filters) {
          const wanted = params.get(field);
          if (wanted && row[field] !== wanted) return false;
        }
        if (from && (row.endsOn as string) < from) return false;
        if (to && (row.startsOn as string) > to) return false;
        if (!q) return true;
        const label = labelOf(data, key, row);
        return `${label.en} ${label.bn} ${String(row.code ?? '')}`.toLowerCase().includes(q);
      });
      const page = paginate(context.empty ? [] : sorted(data, key, rows), info.request);
      return HttpResponse.json({
        ...page,
        items: page.items.map((row) => viewOf(context, data, resource, row)),
      });
    }),

    http.post(url(path), async (info) => {
      const context = await open(info, manage, scope);
      if (context instanceof Response) return context;
      const input = cleanInput(key, await bodyOf(info.request, setupShapes[key]));
      return context.change((data) => {
        const row = {
          id: nextId(data, resource.prefix),
          version: 1,
          status: key === 'years' ? 'draft' : key === 'events' ? 'scheduled' : 'active',
          ...input,
        } as Row;
        if (!mayChange(context, data, key, row)) return outOfScope();
        const fields = checkRecord(key, data, input, null);
        if (Object.keys(fields).length > 0) return fieldsProblem(fields);
        rowsOf(data, key).push(row);
        audit(data, context.session, {
          action: 'created',
          resource: resource.resource,
          resourceId: row.id,
          resourceName: labelOf(data, key, row),
          changes: changesBetween(data, {}, input),
        });
        return HttpResponse.json(viewOf(context, data, resource, row), { status: 201 });
      });
    }),

    http.get(url(`${path}/:recordId`), async (info) => {
      const context = await open(info, view, readScope);
      if (context instanceof Response) return context;
      const data = context.read();
      const row = visible(context, data, key, rowsOf(data, key)).find(
        (item) => item.id === info.params.recordId,
      );
      return row ? HttpResponse.json(viewOf(context, data, resource, row)) : missing();
    }),

    http.put(url(`${path}/:recordId`), async (info) => {
      const context = await open(info, manage, scope);
      if (context instanceof Response) return context;
      const body = await bodyOf<{ version: number }>(info.request, {
        ...setupShapes[key],
        ...shapes.versionOnly,
      });
      const input = cleanInput(key, body as never);
      return context.change((data) => {
        const row = rowsOf(data, key).find((item) => item.id === info.params.recordId);
        if (!row) return missing();
        // Both where it was and where it would go must lie inside the person's part of the school.
        if (
          !mayChange(context, data, key, row) ||
          !mayChange(context, data, key, { ...row, ...input })
        ) {
          return outOfScope();
        }
        if (row.version !== body.version) return stale();
        if (isLocked(data, key, row)) return locked();
        if (row.status === 'archived') return problem(409, 'conflict', 'Restore it first');
        const fields = checkRecord(key, data, input, row.id);
        if (Object.keys(fields).length > 0) return fieldsProblem(fields);
        const changes = changesBetween(data, row, input);
        if (changes.length > 0) {
          Object.assign(row, input);
          row.version += 1;
          audit(data, context.session, {
            action: 'updated',
            resource: resource.resource,
            resourceId: row.id,
            resourceName: labelOf(data, key, row),
            changes,
          });
        }
        return HttpResponse.json(viewOf(context, data, resource, row));
      });
    }),

    http.delete(url(`${path}/:recordId`), async (info) => {
      const context = await open(info, manage, scope);
      if (context instanceof Response) return context;
      return context.change((data) => {
        const rows = rowsOf(data, key);
        const index = rows.findIndex((item) => item.id === info.params.recordId);
        const row = rows[index];
        if (!row) return missing();
        if (!mayChange(context, data, key, row)) return outOfScope();
        if (isLocked(data, key, row)) return locked();
        const linked = dependenciesOf(data, resource.resource, row.id).length;
        if (linked > 0) return inUse(linked);
        // A year that has started is part of the school's history even if nothing points at it.
        if (key === 'years' && row.status !== 'draft') return locked();
        audit(data, context.session, {
          action: 'deleted',
          resource: resource.resource,
          resourceId: row.id,
          resourceName: labelOf(data, key, row),
        });
        rows.splice(index, 1);
        return new HttpResponse(null, { status: 204 });
      });
    }),

    http.post(url(`${path}/:recordId/status`), async (info) => {
      const context = await open(info, manage, scope);
      if (context instanceof Response) return context;
      const body = await bodyOf<StatusChange>(info.request, shapes.status);
      return context.change((data) => {
        const row = rowsOf(data, key).find((item) => item.id === info.params.recordId);
        if (!row) return missing();
        if (!mayChange(context, data, key, row)) return outOfScope();
        return changeStatus(context, data, resource, row)(body);
      });
    }),
  ];
}

function referenceOf(context: Context, data: Dataset): AcademicReference {
  const item = (row: Record<string, unknown>, extra: readonly string[] = []) =>
    Object.fromEntries(
      ['id', 'name', 'code', 'status', ...extra].map((field) => [field, row[field]]),
    ) as unknown as ReferenceItem;
  const all = (key: ListKey, extra?: readonly string[]) =>
    sorted(data, key, rowsOf(data, key)).map((row) => item(row, extra));
  const range = ['startsOn', 'endsOn'];
  const everywhere = (['academics.view', 'members.view', 'access.delegate'] as const).some(
    (permission) => canEverywhere(context.session, permission),
  );
  const mine = new Set(
    visible(context, data, 'sections', rowsOf(data, 'sections')).map((row) => row.id),
  );
  // Filters and forms about students offer the sections their own permissions reach.
  for (const row of data.sections) {
    if (studentReaders.some((permission) => reachesPlace(context.session, permission, row))) {
      mine.add(row.id);
    }
  }
  const sections = sorted(data, 'sections', rowsOf(data, 'sections'));
  const seesStaff = staffReaders.some((permission) => can(context.session, permission));
  return {
    today: today(),
    activeYearId: data.years.find((row) => row.status === 'active')?.id ?? null,
    defaultSectionCapacity: data.settings.preferences.defaultSectionCapacity,
    campuses: all('campuses'),
    years: all('years', range),
    sessions: all('sessions', ['yearId', 'classIds', ...range]),
    terms: all('terms', ['yearId', ...range]),
    shifts: all('shifts'),
    classes: all('classes', ['groupIds']),
    groups: all('groups'),
    sections: sections
      .filter((row) => everywhere || mine.has(row.id))
      .map((row) => ({
        ...item(row, ['yearId', 'classId', 'groupId', 'shiftId', 'campusId', 'capacity']),
        name: sectionName(data, row as never),
      })),
    subjects: all('subjects'),
    rooms: all('rooms', ['campusId', 'capacity']),
    teachers: data.members
      .filter((member) => seesStaff && isTeacher(data, member.userId))
      .map((member) => ({
        id: member.userId,
        name: data.people[member.userId]!.name,
        code: member.institutionalId,
        status: member.status,
      })),
  };
}

export function readinessOf(data: Dataset): AcademicReadiness {
  const year = data.years.find((row) => row.status === 'active');
  const inYear = <T extends { yearId: string; status: string }>(rows: readonly T[]) =>
    rows.filter((row) => row.yearId === year?.id && row.status === 'active');
  const sections = inYear(data.sections);
  const mappings = inYear(data.mappings);
  const classes = data.classes.filter((row) => row.status === 'active');
  const lessons = mappings.flatMap((mapping) =>
    sectionsOf(data, mapping).map((section) => ({ mapping, section })),
  );
  const shifts = data.shifts.filter((row) => row.status === 'active').length;
  const terms = inYear(data.terms).length;
  const dates = data.events.filter((row) => row.yearId === year?.id).length;
  const kinds = Object.values(data.policies);
  const need = (count: number) => ({ total: Math.max(1, count), missing: count > 0 ? 0 : 1 });
  const count = (rows: readonly unknown[], ready: number) => ({
    total: rows.length,
    missing: rows.length - ready,
  });
  return {
    yearId: year?.id ?? null,
    items: [
      { key: 'year', ...need(year ? 1 : 0) },
      { key: 'terms', ...need(terms) },
      { key: 'shifts', ...need(shifts) },
      {
        key: 'classes',
        ...count(
          classes,
          classes.filter((row) => sections.some((item) => item.classId === row.id)).length,
        ),
      },
      {
        key: 'class_teachers',
        ...count(sections, sections.filter((row) => row.classTeacherId).length),
      },
      { key: 'section_rooms', ...count(sections, sections.filter((row) => row.roomId).length) },
      {
        key: 'subject_mappings',
        ...count(
          classes,
          classes.filter((row) => mappings.some((item) => item.classId === row.id)).length,
        ),
      },
      {
        key: 'subject_teachers',
        ...count(
          lessons,
          lessons.filter(({ mapping, section }) =>
            mapping.teachers.some((item) => item.sectionId === section.id),
          ).length,
        ),
      },
      { key: 'calendar', ...need(dates) },
      // A policy the school has not confirmed is still a demonstration default.
      {
        key: 'policies',
        ...count(kinds, kinds.filter((rows) => !rows[0]!.demonstration).length),
      },
    ],
  };
}

/** These work with students. They need the names of classes and sections, but not of staff. */
const studentReaders: readonly Permission[] = [
  'admissions.view',
  'admissions.review',
  'enrollments.manage',
  'students.view',
  'promotions.manage',
];

const staffReaders: readonly Permission[] = [
  'academics.view',
  'calendar.view',
  'members.view',
  'access.delegate',
  'settings.view',
  'imports.manage',
];

const referenceReaders: readonly Permission[] = [
  ...staffReaders,
  ...studentReaders,
  'admissions.configure',
  'students.import',
  'discipline.view',
];

export const academicHandlers = [
  http.get(url('/academics/reference'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!referenceReaders.some((permission) => can(context.session, permission))) {
      return problem(403, 'forbidden', 'Requires academics.view');
    }
    return HttpResponse.json(referenceOf(context, context.read()));
  }),

  http.get(url('/academics/readiness'), async (info) => {
    const context = await open(info, 'academics.view');
    if (context instanceof Response) return context;
    return HttpResponse.json(readinessOf(context.read()));
  }),

  http.get(url('/dependencies'), async (info) => {
    const params = queryOf(info.request);
    const resource = params.get('resource') as AuditResource;
    const found = resources.find((item) => item.resource === resource);
    const context = await open(info, found ? permissionFor(found.key, 'view') : 'academics.view', {
      everywhere: !found || !scopedLists.has(found.key),
    });
    if (context instanceof Response) return context;
    const data = context.read();
    const id = params.get('id') ?? '';
    const row = found && visible(context, data, found.key, rowsOf(data, found.key));
    if (!row?.some((item) => item.id === id)) return missing();
    return HttpResponse.json(usesOf(context, data, resource, id));
  }),

  ...resources.flatMap(handlersFor),
];
