'use client';

import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { ExamResults, StudentResult } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { Select } from '@/design-system/components/select';
import { SkeletonRows } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { PrintButton, PrintHead } from '@/shared/academic-planning/print-parts';
import { QueryView } from '@/shared/shell/query-view';
import { SampleRules } from './badges';
import { useExamOverview, useResults } from './queries';
import type { ExamBase } from './query';
import { SubjectLines, useResultNumber } from './result-parts';
import { useResultView } from './use-result-view';

type Kind = 'sheet' | 'marksheets';

/** Paper for the notice board and for the students. A preview says on every page that it is one. */
export function ResultsPrintPage({ examId, base }: { examId: string; base: ExamBase }) {
  const t = useTranslations('Examinations.results');
  const common = useTranslations('Common');
  const view = useResultView();
  const query = useResults(examId, view.query);
  return (
    <QueryView
      page
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={8} label={common('loading')} />
        </Card>
      }
    >
      {(results) => (
        <>
          <Link
            href={`${base}/results/${examId}${view.address ? `?${view.address}` : ''}`}
            className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline print:hidden"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t('backToResults')}
          </Link>
          <Papers results={results} view={view} />
        </>
      )}
    </QueryView>
  );
}

function Papers({
  results,
  view,
}: {
  results: ExamResults;
  view: ReturnType<typeof useResultView>;
}) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const [kind, setKind] = useState<Kind>('sheet');
  const [studentId, setStudentId] = useState('*');
  const sections = results.sections.filter(
    ({ section }) => !view.query.sectionId || section.id === view.query.sectionId,
  );
  const students = results.students.filter(
    ({ student }) => studentId === '*' || student.id === studentId,
  );
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-title font-semibold">{t('printTitle')}</h1>
          <p className="text-ink-secondary">{localized(results.exam.name)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <Segmented<Kind>
            label={t('printWhat')}
            value={kind}
            onValueChange={setKind}
            options={[
              { value: 'sheet', label: t('resultSheet') },
              { value: 'marksheets', label: t('marksheets') },
            ]}
          />
          <PrintButton />
        </div>
      </div>
      <SampleRules policy={results.policy} className="mb-4 print:hidden" />
      {kind === 'sheet' ? (
        sections.map(({ section }) => (
          <ResultSheet
            key={section.id}
            results={results}
            title={localized(section.name)}
            students={results.students.filter((row) => row.section.id === section.id)}
          />
        ))
      ) : (
        <>
          <Select
            aria-label={t('student')}
            value={studentId}
            onValueChange={setStudentId}
            options={[
              { value: '*', label: t('everyStudent') },
              ...results.students.map(({ student }) => ({
                value: student.id,
                label: localized(student.name),
              })),
            ]}
            className="mb-4 sm:w-80 print:hidden"
          />
          {students.map((result) => (
            <Marksheet key={result.student.id} results={results} result={result} />
          ))}
        </>
      )}
    </>
  );
}

function useHead(results: ExamResults) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  return [
    results.version === null
      ? t('provisionalTitle')
      : t('versionNumber', { number: format.number(results.version) }),
    t('scaleUsed', {
      scale: localized(results.policy.template.name),
      number: format.number(results.policy.revision),
    }),
    results.policy.sample ? t('sampleRules') : null,
  ];
}

