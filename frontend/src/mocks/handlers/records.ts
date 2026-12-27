import { http, HttpResponse } from 'msw';
import type {
  ImportCheck,
  ImportKind,
  ImportPreview,
  ImportRequest,
  ImportRow,
  ImportRun,
  MemberInput,
  Permission,
  Session,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import {
  importColumns,
  importNeeds,
  maxImportFileName,
  studentImportKinds,
} from '@/platform/imports/columns';
import { clock } from '../clock';
import { audit } from '../data/audit';
import { actorName, plain } from '../data/names';
import type { AuditRow, Dataset } from '../data/types';
import { bodyOf, nextId, open, paginate, problem, queryOf, url, type Context } from '../http';
import { checkRecord, cleanInput, type Fields, type ListKey } from '../rules/academics';
import { applyStudentRow, isStudentKind, type StudentKind } from '../rules/student-imports';
import { addMember, memberProblems } from './people';

type Values = Record<string, string>;

/** Which column to point at for a problem the rules report by field. */
const columnOf: Record<string, string> = {
  yearId: 'year',
  classId: 'class',
  shiftId: 'shift',
  campusId: 'campus',
  groupId: 'group',
  groupIds: 'groups',
  roomId: 'room',
  classTeacherId: 'class_teacher',
  name: 'name_en',
  title: 'title_en',
  theoryMarks: 'theory_marks',
  practicalMarks: 'practical_marks',
  institutionalId: 'institutional_id',
};

const number = (value: string | undefined) => (/^\d+$/.test(value ?? '') ? Number(value) : -1);
const subjectKinds = [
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
];
const roomKinds = [
  'classroom',
  'science_lab',
  'computer_lab',
  'language_lab',
  'hall',
  'activity_room',
  'other',
];

/** Finds a record by its code. An unknown code is a problem of its own, not an empty field. */
function byCode(
  rows: readonly { id: string; code: string }[],
  value: string | undefined,
  column: string,
  problems: Fields,
) {
  if (!value) return null;
  const found = rows.find((row) => row.code.toLowerCase() === value.toLowerCase());
  if (!found) problems[column] = 'unknown_code';
  return found?.id ?? null;
}

const oneOf = (list: readonly string[], value: string | undefined, column: string, f: Fields) => {
  const found = list.find((item) => item === value?.toLowerCase());
  if (!found) f[column] = value ? 'unknown_value' : 'required';
  return found ?? '';
};

type RecordKind = Exclude<ImportKind, StudentKind>;

function build(data: Dataset, kind: RecordKind, v: Values, problems: Fields) {
  const name = { en: v.name_en ?? '', bn: v.name_bn ?? '' };
  switch (kind) {
    case 'classes':
      return {
        name,
        code: v.code,
        level: number(v.level),
        groupIds: (v.groups ?? '')
          .split(/[;|]/)
          .map((item) => item.trim())
          .filter(Boolean)
          .map((item) => byCode(data.groups, item, 'groups', problems))
          .filter((item) => item !== null),
      };
    case 'sections': {
      const teacher = data.members.find(
        (row) => row.institutionalId.toLowerCase() === v.class_teacher?.toLowerCase(),
      );
      if (v.class_teacher && !teacher) problems.class_teacher = 'unknown_code';
      return {
        yearId: byCode(data.years, v.year, 'year', problems) ?? '',
        classId: byCode(data.classes, v.class, 'class', problems) ?? '',
        shiftId: byCode(data.shifts, v.shift, 'shift', problems) ?? '',
        campusId: byCode(data.campuses, v.campus, 'campus', problems) ?? '',
        groupId: byCode(data.groups, v.group, 'group', problems),
        roomId: byCode(data.rooms, v.room, 'room', problems),
        classTeacherId: teacher?.userId ?? null,
        name,
        code: v.code,
        capacity: number(v.capacity),
      };
    }
    case 'subjects':
      return {
        name,
        code: v.code,
        category: oneOf(subjectKinds, v.category, 'category', problems),
        format: oneOf(['theory', 'practical', 'both'], v.format, 'format', problems),
        theoryMarks: number(v.theory_marks || '0'),
        practicalMarks: number(v.practical_marks || '0'),
      };
    case 'rooms':
      return {
        name,
        code: v.code,
        campusId: byCode(data.campuses, v.campus, 'campus', problems) ?? '',
        building: v.building,
        floor: v.floor,
        capacity: number(v.capacity),
        category: oneOf(roomKinds, v.category, 'category', problems),
        availability: 'available',
      };
    case 'accounts':
      return {
        name,
        institutionalId: v.institutional_id ?? '',
        category: oneOf(['leadership', 'teacher', 'staff'], v.category, 'category', problems),
        title: { en: v.title_en ?? '', bn: v.title_bn ?? '' },
        department: { en: v.department_en ?? '', bn: v.department_bn ?? '' },
        start: 'invited',
      };
  }
}

const listOf: Record<Exclude<RecordKind, 'accounts'>, [ListKey, string]> = {
  classes: ['classes', 'cls'],
  sections: ['sections', 'sec'],
  subjects: ['subjects', 'sub'],
  rooms: ['rooms', 'rom'],
};

/** Adds one record of the school's setup if its rules find nothing wrong with it. */
function applyRecordRow(data: Dataset, kind: RecordKind, values: Values, problems: Fields) {
  const built = build(data, kind, values, problems);
  const input = kind === 'accounts' ? built : cleanInput(listOf[kind][0], built);
  const found =
    kind === 'accounts'
      ? memberProblems(data, input as MemberInput, null)
      : checkRecord(listOf[kind][0], data, input, null);
  for (const [field, code] of Object.entries(found)) problems[columnOf[field] ?? field] ??= code;
  if (Object.keys(problems).length > 0) return;
  if (kind === 'accounts') addMember(data, input as MemberInput, null);
  else {
    const [key, prefix] = listOf[kind];
    (data[key] as unknown[]).push({
      id: nextId(data, prefix),
      version: 1,
      status: 'active',
      ...input,
    });
  }
}

/** The row says something the school already has. Importing the same file again gives only these. */
const repeats = new Set(['duplicate', 'known_student', 'already_enrolled']);

/**
 * Checks the rows in order and adds each good one, so a repeat inside the file
 * is found by the same rule as a repeat of a saved record. A preview runs this
 * on a copy and throws the copy away.
 */
function applyRows(
  data: Dataset,
  session: Session,
  kind: ImportKind,
  rows: readonly ImportRow[],
): ImportCheck[] {
  return rows.map(({ line, values }) => {
    const problems: Fields = {};
    const trimmed = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, String(value).trim()]),
    );
    for (const key of Object.keys(trimmed)) {
      if (!(importColumns[kind] as readonly string[]).includes(key))
        problems[key] = 'unknown_column';
    }
    if (isStudentKind(kind)) {
      if (Object.keys(problems).length === 0) {
        Object.assign(problems, applyStudentRow(data, session, kind, trimmed));
      }
    } else applyRecordRow(data, kind, trimmed, problems);
    const codes = Object.values(problems);
    return {
      line,
      result:
        codes.length === 0
          ? ('valid' as const)
          : codes.every((code) => repeats.has(code))
            ? ('duplicate' as const)
            : ('invalid' as const),
      problems: Object.entries(problems).map(([column, code]) => ({ column, code })),
    };
  });
}

