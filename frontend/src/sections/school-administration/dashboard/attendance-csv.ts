import type { AttendanceReport } from '@/api/types';
import { pickText } from '@/i18n/localized';

const quote = (value: string | number) => {
  const text = String(value);
  // A leading =, +, - or @ would run as a formula when the file opens in Excel.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};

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
  return rows.map((cells) => cells.map(quote).join(',')).join('\r\n');
}

export function saveTextFile(name: string, content: string) {
  // The mark at the start tells Excel the file is UTF-8, which Bengali needs.
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
