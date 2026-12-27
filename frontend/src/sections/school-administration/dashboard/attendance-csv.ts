import type { AttendanceReport } from '@/api/types';
import { pickText } from '@/i18n/localized';
import { csvOf } from '@/shared/records/csv';

export function attendanceCsv(
  report: AttendanceReport,
  headers: { group: string; present: string; enrolled: string; rate: string },
  locale: string,
) {
  const row = (label: string, present: number, enrolled: number) => [
    label,
    present,
    enrolled,
    ((present / enrolled) * 100).toFixed(1),
  ];
  const rows = [
    [headers.group, headers.present, headers.enrolled, `${headers.rate} %`],
    ...report.days.map((day) => row(day.date, day.present, day.enrolled)),
    ...report.classes.map((item) => row(pickText(item.name, locale), item.present, item.enrolled)),
  ];
  return csvOf(rows);
}