const countsOf = (rows: readonly ImportCheck[]): ImportPreview['counts'] => {
  const count = (result: ImportCheck['result']) =>
    rows.filter((row) => row.result === result).length;
  return {
    total: rows.length,
    valid: count('valid'),
    duplicate: count('duplicate'),
    invalid: count('invalid'),
  };
};

const importers: readonly Permission[] = ['imports.manage', 'students.import'];
const notAllowed = (permission: Permission = 'imports.manage') =>
  problem(403, 'forbidden', `Requires ${permission}`);

/** Importing needs the right to import and the right to add that kind of record by hand. */
async function openImport(info: Parameters<typeof open>[0]) {
  const context = await open(info, null);
  if (context instanceof Response) return context;
  const { session } = context;
  if (!importers.some((permission) => canEverywhere(session, permission))) return notAllowed();
  const body = await bodyOf<ImportRequest>(info.request);
  if (
    !Object.hasOwn(importColumns, String(body.kind)) ||
    !Array.isArray(body.rows) ||
    body.rows.length === 0
  ) {
    return problem(422, 'validation_failed', 'No rows to import', { rows: 'required' });
  }
  if (body.rows.length > 500) {
    return problem(422, 'validation_failed', 'At most 500 rows', { rows: 'too_many' });
  }
  const lacking = importNeeds[body.kind].find((permission) => !canEverywhere(session, permission));
  if (lacking) return notAllowed(lacking);
  if (String(body.fileName ?? '').length > maxImportFileName) {
    return problem(422, 'validation_failed', 'The file name is too long', { fileName: 'too_long' });
  }
  return { context, body };
}

