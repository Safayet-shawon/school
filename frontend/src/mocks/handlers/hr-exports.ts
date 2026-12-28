import { http, HttpResponse } from 'msw';
import type {
  FinanceExport,
  HrExportInput,
  HrReportKind,
  LocalizedText,
  Permission,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { plainTaka } from '@/platform/finance/money';
import { today } from '../clock';
import { runView } from '../data/payroll';
import { auditStaff } from '../data/staff';
import {
  dayRowsFor,
  employeesFor,
  leaveView,
  monthRowsFor,
  requestsFor,
} from '../data/staff-views';
import type { Dataset } from '../data/types';
import { missing, open, problem, url, type Context } from '../http';
import * as shape from '../rules/shape';
import { filtersOf } from '../filters';
import { dayStatuses } from './hr-attendance';
import { monthOf, requestStatuses } from './staff-shapes';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });
/** A list needs what its own page needs. There is no way around that with a file. */
const needs: Record<HrReportKind, Permission[]> = {
  employees: ['employees.view'],
  attendance_daily: ['staff_attendance.view'],
  attendance_monthly: ['staff_attendance.view'],
  leave: ['staff_leave.decide'],
  payroll: ['payroll.prepare', 'payroll.approve'],
};

const who = [text('Employee ID', 'কর্মী আইডি'), text('Name', 'নাম'), text('Department', 'বিভাগ')];
const person = (row: { employeeId: string; name: LocalizedText; department: LocalizedText }) => [
  row.employeeId,
  row.name.en,
  row.department.en,
];
const clockTime = (moment: string | null) => (moment ? moment.slice(11, 16) : '');
const hours = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;

type File = Omit<FinanceExport, 'fileName'>;

function rowsFor(
  data: Dataset,
  context: Context,
  report: HrReportKind,
  params: URLSearchParams,
): File | Response {
  const request = new Request(`https://school.invalid/?${params.toString()}`);
  switch (report) {
    case 'employees': {
      const wrong = filtersOf(
        request,
        {
          status: ['active', 'on_notice', 'ended'],
          type: ['permanent', 'probation', 'contract', 'part_time'],
          category: ['leadership', 'teacher', 'staff'],
          complete: ['yes', 'no'],
        },
        [],
      );
      if (wrong) return wrong;
      return {
        columns: [
          ...who,
          text('Title', 'পদবি'),
          text('Employment', 'চাকরির ধরন'),
          text('Status', 'অবস্থা'),
          text('Joined on', 'যোগদানের তারিখ'),
        ],
        rows: employeesFor(data, params).map((row) => [
          ...person(row),
          row.title.en,
          row.employmentType ?? '',
          row.employmentStatus ?? '',
          row.joinedOn ?? '',
        ]),
      };
    }
    case 'attendance_daily': {
      const wrong = filtersOf(request, { status: dayStatuses }, ['date']);
      if (wrong) return wrong;
      const date = params.get('date') ?? today();
      return {
        columns: [
          ...who,
          text('Date', 'তারিখ'),
          text('Status', 'অবস্থা'),
          text('In', 'আগমন'),
          text('Out', 'প্রস্থান'),
          text('Hours', 'ঘণ্টা'),
          text('Notes', 'মন্তব্য'),
        ],
        rows: dayRowsFor(data, params, date)
          .filter(({ day }) => !params.get('status') || day.status === params.get('status'))
          .map(({ employee, day }) => [
            ...person(employee),
            day.date,
            day.status,
            clockTime(day.firstIn),
            clockTime(day.lastOut),
            hours(day.workedMinutes),
            day.issues.join(' '),
          ]),
      };
    }
    case 'attendance_monthly': {
      const month = monthOf(request);
      if (month instanceof Response) return month;
      return {
        columns: [
          ...who,
          text('Month', 'মাস'),
          text('Duty days', 'দায়িত্বের দিন'),
          text('Present', 'উপস্থিত'),
          text('Late', 'দেরি'),
          text('Absent', 'অনুপস্থিত'),
          text('Paid leave', 'সবেতন ছুটি'),
          text('Unpaid leave', 'অবৈতনিক ছুটি'),
          text('Incomplete', 'অসম্পূর্ণ'),
          text('Hours', 'ঘণ্টা'),
        ],
        rows: monthRowsFor(data, params, month).map(({ employee, summary }) => [
          ...person(employee),
          month,
          ...[
            summary.dutyDays,
            summary.presentDays,
            summary.lateDays,
            summary.absentDays,
            summary.paidLeaveDays,
            summary.unpaidLeaveDays,
            summary.incompleteDays,
          ].map(String),
          hours(summary.workedMinutes),
        ]),
      };
    }
    case 'leave': {
      const wrong = filtersOf(request, { status: requestStatuses }, []);
      if (wrong) return wrong;
      // The reason stays out of the file. It is often about health or family.
      return {
        columns: [
          ...who,
          text('Kind', 'ধরন'),
          text('From', 'থেকে'),
          text('To', 'পর্যন্ত'),
          text('Days', 'দিন'),
          text('Status', 'অবস্থা'),
        ],
        rows: requestsFor(data, data.staffLeaves, params)
          .map((row) => leaveView(data, context.session, row))
          .map((row) => [
            ...person(row.employee),
            row.type.name.en,
            row.from,
            row.to,
            String(row.days),
            row.status,
          ]),
      };
    }
    case 'payroll': {
      const run = data.payrollRuns.find(({ id }) => id === params.get('runId'));
      if (!run) return missing();
      return {
        columns: [
          ...who,
          text('Payroll', 'বেতন'),
          text('Gross (BDT)', 'মোট (টাকা)'),
          text('Deductions (BDT)', 'কর্তন (টাকা)'),
          text('Net (BDT)', 'নিট (টাকা)'),
        ],
        rows: runView(data, context.session, run).lines.map((line) => [
          ...person(line.employee),
          run.reference,
          plainTaka(line.grossMinor),
          plainTaka(line.deductionMinor),
          plainTaka(line.netMinor),
        ]),
      };
    }
  }
}

export const hrExportHandlers = [
  http.post(url('/hr/exports'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const mayAny = Object.values(needs)
      .flat()
      .some((permission) => canEverywhere(context.session, permission));
    if (!mayAny) return problem(403, 'forbidden', 'Requires a permission of human resources');
    const body = await shape.bodyAs<HrExportInput>(info.request, {
      report: shape.oneOf(Object.keys(needs)),
      filters: (value, at, fields) => {
        const good =
          typeof value === 'object' &&
          value !== null &&
          !Array.isArray(value) &&
          Object.values(value).every((item) => typeof item === 'string');
        if (!good) fields[at] = 'malformed';
      },
    });
    if (body instanceof Response) return body;
    if (!needs[body.report].some((permission) => canEverywhere(context.session, permission))) {
      return problem(403, 'forbidden', `Requires ${needs[body.report].join(' or ')}`);
    }
    const query = new URLSearchParams(Object.entries(body.filters).filter(([, value]) => value));
    return context.change((data) => {
      const file = rowsFor(data, context, body.report, query);
      if (file instanceof Response) return file;
      const name = `${body.report}, ${today()}`;
      auditStaff(
        data,
        context.session,
        'created',
        'hr_export',
        { id: body.report },
        { en: name, bn: name },
      );
      const answer: FinanceExport = { fileName: `${body.report}-${today()}.csv`, ...file };
      return HttpResponse.json(answer, { status: 201 });
    });
  }),
];
