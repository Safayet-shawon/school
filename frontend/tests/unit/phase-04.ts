import type {
  AttendanceEntryInput,
  AttendanceRegister,
  AttendanceStatus,
  RegisterSummary,
} from '@/api/types';
import { get, nasrin, post, put } from './phase-03';
import type { Caller } from './mock-api';

/** English in 9-A, 9-B and 10-A. Has no part in 9-B's records as a whole. */
export const sadia = { account: 'usr_sadia' };
export const kaniz = { account: 'usr_kaniz' };
export const mahbub = { account: 'usr_mahbub' };
export const today = '2026-11-17';

export async function registers(
  query: string,
  caller: Caller = nasrin,
): Promise<RegisterSummary[]> {
  return (await get(`/attendance/sessions?pageSize=100&${query}`, caller)).body.items;
}

/** One lesson's register, found by where and when it is. */
export async function lessonAt(
  date: string,
  sectionId: string,
  startsAt: string | RegisterSummary['checkpoint'],
  caller: Caller = { account: 'usr_farhana' },
) {
  const found = await registers(
    `from=${date}&to=${date}&sectionId=${sectionId}&optional=true`,
    caller,
  );
  return found.find((item) => item.startsAt === startsAt || item.checkpoint === startsAt)!;
}

/** 9-B's mathematics after the break: the lesson that comes next in the demo. */
export const nextLesson = () => lessonAt(today, 'c9-b', 'after_break');

export const open = async (id: string, caller: Caller = nasrin): Promise<AttendanceRegister> =>
  (await get(`/attendance/sessions/${id}`, caller)).body;

export const mark = (
  studentId: string,
  status: AttendanceStatus,
  more: Partial<AttendanceEntryInput> = {},
): AttendanceEntryInput => ({
  studentId,
  status,
  minutesLate: null,
  leftAt: null,
  note: '',
  ...more,
});

/** Everyone present, except those named. */
export const marks = (
  register: Pick<AttendanceRegister, 'entries'>,
  others: Record<string, AttendanceStatus | AttendanceEntryInput> = {},
) =>
  register.entries.map(({ student }) => {
    const other = others[student.id];
    return typeof other === 'object' ? other : mark(student.id, other ?? 'present');
  });

let keys = 0;
export const submit = (
  register: Pick<AttendanceRegister, 'id' | 'version'>,
  entries: unknown,
  caller: Caller = nasrin,
  submissionKey = `test-key-${(keys += 1)}`,
) =>
  post(
    `/attendance/sessions/${register.id}/submission`,
    { version: register.version, submissionKey, entries },
    caller,
  );

export const saveDraft = (
  register: Pick<AttendanceRegister, 'id' | 'version'>,
  entries: unknown,
  caller: Caller = nasrin,
) => put(`/attendance/sessions/${register.id}`, { version: register.version, entries }, caller);
