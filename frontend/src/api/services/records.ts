import { api } from '../client';
import type {
  AcademicSession,
  AcademicSessionInput,
  AcademicYear,
  AcademicYearInput,
  AuditResource,
  CalendarEvent,
  CalendarEventInput,
  Campus,
  CampusInput,
  ClassGroup,
  ClassGroupInput,
  ClassLevel,
  ClassLevelInput,
  PageInfo,
  Room,
  RoomInput,
  Section,
  SectionInput,
  Shift,
  ShiftInput,
  StatusChange,
  Subject,
  SubjectInput,
  SubjectMapping,
  SubjectMappingInput,
  Term,
  TermInput,
} from '../types';

/** The school's own records. They share one set of endpoints, so they share this service. */
export interface RecordTypes {
  campuses: { row: Campus; input: CampusInput };
  years: { row: AcademicYear; input: AcademicYearInput };
  sessions: { row: AcademicSession; input: AcademicSessionInput };
  terms: { row: Term; input: TermInput };
  shifts: { row: Shift; input: ShiftInput };
  classes: { row: ClassLevel; input: ClassLevelInput };
  groups: { row: ClassGroup; input: ClassGroupInput };
  sections: { row: Section; input: SectionInput };
  subjects: { row: Subject; input: SubjectInput };
  mappings: { row: SubjectMapping; input: SubjectMappingInput };
  rooms: { row: Room; input: RoomInput };
  events: { row: CalendarEvent; input: CalendarEventInput };
}

export type RecordKey = keyof RecordTypes;
export type RecordRow<K extends RecordKey> = RecordTypes[K]['row'];
export type RecordInput<K extends RecordKey> = RecordTypes[K]['input'];

export interface RecordPage<K extends RecordKey> {
  items: RecordRow<K>[];
  pageInfo: PageInfo;
}

/** Filters differ per list. An empty value means "all" and is left out of the address. */
export type RecordQuery = Record<string, string | number | undefined>;

export const recordPaths = {
  campuses: '/campuses',
  years: '/academics/years',
  sessions: '/academics/sessions',
  terms: '/academics/terms',
  shifts: '/academics/shifts',
  classes: '/academics/classes',
  groups: '/academics/groups',
  sections: '/academics/sections',
  subjects: '/academics/subjects',
  mappings: '/academics/subject-mappings',
  rooms: '/academics/rooms',
  events: '/calendar/events',
} as const satisfies Record<RecordKey, string>;

export const resourceOf: Record<RecordKey, AuditResource> = {
  campuses: 'campus',
  years: 'academic_year',
  sessions: 'academic_session',
  terms: 'term',
  shifts: 'shift',
  classes: 'class',
  groups: 'group',
  sections: 'section',
  subjects: 'subject',
  mappings: 'subject_mapping',
  rooms: 'room',
  events: 'calendar_event',
};

// Every path above has the same operations with its own record type. TypeScript cannot
// follow that through a variable path, so one path stands in and RecordTypes gives the types.
const listPath = <K extends RecordKey>(key: K) => recordPaths[key] as '/campuses';
const itemPath = <K extends RecordKey>(key: K) =>
  `${recordPaths[key]}/{recordId}` as '/campuses/{recordId}';
const statusPath = <K extends RecordKey>(key: K) =>
  `${recordPaths[key]}/{recordId}/status` as '/campuses/{recordId}/status';

export const recordsService = {
  list: <K extends RecordKey>(key: K, query: RecordQuery, signal?: AbortSignal) =>
    api.get(listPath(key), { query, signal }) as unknown as Promise<RecordPage<K>>,
  create: <K extends RecordKey>(key: K, body: RecordInput<K>) =>
    api.post(listPath(key), { body: body as never }) as unknown as Promise<RecordRow<K>>,
  update: <K extends RecordKey>(key: K, recordId: string, body: RecordInput<K>, version: number) =>
    api.put(itemPath(key), {
      path: { recordId },
      body: { ...body, version } as never,
    }) as unknown as Promise<RecordRow<K>>,
  setStatus: <K extends RecordKey>(key: K, recordId: string, body: StatusChange) =>
    api.post(statusPath(key), { path: { recordId }, body }) as unknown as Promise<RecordRow<K>>,
  remove: <K extends RecordKey>(key: K, recordId: string) =>
    api.delete(itemPath(key), { path: { recordId } }),
  dependencies: (resource: AuditResource, id: string, signal?: AbortSignal) =>
    api.get('/dependencies', { query: { resource, id }, signal }),
  reference: (signal?: AbortSignal) => api.get('/academics/reference', { signal }),
  readiness: (signal?: AbortSignal) => api.get('/academics/readiness', { signal }),
};
