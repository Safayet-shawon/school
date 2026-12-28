import type {
  AdmitCardQuery,
  ExamQuery,
  ExamScheduleQuery,
  PaperQuery,
  QuestionQuery,
  RegisterListQuery,
  ResultCorrectionQuery,
  ResultQuery,
} from '@/api/services/examinations';
import type { queryFromAddress } from '@/shared/records/first-view';
import { addDays } from '@/shared/school-time';

/** The workspaces that show examinations. The same page links on within its own workspace. */
export type ExamBase =
  '/examinations' | '/teacher/examinations' | '/leadership/examinations' | '/admin/examinations';

export const examKeys = ['stage', 'typeId', 'yearId', 'classId'] as const;
export const registerKeys = ['state', 'examId', 'classId', 'subjectId'] as const;
export const correctionKeys = ['status', 'examId'] as const;
export const cardKeys = ['state', 'sectionId'] as const;
export const questionKeys = ['subjectId', 'classId', 'kind', 'difficulty', 'status'] as const;
export const paperKeys = ['status', 'examId'] as const;

type Address = ReturnType<typeof queryFromAddress> & Record<string, string | number | undefined>;

/** The address speaks of "q". The API asks for a search. */
const searched = ({ q, ...rest }: Address) => ({ ...rest, ...(q ? { search: String(q) } : {}) });

export const examQueryOf = (address: Address) => searched(address) as ExamQuery;
export const registerQueryOf = (address: Address, view?: RegisterListQuery['view']) =>
  ({ ...searched(address), ...(view ? { view } : {}) }) as RegisterListQuery;
export const correctionQueryOf = (address: Address) => address as ResultCorrectionQuery;
export const cardQueryOf = (address: Address) => searched(address) as AdmitCardQuery;
export const questionQueryOf = (address: Address) => searched(address) as QuestionQuery;
export const paperQueryOf = (address: Address) => address as PaperQuery;

/** The version of a result in the address. Anything that is no version shows the newest one. */
export const resultQueryOf = (
  version: string | null | undefined,
  sectionId: string | null | undefined,
): ResultQuery => ({
  ...(/^[1-9]\d{0,3}$/.test(version ?? '') ? { version: Number(version) } : {}),
  ...(sectionId ? { sectionId } : {}),
});

const day = /^\d{4}-\d{2}-\d{2}$/;

/** Six weeks around the examinations of now, unless the address asks for other days. */
export const scheduleQueryOf = (
  read: (key: string) => string | null | undefined,
  today: string,
): ExamScheduleQuery => {
  const asked = (key: string) => (day.test(read(key) ?? '') ? read(key)! : undefined);
  const from = asked('from') ?? addDays(today, -7);
  const to = asked('to') ?? addDays(from, 49);
  return {
    from,
    to: to < from ? from : to,
    ...Object.fromEntries(
      (['examId', 'classId', 'shiftId'] as const)
        .map((key) => [key, read(key)] as const)
        .filter(([, value]) => value),
    ),
  };
};
