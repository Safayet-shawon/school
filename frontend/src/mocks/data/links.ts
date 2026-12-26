import type { AuditResource, Dependency, LocalizedText } from '@/api/types';
import { today } from '../clock';
import { mappingName, sectionName } from './names';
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

  switch (resource) {
    case 'campus':
      add('room', data.rooms, (row) => row.campusId === id, own);
      add('section', data.sections, (row) => row.campusId === id, section);
      roles((scope) => scope.kind === 'campus' && scope.campusId === id);
      break;
    case 'academic_year':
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
      add('term', data.terms, (row) => row.sessionId === id, own);
      break;
    case 'shift':
      add('section', data.sections, (row) => row.shiftId === id, section);
      roles((scope) => scope.kind === 'shift' && scope.shift === id);
      break;
    case 'class':
      add('section', data.sections, (row) => row.classId === id, section);
      add('subject_mapping', data.mappings, (row) => row.classId === id, mapping);
      add('academic_session', data.sessions, (row) => row.classIds.includes(id), own);
      roles((scope) => scope.kind === 'classes' && scope.classIds.includes(id));
      break;
    case 'group':
      add('class', data.classes, (row) => row.groupIds.includes(id), own);
      add('section', data.sections, (row) => row.groupId === id, section);
      add('subject_mapping', data.mappings, (row) => row.groupIds.includes(id), mapping);
      break;
    case 'section':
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
      break;
    default:
  }
  return found;
}

const closed = new Set(['completed', 'archived']);

/** A finished year is history. Nothing that belongs to it can change any more. */
export const yearClosed = (data: Dataset, yearId: string) =>
  closed.has(data.years.find((year) => year.id === yearId)?.status ?? '');