const importHandlers = [
  http.get(url('/imports'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const { session } = context;
    if (!importers.some((permission) => canEverywhere(session, permission))) return notAllowed();
    const data = context.read();
    const students = queryOf(info.request).get('about') === 'students';
    // Student imports and imports of the school's setup are two rights, also in the history.
    const items = data.imports
      .filter(({ kind }) => studentImportKinds.includes(kind) === students)
      .filter(() => canEverywhere(session, students ? 'students.import' : 'imports.manage'))
      .map(({ byId, ...rest }): ImportRun => ({ ...rest, by: actorName(data, byId) }));
    return HttpResponse.json(paginate(context.empty ? [] : items, info.request));
  }),

  http.post(url('/imports/preview'), async (info) => {
    const opened = await openImport(info);
    if (opened instanceof Response) return opened;
    const { context, body } = opened;
    const copy = structuredClone(context.read());
    const rows = applyRows(copy, context.session, body.kind, body.rows);
    return HttpResponse.json({ counts: countsOf(rows), rows });
  }),

  http.post(url('/imports'), async (info) => {
    const opened = await openImport(info);
    if (opened instanceof Response) return opened;
    const { context, body } = opened;
    return context.change((data) => {
      const activity = [...data.activity];
      const rows = applyRows(data, context.session, body.kind, body.rows);
      // Each student has a history of their own. The overview gets one line for the whole file.
      data.activity = activity;
      const counts = countsOf(rows);
      const fileName = String(body.fileName ?? '');
      const run = {
        id: nextId(data, 'imp'),
        kind: body.kind,
        fileName,
        at: clock.now,
        added: counts.valid,
        counts,
        skipped: rows.filter((row) => row.result !== 'valid'),
      };
      data.imports.unshift({ ...run, byId: context.session.user.id });
      const added = body.rows
        .filter((_, index) => rows[index]!.result === 'valid')
        .map(
          (row) => row.values.code ?? row.values.institutional_id ?? row.values.student_id ?? '',
        );
      audit(data, context.session, {
        action: 'imported',
        resource: 'import',
        resourceId: run.id,
        resourceName: plain(fileName),
        changes: [
          { field: 'added', before: null, after: plain(String(counts.valid)) },
          {
            field: 'skipped',
            before: null,
            after: plain(String(counts.duplicate + counts.invalid)),
          },
          ...(added.length > 0
            ? [{ field: 'codes', before: null, after: plain(added.join(', ')) }]
            : []),
        ],
      });
      return HttpResponse.json({ ...run, by: context.session.user.name } satisfies ImportRun, {
        status: 201,
      });
    });
  }),
];

/** Records about students and families need the right to see them, in the history as well. */
const auditNeeds: Partial<Record<AuditRow['resource'], Permission>> = {
  application: 'admissions.view',
  student: 'students.view',
  enrollment: 'students.view',
  promotion: 'students.view',
  guardian_link: 'guardians.view',
  student_document: 'student_documents.view',
  // A reason in these can say why a teacher is away.
  availability: 'timetables.manage',
  cover: 'cover.assign',
  timetable: 'timetables.view',
  curriculum: 'curriculum.view',
  syllabus_progress: 'curriculum.view',
  lesson_plan: 'planning.view',
  homework: 'planning.view',
};

/** Read only on purpose: a wrong entry is answered with a new change, never by editing history. */
const auditHandlers = [
  http.get(url('/audit'), async (info) => {
    const context: Context | Response = await open(info, 'audit.view');
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const q = params.get('q')?.trim().toLowerCase();
    const items = data.audit.filter((row) => {
      const day = row.at.slice(0, 10);
      const actor = actorName(data, row.actorId);
      const needed = auditNeeds[row.resource];
      return (
        (!needed || canEverywhere(context.session, needed)) &&
        (['action', 'resource', 'resourceId', 'actorId'] as const).every(
          (key) => !params.get(key) || row[key] === params.get(key),
        ) &&
        (!params.get('from') || day >= params.get('from')!) &&
        (!params.get('to') || day <= params.get('to')!) &&
        (!q ||
          `${row.resourceName.en} ${row.resourceName.bn} ${actor.en} ${actor.bn} ${row.reason ?? ''}`
            .toLowerCase()
            .includes(q))
      );
    });
    const page = paginate(context.empty ? [] : items, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => ({
        ...row,
        actor: actorName(data, row.actorId),
        institution: data.settings.profile.shortName,
      })),
    });
  }),
];

export const recordHandlers = [...importHandlers, ...auditHandlers];