function ResultSheet({
  results,
  title,
  students,
}: {
  results: ExamResults;
  title: string;
  students: readonly StudentResult[];
}) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const number = useResultNumber();
  const head = useHead(results);
  const today = useExamOverview().data?.today ?? results.exam.endsOn;
  const subjects = [
    ...new Map(
      students.flatMap((row) => row.subjects.map((item) => [item.examSubjectId, item.subject])),
    ),
  ];
  return (
    <Card className="wide-sheet mb-4 break-after-page p-4 last:break-after-auto md:p-6 print:mb-0 print:border-0 print:p-0 print:shadow-none">
      <PrintHead title={`${localized(results.exam.name)}: ${title}`} facts={head} today={today} />
      <h2 className="mb-3 text-heading font-semibold print:hidden">{title}</h2>
      <div
        data-scrolls-sideways
        className="overflow-x-auto print:overflow-visible"
        // Reachable by keyboard, because it scrolls sideways on a narrow screen.
        tabIndex={0}
        role="region"
        aria-label={title}
      >
        <table className="w-full border-collapse text-left text-label print:text-caption">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-line-strong">
              <th scope="col" className="py-1.5 pr-2">
                {t('rollShort')}
              </th>
              <th scope="col" className="px-2 py-1.5">
                {t('student')}
              </th>
              {subjects.map(([id, subject]) => (
                <th key={id} scope="col" className="px-2 py-1.5 text-right">
                  {localized(subject.name)}
                </th>
              ))}
              <th scope="col" className="px-2 py-1.5 text-right">
                {t('total')}
              </th>
              <th scope="col" className="px-2 py-1.5 text-right">
                {t('gpa')}
              </th>
              <th scope="col" className="px-2 py-1.5">
                {t('grade')}
              </th>
            </tr>
          </thead>
          <tbody>
            {students.map((row) => (
              <tr key={row.student.id} className="break-inside-avoid border-b border-line">
                <td className="py-1.5 pr-2 tabular-nums">{format.number(row.student.roll)}</td>
                <th scope="row" className="px-2 py-1.5 font-semibold">
                  {localized(row.student.name)}
                </th>
                {subjects.map(([id]) => {
                  const subject = row.subjects.find((item) => item.examSubjectId === id);
                  return (
                    <td key={id} className="px-2 py-1.5 text-right whitespace-nowrap tabular-nums">
                      {subject
                        ? `${number(subject.total)}${subject.grade ? ` (${subject.grade})` : ''}`
                        : ''}
                    </td>
                  );
                })}
                <td className="px-2 py-1.5 text-right tabular-nums">{number(row.total)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {number(row.gpa, results.policy.rules.gpaDecimals)}
                </td>
                <td className="px-2 py-1.5">{row.grade ?? t('incompleteShort')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Marksheet({ results, result }: { results: ExamResults; result: StudentResult }) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const number = useResultNumber();
  const head = useHead(results);
  const today = useExamOverview().data?.today ?? results.exam.endsOn;
  return (
    <Card className="mb-4 break-after-page p-4 last:break-after-auto md:p-6 print:mb-0 print:border-0 print:p-0 print:shadow-none">
      <PrintHead
        title={t('marksheetTitle', { exam: localized(results.exam.name) })}
        facts={head}
        today={today}
      />
      <h2 className="text-heading font-semibold">{localized(result.student.name)}</h2>
      <p className="mb-3 text-ink-secondary">
        {localized(result.section.name)} · {t('roll', { roll: format.number(result.student.roll) })}{' '}
        · {result.student.institutionalId}
      </p>
      <SubjectLines subjects={result.subjects} />
      <p className="mt-4 flex flex-wrap gap-x-8 gap-y-1 border-t border-line-strong pt-3 font-semibold">
        <span>
          {t('total')}:{' '}
          {result.total === null
            ? t('noValue')
            : `${format.number(result.total)} / ${format.number(result.maxTotal)}`}
        </span>
        <span>
          {t('gpa')}: {number(result.gpa, results.policy.rules.gpaDecimals)}
        </span>
        <span>
          {t('grade')}: {result.grade ?? t('incompleteShort')}
        </span>
      </p>
      <div className="mt-16 hidden justify-between text-label print:flex">
        {(['classTeacher', 'controller', 'head'] as const).map((key) => (
          <span key={key} className="w-40 border-t border-ink pt-1 text-center">
            {t(`sign.${key}`)}
          </span>
        ))}
      </div>
    </Card>
  );
}
