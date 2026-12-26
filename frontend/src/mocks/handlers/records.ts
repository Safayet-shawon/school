import { http, HttpResponse } from 'msw';
import type {
  ImportCheck,
  ImportKind,
  ImportPreview,
  ImportRequest,
  ImportRow,
  ImportRun,
  MemberInput,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { clock } from '../clock';
import { audit } from '../data/audit';
import { plain } from '../data/names';
import type { Dataset } from '../data/types';
import { bodyOf, nextId, open, paginate, problem, queryOf, url, type Context } from '../http';
import { checkRecord, cleanInput, type Fields, type ListKey } from '../rules/academics';
import { addMember, memberProblems } from './people';

type Values = Record<string, string>;

/** The columns of each template. Anything else, a password column above all, is refused. */
const columns: Record<ImportKind, readonly string[]> = {
  classes: ['code', 'name_en', 'name_bn', 'level', 'groups'],
  sections: [
    'year',
    'class',
    'code',
    'name_en',
    'name_bn',
    'shift',
    'campus',
    'group',
    'capacity',
    'room',
    'class_teacher',
  ],
  subjects: ['code', 'name_en', 'name_bn', 'category', 'format', 'theory_marks', 'practical_marks'],
  rooms: ['code', 'name_en', 'name_bn', 'campus', 'building', 'floor', 'capacity', 'category'],
  accounts: [
    'institutional_id',
    'name_en',
    'name_bn',
    'category',
    'title_en',
    'title_bn',
    'department_en',
    'department_bn',
  ],
};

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

function build(data: Dataset, kind: ImportKind, v: Values, problems: Fields) {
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

const listOf: Record<Exclude<ImportKind, 'accounts'>, [ListKey, string]> = {
  classes: ['classes', 'cls'],
  sections: ['sections', 'sec'],
  subjects: ['subjects', 'sub'],
  rooms: ['rooms', 'rom'],
};

/**
 * Checks the rows in order and adds each good one, so a repeat inside the file
 * is found by the same rule as a repeat of a saved record. A preview runs this
 * on a copy and throws the copy away.
 */
function applyRows(data: Dataset, kind: ImportKind, rows: readonly ImportRow[]): ImportCheck[] {
  return rows.map(({ line, values }) => {
    const problems: Fields = {};
    const trimmed = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, String(value).trim()]),
    );
    for (const key of Object.keys(trimmed)) {
      if (!columns[kind].includes(key)) problems[key] = 'unknown_column';
    }
    const built = build(data, kind, trimmed, problems);
    const input = kind === 'accounts' ? built : cleanInput(listOf[kind][0], built);
    const found =
      kind === 'accounts'
        ? memberProblems(data, input as MemberInput, null)
        : checkRecord(listOf[kind][0], data, input, null);
    for (const [field, code] of Object.entries(found)) problems[columnOf[field] ?? field] ??= code;
    const codes = Object.values(problems);
    if (codes.length === 0) {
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
    return {
      line,
      result:
        codes.length === 0
          ? ('valid' as const)
          : codes.every((code) => code === 'duplicate')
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

/** Importing needs the right to import and the right to add that kind of record by hand. */
async function openImport(info: Parameters<typeof open>[0]) {
  const context = await open(info, 'imports.manage');
  if (context instanceof Response) return context;
  const body = await bodyOf<ImportRequest>(info.request);
  if (!(body.kind in columns) || !Array.isArray(body.rows) || body.rows.length === 0) {
    return problem(422, 'validation_failed', 'No rows to import', { rows: 'required' });
  }
  if (body.rows.length > 500) {
    return problem(422, 'validation_failed', 'At most 500 rows', { rows: 'too_many' });
  }
  const needed = body.kind === 'accounts' ? 'members.manage' : 'academics.manage';
  if (!canEverywhere(context.session, needed)) {
    return problem(403, 'forbidden', `Requires ${needed}`);
  }
  return { context, body };
}

const importHandlers = [
  http.get(url('/imports'), async (info) => {
    const context = await open(info, 'imports.manage');
    if (context instanceof Response) return context;
    const data = context.read();
    const items = data.imports.map(({ byId, ...rest }): ImportRun => ({
      ...rest,
      by: data.people[byId]!.name,
    }));
    return HttpResponse.json(paginate(context.empty ? [] : items, info.request));
  }),

  http.post(url('/imports/preview'), async (info) => {
    const opened = await openImport(info);
    if (opened instanceof Response) return opened;
    const { context, body } = opened;
    const rows = applyRows(structuredClone(context.read()), body.kind, body.rows);
    return HttpResponse.json({ counts: countsOf(rows), rows });
  }),

  http.post(url('/imports'), async (info) => {
    const opened = await openImport(info);
    if (opened instanceof Response) return opened;
    const { context, body } = opened;
    return context.change((data) => {
      const rows = applyRows(data, body.kind, body.rows);
      const counts = countsOf(rows);
      const fileName = String(body.fileName ?? '').slice(0, 120);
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
        .map((row) => row.values.code ?? row.values.institutional_id ?? '');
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
      const actor = data.people[row.actorId]!.name;
      return (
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
        actor: data.people[row.actorId]!.name,
        institution: data.settings.profile.shortName,
      })),
    });
  }),
];

export const recordHandlers = [...importHandlers, ...auditHandlers];
