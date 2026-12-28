'use client';

import { useTranslations } from 'next-intl';
import type { ExamPolicy, StudentResult, SubjectResult } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useMarkText } from './marks-sheet';

/** A number of a result, or the word for "none yet". An unfinished result never shows a zero. */
export function useResultNumber() {
  const t = useTranslations('Examinations.results');
  const format = useFormat();
  return (value: number | null, digits?: number) =>
    value === null
      ? t('noValue')
      : digits === undefined
        ? format.number(value)
        : format.number(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Every subject of one student: the marks by part, what counted, and the grade it gave. */
export function SubjectLines({
  subjects,
  gpaDecimals = 2,
}: {
  subjects: readonly SubjectResult[];
  gpaDecimals?: number;
}) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const mark = useMarkText();
  const number = useResultNumber();
  return (
    <div
      className="overflow-x-auto"
      // Reachable by keyboard, because it scrolls sideways on a narrow screen.
      tabIndex={0}
      role="region"
      aria-label={t('subjects')}
    >
      <table className="w-full min-w-md border-collapse text-left text-label">
        <caption className="sr-only">{t('subjects')}</caption>
        <thead>
          <tr className="border-b border-line-strong text-caption text-ink-secondary">
            <th scope="col" className="py-2 pr-3 font-semibold">
              {t('subject')}
            </th>
            <th scope="col" className="px-3 py-2 font-semibold">
              {t('parts')}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">
              {t('marks')}
            </th>
            <th scope="col" className="px-3 py-2 font-semibold">
              {t('grade')}
            </th>
            <th scope="col" className="py-2 pl-3 text-right font-semibold">
              {t('point')}
            </th>
          </tr>
        </thead>
        <tbody>
          {subjects.map((row) => (
            <tr key={row.examSubjectId} className="border-b border-line align-top last:border-b-0">
              <th scope="row" className="py-2 pr-3 font-semibold">
                {localized(row.subject.name)}
                {row.optional ? (
                  <span className="block text-caption font-normal text-ink-muted">
                    {t('optional')}
                  </span>
                ) : null}
              </th>
              <td className="px-3 py-2">
                {row.components.map((part) => (
                  <span key={part.componentId} className="block">
                    {localized(part.name)}: {mark(part)}{' '}
                    <span className="text-ink-muted">/ {format.number(part.maxMarks)}</span>
                    {part.passed === false ? (
                      <span className="text-danger"> · {t('partFailed')}</span>
                    ) : null}
                  </span>
                ))}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {row.total === null
                  ? t('noValue')
                  : `${format.number(row.total)} / ${format.number(row.maxTotal)}`}
              </td>
              <td className="px-3 py-2">
                <span className="font-semibold">
                  {row.status === 'exempt' ? t('exempt') : (row.grade ?? t('incompleteShort'))}
                </span>
                {row.status === 'failed' ? (
                  <span className="block text-caption text-danger">{t('failed')}</span>
                ) : null}
              </td>
              <td className="py-2 pl-3 text-right tabular-nums">
                {number(row.point, row.point === null ? undefined : gpaDecimals)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** How the figures came about, step by step, under the revision of the rules that was used. */
export function Explanation({ result, policy }: { result: StudentResult; policy: ExamPolicy }) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  return (
    <div className="grid gap-3 text-label">
      <p>
        {t('scaleUsed', {
          scale: localized(policy.template.name),
          number: format.number(policy.revision),
        })}
      </p>
      <ul className="grid gap-1.5">
        {result.subjects
          .filter((row) => row.percent !== null || row.notes.length > 0)
          .map((row) => (
            <li key={row.examSubjectId}>
              <span className="font-semibold">{localized(row.subject.name)}</span>
              {row.percent !== null && row.countedPercent !== null
                ? ` ${t('percentCounts', {
                    percent: format.number(row.percent, { maximumFractionDigits: 2 }),
                    counted: format.number(row.countedPercent),
                  })}`
                : ''}
              {row.notes.map((note) => (
                <span key={note} className="block text-ink-secondary">
                  {t(`note.${note}`)}
                </span>
              ))}
            </li>
          ))}
      </ul>
      <ol className="list-decimal pl-5">
        {result.steps.map((step, index) => (
          <li key={index}>
            {t(`step.${step.code}`, {
              value:
                step.value === null
                  ? ''
                  : /^-?\d+(\.\d+)?$/.test(step.value)
                    ? format.number(Number(step.value), { maximumFractionDigits: 4 })
                    : step.value,
            })}
          </li>
        ))}
      </ol>
    </div>
  );
}
