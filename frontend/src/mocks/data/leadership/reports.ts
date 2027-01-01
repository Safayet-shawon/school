import type {
  DisciplineCategory,
  LeadershipArea,
  LeadershipMeasure,
  LeadershipMetric,
  LeadershipTable,
  LeadershipTrend,
  LeadershipUnit,
  LocalizedText,
  Permission,
  Session,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { sumOf } from '@/platform/finance/money';
import { today } from '../../clock';
import { overviewOf as stockOverviewOf } from '../../handlers/inventory-reports';
import { reaches } from '../ai/access';
import { summaryOf } from '../attendance-reports';
import { seesAll } from '../discipline';
import {
  clearanceState,
  clearanceStudents,
  disciplineReport,
  reachesClearance,
} from '../discipline-reports';
import { figuresOf } from '../exam-results';
import { registersOf } from '../examinations';
import { invoicesIn, invoiceTotals, paymentsMatching, paymentTotals } from '../finance-lists';
import { deskOf } from '../finance-views';
import { estimateOf } from '../inventory-views';
import { resultOf } from '../ledger';
import { plain } from '../names';
import { statusOfOrder } from '../procurement';
import { sectionRef } from '../schedule';
import { departmentNames } from '../asset-work';
import { attendanceBook } from '../staff';
import { countsOf, dayRowsFor } from '../staff-views';
import { levelOf, stockOf } from '../stock';
import type { Dataset, DisciplineCaseRow, EnrollmentRow } from '../types';
import { before, daysIn, inside, stepsOf, type Span } from './period';

/**
 * The figures behind the leadership pages. Every one is counted on request from the records of its
 * own area, with the functions that area uses itself. Each needs `leadership.view` and the
 * permission of the area for the same place. What somebody may not see is left out, never zero.
 */
export interface Found {
  metrics: LeadershipMetric[];
  trend: LeadershipTrend | null;
  tables: LeadershipTable[];
}
export interface Place {
  span: Span;
  sectionId: string | null;
}

const text = (en: string, bn: string): LocalizedText => ({ en, bn });
const one = (value: number) => Math.round(value * 10) / 10;
export const share = (part: number, whole: number) =>
  whole === 0 ? null : one((part / whole) * 100);

export const metric = (
  domain: LeadershipMetric['domain'],
  key: LeadershipMeasure,
  unit: LeadershipUnit,
  value: number | null,
  { was = null, attention = false }: { was?: number | null; attention?: boolean } = {},
): LeadershipMetric => ({ domain, key, unit, value, before: was, attention });

const column = (key: LeadershipMeasure, unit: LeadershipUnit = 'count') => ({ key, unit });
type Row = LeadershipTable['rows'][number];
/** By name, never by number: this is no ranking of classes. */
const byName = (a: Row, b: Row) =>
  a.name.en.localeCompare(b.name.en, 'en', { numeric: true }) || a.id.localeCompare(b.id);

const wholeSchool = (session: Session, permission: Permission) =>
  canEverywhere(session, 'leadership.view') && canEverywhere(session, permission);

/** Sections of running years that the leader and the permission of the records both reach. */
export function sectionsFor(
  data: Dataset,
  session: Session,
  permission: Permission,
  only: string | null = null,
) {
  const years = new Set(data.years.filter((row) => row.status === 'active').map((row) => row.id));
  return data.sections.filter(
    (row) =>
      row.status === 'active' &&
      years.has(row.yearId) &&
      (!only || row.id === only) &&
      reaches(session, 'leadership.view', row) &&
      reaches(session, permission, row),
  );
}

/* ------------------------------------------------------------- Attendance */

function attendance(data: Dataset, session: Session, { span, sectionId }: Place): Found | null {
  const sections = sectionsFor(data, session, 'attendance.report', sectionId);
  if (sections.length === 0) return null;
  const read = ({ from, to }: Span) =>
    sections.map(({ id }) => ({
      id,
      summary: summaryOf(data, { sectionId: id, subjectId: null, from, to }),
    }));
  const rows = read(span);
  const rate = (list: typeof rows) =>
    share(
      sumOf(list, ({ summary }) => summary.tally.attended),
      sumOf(list, ({ summary }) => summary.tally.counted),
    );
  const missing = sumOf(rows, ({ summary }) => summary.pending);
  const target = rows[0]!.summary.targetPercent;
  const percent = rate(rows);
  const days = rows.flatMap(({ summary }) => summary.days);
  return {
    metrics: [
      metric('attendance', 'attendance_rate', 'percent', percent, {
        was: rate(read(before(span))),
        attention: percent !== null && percent < target,
      }),
      metric('attendance', 'registers_missing', 'count', missing, { attention: missing > 0 }),
    ],
    trend: {
      measure: 'attendance_rate',
      unit: 'percent',
      target,
      points: stepsOf(span).map((step) => {
        const own = days.filter((day) => inside(day.date, step));
        return {
          ...step,
          value: share(
            sumOf(own, ({ tally }) => tally.attended),
            sumOf(own, ({ tally }) => tally.counted),
          ),
        };
      }),
    },
    tables: [
      {
        key: 'sections',
        columns: [
          column('attendance_rate', 'percent'),
          column('students_attended'),
          column('students_counted'),
          column('registers_missing'),
        ],
        rows: rows
          .map(({ id, summary }) => ({
            id,
            name: sectionRef(data, id).name,
            values: [
              summary.tally.percent === null ? null : one(summary.tally.percent),
              summary.tally.attended,
              summary.tally.counted,
              summary.pending,
            ],
          }))
          .sort(byName),
      },
    ],
  };
}

/* --------------------------------------------------------------- Academic */

/** Published versions only. Marks in progress never leave their register. */
function academic(data: Dataset, session: Session, { span, sectionId }: Place): Found | null {
  const sections = sectionsFor(data, session, 'results.view', sectionId);
  if (sections.length === 0) return null;
  const ids = new Set(sections.map((row) => row.id));
  const read = (when: Span) =>
    data.exams.flatMap((row) => {
      const version = row.results.at(-1);
      // The day the results came out. A later correction does not move them to another month.
      if (!version || row.cancelled || !inside(row.results[0]!.publishedAt, when)) return [];
      const students = version.students.filter((item) => ids.has(item.section.id));
      return students.length > 0 ? [{ id: row.id, name: version.config.name, students }] : [];
    });
  const exams = read(span);
  const all = exams.flatMap(({ students }) => students);
  const earlier = read(before(span)).flatMap(({ students }) => students);
  const marks = (students: typeof all, subjectId?: string) => {
    const values = students.flatMap((item) =>
      item.subjects.flatMap(({ subject, percent }) =>
        percent === null || (subjectId && subject.id !== subjectId) ? [] : [percent],
      ),
    );
    return values.length > 0 ? one(sumOf(values, (value) => value) / values.length) : null;
  };
  const passed = (students: typeof all) => {
    const figures = figuresOf(students);
    return share(figures.passed, figures.complete);
  };
  const open = data.exams
    .filter((row) => !row.cancelled && row.results.length === 0 && row.schedules.length > 0)
    .flatMap((row) => registersOf(data, row.id))
    .filter((row) => ids.has(row.sectionId) && row.state !== 'approved').length;
  const row = (id: string, name: LocalizedText, students: typeof all): Row => ({
    id,
    name,
    values: [students.length, passed(students), figuresOf(students).averageGpa, marks(students)],
  });
  const columns = [
    column('students'),
    column('pass_rate', 'percent'),
    column('average_gpa', 'score'),
    column('average_marks', 'percent'),
  ];
  const subjects = new Map(
    all.flatMap((item) => item.subjects.map(({ subject }) => [subject.id, subject.name] as const)),
  );
  return {
    metrics: [
      metric('academic', 'results_published', 'count', exams.length, {
        was: read(before(span)).length,
      }),
      metric('academic', 'pass_rate', 'percent', passed(all), { was: passed(earlier) }),
      metric('academic', 'average_gpa', 'score', figuresOf(all).averageGpa, {
        was: figuresOf(earlier).averageGpa,
      }),
      metric('academic', 'average_marks', 'percent', marks(all), { was: marks(earlier) }),
      metric('academic', 'marks_unfinished', 'count', open, { attention: open > 0 }),
    ],
    trend: null,
    tables: [
      {
        key: 'examinations',
        columns,
        rows: exams.map(({ id, name, students }) => row(id, name, students)).sort(byName),
      },
      {
        key: 'sections',
        columns,
        rows: sections
          .flatMap(({ id }) => {
            const own = all.filter((item) => item.section.id === id);
            return own.length > 0 ? [row(id, sectionRef(data, id).name, own)] : [];
          })
          .sort(byName),
      },
      {
        key: 'subjects',
        columns: [column('average_marks', 'percent')],
        rows: [...subjects]
          .map(([id, name]) => ({ id, name, values: [marks(all, id)] }))
          .sort(byName),
      },
    ],
  };
}

/* ------------------------------------------------------------- Discipline */

const categoryNames: Record<DisciplineCategory, LocalizedText> = {
  punctuality: text('Punctuality', 'সময়ানুবর্তিতা'),
  homework: text('Homework', 'বাড়ির কাজ'),
  classroom_conduct: text('Conduct in class', 'শ্রেণিকক্ষে আচরণ'),
  respect_and_safety: text('Respect and safety', 'শ্রদ্ধা ও নিরাপত্তা'),
  property: text('Property', 'সম্পদ'),
  device_use: text('Use of devices', 'ডিভাইস ব্যবহার'),
  uniform: text('Uniform', 'ইউনিফর্ম'),
  other: text('Other', 'অন্যান্য'),
};

/** Counts only. No student and no incident can be told from these figures. */
function discipline(data: Dataset, session: Session, { span, sectionId }: Place): Found | null {
  const sections = sectionsFor(data, session, 'discipline.manage', sectionId);
  if (sections.length === 0) return null;
  const ids = new Set(sections.map((row) => row.id));
  const rows: DisciplineCaseRow[] = data.disciplineCases.filter(
    (row) => ids.has(row.sectionId) && seesAll(data, session, row),
  );
  const report = disciplineReport(data, rows, span);
  const earlier = disciplineReport(data, rows, before(span));
  const waiting = clearanceStudents(data).filter((studentId) => {
    const at = data.enrollments.find(
      (row: EnrollmentRow) => row.studentId === studentId && ids.has(row.sectionId),
    );
    if (!at || !reachesClearance(data, session, studentId)) return false;
    const review = data.clearances.find((row) => row.studentId === studentId);
    return ['review_required', 'decision_pending'].includes(
      clearanceState(data, studentId, review),
    );
  }).length;
  return {
    metrics: [
      metric('discipline', 'incidents', 'count', report.incidents, { was: earlier.incidents }),
      metric('discipline', 'open_cases', 'count', report.open, {
        was: earlier.open,
        attention: report.open > earlier.open,
      }),
      metric('discipline', 'resolved_cases', 'count', report.resolved, { was: earlier.resolved }),
      metric('discipline', 'clearance_reviews', 'count', waiting, { attention: waiting > 0 }),
    ],
    trend: {
      measure: 'incidents',
      unit: 'count',
      target: null,
      points: report.weeks.map(({ from, to, incidents }) => ({ from, to, value: incidents })),
    },
    tables: [
      {
        key: 'sections',
        columns: [column('incidents'), column('open_cases'), column('resolved_cases')],
        rows: report.sections.map(({ section, incidents, open, resolved }) => ({
          ...section,
          values: [incidents, open, resolved],
        })),
      },
      {
        key: 'categories',
        columns: [column('incidents')],
        rows: report.categories
          .map(({ category, count }) => ({
            id: category,
            name: categoryNames[category],
            values: [count],
          }))
          .sort(byName),
      },
    ],
  };
}

/* ---------------------------------------------------------------- Finance */

const methodNames: Record<string, LocalizedText> = {
  cash: text('Cash', 'নগদ'),
  bkash: text('bKash', 'বিকাশ'),
  nagad: text('Nagad', 'নগদ (মোবাইল)'),
  bank: text('Bank', 'ব্যাংক'),
};

function finance(data: Dataset, session: Session, { span }: Place): Found | null {
  if (!wholeSchool(session, 'finance.view')) return null;
  const desk = deskOf(data);
  const paid = ({ from, to }: Span) =>
    paymentsMatching(desk, new URLSearchParams({ from, to, status: 'confirmed' }));
  const net = (rows: ReturnType<typeof paid>) => paymentTotals(data, rows, null).netMinor;
  const payments = paid(span);
  const everything = invoicesIn(desk, new URLSearchParams());
  const billed = (when: Span) =>
    invoiceTotals(
      everything.filter(({ row }) => inside(row.issuedOn, when)),
      null,
    ).billedMinor;
  const now = invoiceTotals(everything, null);
  const books = resultOf(data, span.from, span.to);
  const earlier = before(span);
  const then = resultOf(data, earlier.from, earlier.to);
  const methods = [...new Set(payments.map((row) => row.method))];
  return {
    metrics: [
      metric('finance', 'collected', 'money', net(payments), { was: net(paid(earlier)) }),
      metric('finance', 'billed', 'money', billed(span), { was: billed(earlier) }),
      metric('finance', 'outstanding', 'money', now.dueMinor),
      metric('finance', 'overdue', 'money', now.overdueMinor, { attention: now.overdueMinor > 0 }),
      metric('finance', 'income', 'money', books.incomeMinor, { was: then.incomeMinor }),
      metric('finance', 'expense', 'money', books.expenseMinor, { was: then.expenseMinor }),
    ],
    trend: {
      measure: 'collected',
      unit: 'money',
      target: null,
      points: stepsOf(span).map((step) => ({
        ...step,
        value: net(payments.filter((row) => inside(row.confirmedAt, step))),
      })),
    },
    tables: [
      {
        key: 'methods',
        columns: [column('quantity'), column('collected', 'money')],
        rows: methods
          .map((id) => {
            const own = payments.filter((row) => row.method === id);
            return { id, name: methodNames[id] ?? plain(id), values: [own.length, net(own)] };
          })
          .sort(byName),
      },
      {
        key: 'classes',
        columns: [column('outstanding', 'money'), column('overdue', 'money')],
        rows: data.classes
          .flatMap(({ id, name }) => {
            const own = invoicesIn(desk, new URLSearchParams({ classId: id }));
            const totals = invoiceTotals(own, null);
            return own.length > 0
              ? [{ id, name, values: [totals.dueMinor, totals.overdueMinor] }]
              : [];
          })
          .sort(byName),
      },
    ],
  };
}

/* -------------------------------------------------- Inventory, purchasing */

function inventory(data: Dataset, session: Session, { span }: Place): Found | null {
  if (!wholeSchool(session, 'inventory.view')) return null;
  const buys = wholeSchool(session, 'procurement.view');
  const overview = stockOverviewOf(data, session);
  const stock = stockOf(data);
  const requests = (when: Span) =>
    data.inventory.requisitions.filter(
      (row) => row.status !== 'draft' && inside(row.createdAt, when),
    );
  const orders = (when: Span) =>
    data.inventory.orders.filter((row) => row.status !== 'draft' && inside(row.createdAt, when));
  const late = data.inventory.orders.filter(
    (row) =>
      row.expectedOn < today() &&
      ['approved', 'sent', 'partially_received'].includes(statusOfOrder(data, row)),
  ).length;
  const made = requests(span);
  const earlier = before(span);
  const departments = [...new Set(made.map((row) => row.department))];
  return {
    metrics: [
      metric('inventory', 'stock_value', 'money', overview.valueMinor),
      metric('inventory', 'low_stock', 'count', overview.lowCount, {
        attention: overview.lowCount > 0,
      }),
      ...(buys
        ? [
            metric('inventory', 'requests_made', 'count', made.length, {
              was: requests(earlier).length,
            }),
            metric('inventory', 'orders_made', 'count', orders(span).length, {
              was: orders(earlier).length,
            }),
            metric('inventory', 'orders_late', 'count', late, { attention: late > 0 }),
            metric('inventory', 'invoices_to_match', 'count', overview.toMatch, {
              attention: overview.toMatch > 0,
            }),
          ]
        : []),
    ],
    trend: buys
      ? {
          measure: 'requests_made',
          unit: 'count',
          target: null,
          points: stepsOf(span).map((step) => ({ ...step, value: requests(step).length })),
        }
      : null,
    tables: [
      {
        key: 'categories',
        columns: [column('quantity'), column('stock_value', 'money'), column('low_stock')],
        rows: data.inventory.categories
          .map(({ id, name }) => {
            const items = data.inventory.items
              .filter((row) => row.categoryId === id && row.status === 'active')
              .map((row) => ({ row, level: levelOf(stock, row.id) }));
            return {
              id,
              name,
              values: [
                sumOf(items, ({ level }) => level.onHand),
                sumOf(items, ({ level }) => level.valueMinor),
                items.filter(({ row, level }) => level.onHand <= row.reorderLevel).length,
              ],
            };
          })
          .sort(byName),
      },
      ...(buys
        ? [
            {
              key: 'departments' as const,
              columns: [column('requests_made'), column('amount', 'money')],
              rows: departments
                .map((id) => {
                  const own = made.filter((row) => row.department === id);
                  return {
                    id,
                    name: departmentNames[id],
                    values: [own.length, sumOf(own, estimateOf)],
                  };
                })
                .sort(byName),
            },
          ]
        : []),
    ],
  };
}

/* ------------------------------------------------------------------ Staff */

/** Departments only. Who was away, and why, stays with human resources. */
function staff(data: Dataset, session: Session, { span }: Place): Found | null {
  if (!wholeSchool(session, 'staff_attendance.view')) return null;
  const all = new URLSearchParams();
  const book = attendanceBook(data);
  const read = (when: Span) =>
    daysIn(when).map((on) => ({ on, rows: dayRowsFor(data, all, on, book) }));
  type Rows = ReturnType<typeof dayRowsFor>;
  const figures = (rows: Rows) => {
    const counts = countsOf(rows);
    const came = counts.present + counts.late + counts.working + counts.incomplete;
    return { came, absent: counts.absent, late: counts.late, onLeave: counts.onLeave };
  };
  const rate = (rows: Rows) => {
    const { came, absent } = figures(rows);
    return share(came, came + absent);
  };
  const days = read(span);
  const rows = days.flatMap((day) => day.rows);
  const now = figures(
    span.to === today() ? days.at(-1)!.rows : dayRowsFor(data, all, today(), book),
  );
  const departments = new Map(
    rows.map(({ employee }) => [employee.department.en, employee.department]),
  );
  return {
    metrics: [
      metric('staff', 'staff_present', 'count', now.came),
      metric('staff', 'staff_absent', 'count', now.absent, { attention: now.absent > 0 }),
      metric('staff', 'staff_on_leave', 'count', now.onLeave),
      metric('staff', 'staff_days_present', 'percent', rate(rows), {
        was: rate(read(before(span)).flatMap((day) => day.rows)),
      }),
    ],
    trend: {
      measure: 'staff_days_present',
      unit: 'percent',
      target: null,
      points: stepsOf(span).map((step) => ({
        ...step,
        value: rate(days.filter(({ on }) => inside(on, step)).flatMap((day) => day.rows)),
      })),
    },
    tables: [
      {
        key: 'departments',
        columns: [
          column('staff_days_present', 'percent'),
          column('staff_days_absent'),
          column('staff_late'),
        ],
        rows: [...departments]
          .map(([id, name]) => {
            const own = rows.filter(({ employee }) => employee.department.en === id);
            return { id, name, values: [rate(own), figures(own).absent, figures(own).late] };
          })
          .sort(byName),
      },
    ],
  };
}

const builders: Record<
  LeadershipArea,
  (data: Dataset, session: Session, place: Place) => Found | null
> = { academic, attendance, discipline, finance, inventory, staff };
export const areas = Object.keys(builders) as LeadershipArea[];

export const reportOf = (area: LeadershipArea, data: Dataset, session: Session, place: Place) =>
  builders[area](data, session, place);

const sectionAreas: Partial<Record<LeadershipArea, Permission>> = {
  academic: 'results.view',
  attendance: 'attendance.report',
  discipline: 'discipline.manage',
};
const schoolAreas: Partial<Record<LeadershipArea, Permission>> = {
  finance: 'finance.view',
  inventory: 'inventory.view',
  staff: 'staff_attendance.view',
};

/** Areas this person has anything in, without counting a single figure. */
export const areasFor = (data: Dataset, session: Session) =>
  areas.filter((area) =>
    sectionAreas[area]
      ? sectionsFor(data, session, sectionAreas[area]).length > 0
      : wholeSchool(session, schoolAreas[area]!),
  );

/** The sections somebody can choose: all they lead in at least one area. */
export const choicesFor = (data: Dataset, session: Session, area?: LeadershipArea) => {
  const wanted = area ? [area] : (Object.keys(sectionAreas) as LeadershipArea[]);
  const ids = new Set(
    wanted.flatMap((key) =>
      sectionAreas[key] ? sectionsFor(data, session, sectionAreas[key]).map((row) => row.id) : [],
    ),
  );
  return [...ids]
    .map((id) => sectionRef(data, id))
    .sort((a, b) => a.name.en.localeCompare(b.name.en, 'en', { numeric: true }));
};

const exportRights: Record<LeadershipArea, readonly Permission[]> = {
  academic: ['results.export'],
  attendance: ['attendance.export'],
  discipline: ['discipline.export'],
  finance: ['finance.export'],
  inventory: ['finance.export'],
  staff: ['employees.view'],
};

/** A file is no way around the area's own rule about taking records away, in any of its sections. */
export function mayExport(
  data: Dataset,
  session: Session,
  area: LeadershipArea,
  sectionId: string | null,
) {
  const view = sectionAreas[area];
  return exportRights[area].every((permission) =>
    view
      ? sectionsFor(data, session, view, sectionId).every((row) =>
          reaches(session, permission, row),
        )
      : canEverywhere(session, permission),
  );
}
