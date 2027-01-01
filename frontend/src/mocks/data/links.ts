import type { AuditResource, Dependency, LocalizedText } from '@/api/types';
import { today } from '../clock';
import { mappingName, sectionName } from './names';
import { studentName } from './students';
import type { Dataset } from './types';

interface Row {
  id: string;
  status: string;
}

/** Everything that points at a record, so it is never archived or removed from under them. */
export function dependenciesOf(data: Dataset, resource: AuditResource, id: string): Dependency[] {
  const found: Dependency[] = [];
  const add = <T extends Row>(
    kind: AuditResource,
    rows: readonly T[],
    uses: (row: T) => boolean,
    name: (row: T) => LocalizedText,
  ) => {
    for (const row of rows) {
      if (uses(row)) {
        found.push({
          resource: kind,
          id: row.id,
          name: name(row),
          active: row.status === 'active' || row.status === 'scheduled',
        });
      }
    }
  };
  const own = (row: { name: LocalizedText }) => row.name;
  const section = (row: Dataset['sections'][number]) => sectionName(data, row);
  const mapping = (row: Dataset['mappings'][number]) => mappingName(data, row);
  /** Roles limited to this record. An ended one stays as history. */
  const roles = (uses: (scope: Dataset['assignments'][number]['scope']) => boolean) => {
    for (const item of data.assignments) {
      if (!uses(item.scope)) continue;
      const member = data.members.find((row) => row.id === item.memberId)!;
      const ended = item.revokedAt || (item.delegation && item.delegation.endsOn < today());
      found.push({
        resource: 'assignment',
        id: item.id,
        name: data.people[member.userId]!.name,
        active: !ended,
      });
    }
  };

  /** Assets that stand there. One that was disposed of keeps its last place as history. */
  const assets = (uses: (row: Dataset['assets']['records'][number]) => boolean) => {
    for (const row of data.assets.records) {
      if (!uses(row)) continue;
      found.push({
        resource: 'asset',
        id: row.id,
        name: { en: `${row.tag} ${row.name.en}`, bn: `${row.tag} ${row.name.bn}` },
        active: row.disposedAt === null,
      });
    }
  };

  /** Admissions that offer this record. A closed one stays as history. */
  const cycles = (uses: (row: Dataset['cycles'][number]) => boolean) => {
    for (const row of data.cycles) {
      if (!uses(row)) continue;
      const active = row.status !== 'closed';
      found.push({ resource: 'admission_cycle', id: row.id, name: row.name, active });
    }
  };
  /** Who sits or sat in a section. The handler decides who may see the names. */
  const enrollments = (uses: (row: Dataset['enrollments'][number]) => boolean) => {
    for (const row of data.enrollments) {
      if (!uses(row)) continue;
      const student = data.students.find((item) => item.id === row.studentId)!;
      const name = studentName(data, student);
      found.push({ resource: 'enrollment', id: row.id, name, active: !row.closedAs });
    }
  };

  switch (resource) {
    case 'campus':
      cycles((row) => row.offers.some((offer) => offer.campusIds.includes(id)));
      add('room', data.rooms, (row) => row.campusId === id, own);
      assets((row) => row.campusId === id);
      add('section', data.sections, (row) => row.campusId === id, section);
      roles((scope) => scope.kind === 'campus' && scope.campusId === id);
      break;
    case 'academic_year':
      cycles((row) => row.yearId === id);
      add('academic_session', data.sessions, (row) => row.yearId === id, own);
      add('term', data.terms, (row) => row.yearId === id, own);
      add('section', data.sections, (row) => row.yearId === id, section);
      add('subject_mapping', data.mappings, (row) => row.yearId === id, mapping);
      add(
        'calendar_event',
        data.events,
        (row) => row.yearId === id,
        (row) => row.title,
      );
      roles((scope) => scope.kind === 'year' && scope.yearId === id);
      break;
    case 'academic_session':
      cycles((row) => row.sessionId === id);
      enrollments((row) => row.sessionId === id);
      add('term', data.terms, (row) => row.sessionId === id, own);
      break;
    case 'shift':
      cycles((row) => row.offers.some((offer) => offer.shiftIds.includes(id)));
      add('section', data.sections, (row) => row.shiftId === id, section);
      roles((scope) => scope.kind === 'shift' && scope.shift === id);
      break;
    case 'class':
      cycles((row) => row.offers.some((offer) => offer.classId === id));
      add('section', data.sections, (row) => row.classId === id, section);
      add('subject_mapping', data.mappings, (row) => row.classId === id, mapping);
      add('academic_session', data.sessions, (row) => row.classIds.includes(id), own);
      roles((scope) => scope.kind === 'classes' && scope.classIds.includes(id));
      break;
    case 'group':
      cycles((row) => row.offers.some((offer) => offer.groupIds.includes(id)));
      add('class', data.classes, (row) => row.groupIds.includes(id), own);
      add('section', data.sections, (row) => row.groupId === id, section);
      add('subject_mapping', data.mappings, (row) => row.groupIds.includes(id), mapping);
      break;
    case 'section':
      cycles((row) => row.offers.some((offer) => offer.sectionIds.includes(id)));
      enrollments((row) => row.sectionId === id);
      add(
        'subject_mapping',
        data.mappings,
        (row) =>
          row.sectionIds.includes(id) || row.teachers.some((teacher) => teacher.sectionId === id),
        mapping,
      );
      roles(
        (scope) =>
          (scope.kind === 'sections' || scope.kind === 'subject') && scope.sectionIds.includes(id),
      );
      break;
    case 'subject':
      add('subject_mapping', data.mappings, (row) => row.subjectId === id, mapping);
      roles((scope) => scope.kind === 'subject' && scope.subjectId === id);
      break;
    case 'room':
      add('section', data.sections, (row) => row.roomId === id, section);
      assets((row) => row.roomId === id);
      break;
    default:
  }
  planning(data, resource, id, found);
  return found;
}

