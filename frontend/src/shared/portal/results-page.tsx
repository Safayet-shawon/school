'use client';

import { BarChart3, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { PrintButton, PrintHead } from '../academic-planning/print-parts';
import { SubjectLines, useResultNumber } from '../examinations/result-parts';
import { PageHeader } from '../records/page-header';
import { useMoment } from '../records/use-moment';
import { QueryView } from '../shell/query-view';
import { BackLink, CardSkeleton, WithDay } from './parts';
import { useOwnResults } from './queries';
import { ResultBadge, ResultFigures, SubjectBars } from './result-parts';
import { useWho } from './who';

/** Every published result, the newest first. */
export function ResultsPage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.results');
  const words = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const number = useResultNumber();
  const { base } = useWho();
  const query = useOwnResults();
  return (
    <>
      <PageHeader title={shell('nav_own_results')} description={t('about')} />
      <Card className="max-w-4xl overflow-hidden">
        <QueryView query={query} loading={<CardSkeleton />}>
          {(results) =>
            results.length === 0 ? (
              <StateMessage icon={BarChart3} title={t('none')} description={t('noneBody')} />
            ) : (
              <ul className="divide-y divide-line">
                {results.map((result) => (
                  <li key={result.examId}>
                    <Link
                      href={`${base}/results/${result.examId}`}
                      className="flex items-center gap-4 px-4 py-4 transition-colors hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{localized(result.exam)}</span>
                        <span className="block text-label text-ink-secondary">
                          {localized(result.type)} ·{' '}
                          {format.dateTime(new Date(result.publishedAt), 'date')}
                        </span>
                        <span className="mt-1.5 block">
                          <ResultBadge status={result.status} />
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-caption text-ink-muted">{words('gpa')}</span>
                        <span className="block text-heading font-semibold">
                          {number(result.gpa, result.gpa === null ? undefined : 2)}
                        </span>
                        <span className="block text-label text-ink-secondary">
                          {result.grade ?? words('incompleteShort')}
                        </span>
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}

/** One published result with every subject, ready for paper. */
export function ResultPage({ examId }: { examId: string }) {
  const t = useTranslations('Portal.results');
  const { base } = useWho();
  const query = useOwnResults();
  return (
    <>
      <BackLink href={`${base}/results`}>{t('back')}</BackLink>
      <QueryView page query={query} loading={<CardSkeleton rows={6} />}>
        {(results) => {
          const result = results.find((row) => row.examId === examId);
          // Not published, not theirs or not there: the page cannot tell, and says only this.
          return result ? (
            <Result result={result} />
          ) : (
            <Card className="max-w-4xl">
              <StateMessage
                heading
                icon={BarChart3}
                title={t('notHere')}
                description={t('notHereBody')}
              />
            </Card>
          );
        }}
      </QueryView>
    </>
  );
}

function Result({ result }: { result: NonNullable<ReturnType<typeof useOwnResults>['data']>[0] }) {
  const t = useTranslations('Portal.results');
  const words = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const version = words('versionNumber', { number: format.number(result.version) });
  return (
    <div className="max-w-4xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div className="min-w-0">
          <h1 className="text-title font-semibold">{localized(result.exam)}</h1>
          <p className="text-ink-secondary">
            {localized(result.studentName)} · {localized(result.section)} ·{' '}
            {words('roll', { roll: format.number(result.roll) })}
          </p>
        </div>
        <PrintButton />
      </div>
      <WithDay>
        {({ date }) => (
          <PrintHead
            title={words('marksheetTitle', { exam: localized(result.exam) })}
            facts={[localized(result.scale), version, result.sample ? words('sampleRules') : null]}
            today={date}
          />
        )}
      </WithDay>
      <p className="mb-3 hidden font-semibold print:block">
        {localized(result.studentName)} · {localized(result.section)} ·{' '}
        {words('roll', { roll: format.number(result.roll) })}
      </p>
      <div className="grid grid-cols-1 gap-4">
        <Card className="grid grid-cols-1 gap-4 px-4 py-5 md:px-6 print:border-0 print:p-0 print:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <ResultFigures result={result} />
            <ResultBadge status={result.status} />
          </div>
          {result.status === 'incomplete' ? (
            <p className="text-label text-ink-secondary">{t('incompleteBody')}</p>
          ) : null}
        </Card>
        <Card aria-labelledby="result-bars" className="px-4 py-5 md:px-6 print:hidden">
          <h2 id="result-bars" className="mb-3 text-heading font-semibold">
            {t('atAGlance')}
          </h2>
          <SubjectBars result={result} />
        </Card>
        <Card className="hidden px-4 py-3 md:block md:px-6 print:block print:border-0 print:p-0 print:shadow-none">
          <SubjectLines subjects={result.subjects} />
        </Card>
      </div>
      <p className="mt-3 text-label text-ink-muted">
        {t('published', { at: moment(result.publishedAt), version })}{' '}
        {result.sample ? `${words('sampleRules')}.` : ''}
      </p>
      <p className="mt-1 text-label text-ink-muted print:hidden">{t('wrong')}</p>
    </div>
  );
}
