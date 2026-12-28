'use client';

import { CircleCheck, CircleDashed, CircleX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { OwnExamResult } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useMarkText } from '../examinations/marks-sheet';
import { useResultNumber } from '../examinations/result-parts';
import { Bar } from './parts';

const looks = {
  passed: ['success', CircleCheck],
  failed: ['warning', CircleX],
  incomplete: ['neutral', CircleDashed],
} as const;

export function ResultBadge({ status }: { status: OwnExamResult['status'] }) {
  const t = useTranslations('Portal.results');
  const [tone, icon] = looks[status];
  return (
    <Badge tone={tone} icon={icon}>
      {t(status)}
    </Badge>
  );
}

/** GPA, grade and total. An unfinished result says so and never shows a zero. */
export function ResultFigures({ result }: { result: OwnExamResult }) {
  const t = useTranslations('Examinations.results');
  const format = useFormat();
  const number = useResultNumber();
  const figures = [
    [t('gpa'), number(result.gpa, result.gpa === null ? undefined : 2)],
    [t('grade'), result.grade ?? t('incompleteShort')],
    [
      t('total'),
      result.total === null
        ? t('noValue')
        : `${format.number(result.total)} / ${format.number(result.maxTotal)}`,
    ],
  ] as const;
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-3">
      {figures.map(([label, value]) => (
        <div key={label}>
          <dt className="text-label text-ink-secondary">{label}</dt>
          <dd className="text-title font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One bar for each subject, all against the same whole, so that they compare at a glance.
 * On a phone each bar also carries what the table beside it says on a wide screen.
 */
export function SubjectBars({ result }: { result: OwnExamResult }) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const mark = useMarkText();
  const number = useResultNumber();
  return (
    <ul className="grid gap-3">
      {result.subjects.map((row) => (
        <li key={row.examSubjectId}>
          <p className="flex items-baseline justify-between gap-4 text-label">
            <span className="min-w-0 font-medium">{localized(row.subject.name)}</span>
            <span className="shrink-0 tabular-nums">
              {row.total === null
                ? t(row.status === 'exempt' ? 'exempt' : 'incompleteShort')
                : `${format.number(row.total)} / ${format.number(row.maxTotal)}`}
              {row.grade ? <span className="ml-2 font-semibold">{row.grade}</span> : null}
            </span>
          </p>
          {row.total === null ? null : (
            <Bar percent={(row.total / row.maxTotal) * 100} className="mt-1" />
          )}
          <ul className="mt-1.5 text-label text-ink-secondary md:hidden">
            {row.optional ? <li>{t('optional')}</li> : null}
            {row.components.map((part) => (
              <li key={part.componentId}>
                {localized(part.name)}: {mark(part)} / {format.number(part.maxMarks)}
                {part.passed === false ? (
                  <span className="text-danger"> · {t('partFailed')}</span>
                ) : null}
              </li>
            ))}
            {row.point === null ? null : (
              <li>
                {t('point')}: {number(row.point, 2)}
              </li>
            )}
            {row.status === 'failed' ? <li className="text-danger">{t('failed')}</li> : null}
          </ul>
        </li>
      ))}
    </ul>
  );
}