/** Routines, syllabuses and plans that point at a record. */
function planning(data: Dataset, resource: AuditResource, id: string, found: Dependency[]) {
  const sectionOf = (key: string) => data.sections.find((row) => row.id === key)!;
  const add = (kind: AuditResource, rowId: string, name: LocalizedText, active: boolean) =>
    found.push({ resource: kind, id: rowId, name, active });

  for (const row of data.periodTemplates) {
    const uses =
      (resource === 'academic_year' && row.yearId === id) ||
      (resource === 'shift' && row.shiftId === id) ||
      (resource === 'campus' && row.campusId === id);
    if (uses) add('period_template', row.id, row.name, row.status === 'active');
  }
  const mapping = data.mappings.find((row) => resource === 'subject_mapping' && row.id === id);
  for (const row of data.timetables) {
    const section = sectionOf(row.sectionId);
    const uses =
      (resource === 'section' && row.sectionId === id) ||
      (resource === 'room' && row.entries.some((entry) => entry.roomId === id)) ||
      (resource === 'subject' && row.entries.some((entry) => entry.subjectId === id)) ||
      (mapping?.yearId === section.yearId &&
        mapping.classId === section.classId &&
        row.entries.some((entry) => entry.subjectId === mapping.subjectId));
    const past = row.effectiveTo !== null && row.effectiveTo < today();
    const active = row.status !== 'withdrawn' && !past && !yearClosed(data, section.yearId);
    if (uses) add('timetable', row.id, sectionName(data, section), active);
  }
  for (const row of data.curriculums) {
    const uses =
      (resource === 'academic_year' && row.yearId === id) ||
      (resource === 'class' && row.classId === id) ||
      (resource === 'subject' && row.subjectId === id) ||
      (resource === 'term' && row.chapters.some((chapter) => chapter.termId === id)) ||
      (mapping?.yearId === row.yearId &&
        mapping.classId === row.classId &&
        mapping.subjectId === row.subjectId);
    if (uses) add('curriculum', row.id, mappingName(data, row), row.status !== 'superseded');
  }
  for (const [kind, rows] of [
    ['lesson_plan', data.lessonPlans],
    ['homework', data.homework],
  ] as const) {
    for (const row of rows) {
      const uses =
        (resource === 'section' && row.sectionId === id) ||
        (resource === 'subject' && row.subjectId === id);
      if (uses) add(kind, row.id, { en: row.title, bn: row.title }, row.status !== 'archived');
    }
  }
  for (const row of data.covers) {
    const uses =
      (resource === 'section' && row.sectionId === id) ||
      (resource === 'subject' && row.subjectId === id);
    const name = sectionName(data, sectionOf(row.sectionId));
    if (uses) add('cover', row.id, name, row.status === 'assigned' && row.date >= today());
  }
}

const closed = new Set(['completed', 'archived']);

/** A finished year is history. Nothing that belongs to it can change any more. */
export const yearClosed = (data: Dataset, yearId: string) =>
  closed.has(data.years.find((year) => year.id === yearId)?.status ?? '');
