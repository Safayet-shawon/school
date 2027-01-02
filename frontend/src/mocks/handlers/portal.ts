import { http, HttpResponse } from 'msw';
import type { ReportPeriod } from '@/api/types';
import { isCalendarDay } from '@/shared/calendar-day';
import { addDays } from '@/shared/school-time';
import {
  admitCardOf,
  attendanceFor,
  examsOf,
  familyEvents,
  reportOf,
  schoolDayFor,
  subjectsOf,
  supportOf,
} from '../data/portal';
import type { Dataset, StudentRow } from '../data/types';
import { fieldsProblem, missing, open, queryOf, url, type Context } from '../http';
import { emptySum, tallyOf } from '../rules/attendance';
import { forbidden, holdsRole, ownStudent } from './own-records';

/**
 * What the portals of students and guardians read. Every answer starts from the signed-in person:
 * the address may choose between children, and anything else is "no such record", so that nobody
 * learns from an answer whether a student exists.
 */
function rangeOf(request: Request, most: number) {
  const params = queryOf(request);
  const [from, to] = [params.get('from'), params.get('to')];
  if (!isCalendarDay(from)) return fieldsProblem({ from: 'required' });
  if (!isCalendarDay(to)) return fieldsProblem({ to: 'required' });
  if (to < from || to > addDays(from, most - 1)) return fieldsProblem({ to: 'range' });
  return { from, to };
}

type Info = Parameters<Parameters<typeof http.get>[1]>[0];

/** Opens one route for the student in its address, or answers why not. */
const about =
  (answer: (context: Context, data: Dataset, student: StudentRow, info: Info) => unknown) =>
  async (info: Info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const data = context.read();
    const student = ownStudent(context, data, info.params.studentId);
    if (!student) return missing();
    const body = answer(context, data, student, info);
    return body instanceof Response ? body : HttpResponse.json(body as object);
  };

const isFamily = (context: Context) =>
  holdsRole(context, 'student') || holdsRole(context, 'guardian');

export const portalHandlers = [
  http.get(url('/me/school-day'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    return isFamily(context) ? HttpResponse.json(schoolDayFor(context.read())) : forbidden();
  }),

  http.get(url('/me/calendar'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!isFamily(context)) return forbidden();
    const range = rangeOf(info.request, 400);
    if (range instanceof Response) return range;
    return HttpResponse.json({
      ...range,
      events: context.empty ? [] : familyEvents(context.read(), range.from, range.to),
    });
  }),

  http.get(
    url('/me/students/:studentId/subjects'),
    about(({ empty }, data, { id }) => (empty ? [] : subjectsOf(data, id))),
  ),

  http.get(
    url('/me/students/:studentId/attendance'),
    about(({ empty }, data, { id }, { request }) => {
      const range = rangeOf(request, 93);
      if (range instanceof Response) return range;
      const subjectId = queryOf(request).get('subjectId') || null;
      const view = attendanceFor(data, id, { ...range, subjectId });
      return empty ? { ...view, tally: tallyOf(emptySum()), subjects: [], records: [] } : view;
    }),
  ),

  http.get(
    url('/me/students/:studentId/examinations'),
    about(({ empty }, data, { id }) => (empty ? [] : examsOf(data, id))),
  ),

  http.get(
    url('/me/students/:studentId/examinations/:examId/admit-card'),
    about((_, data, student, { params }) => admitCardOf(data, student, params.examId) ?? missing()),
  ),

  http.get(
    url('/me/students/:studentId/support'),
    about(({ empty, session }, data, student) =>
      empty
        ? { warning: { level: 0, name: null, endsOn: null }, cases: [] }
        : supportOf(data, session, student),
    ),
  ),

  http.get(
    url('/me/students/:studentId/report'),
    about(({ session, modules }, data, student, { request }) => {
      const params = queryOf(request);
      const [period, on] = [params.get('period'), params.get('on')];
      if (period !== 'week' && period !== 'month') return fieldsProblem({ period: 'required' });
      if (!isCalendarDay(on)) return fieldsProblem({ on: 'required' });
      const report = reportOf(data, session, student, period satisfies ReportPeriod, on);
      return modules.includes('examinations') ? report : { ...report, results: [] };
    }),
  ),
];
