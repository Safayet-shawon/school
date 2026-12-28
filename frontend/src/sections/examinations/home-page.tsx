'use client';

import { CalendarPlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useDates } from '@/shared/forms/use-dates';
import { ExamBadge, SampleRules } from '@/shared/examinations/badges';
import { MarksProgress } from '@/shared/examinations/exam-progress';
import { ExamHistory } from '@/shared/examinations/history';
import { useExamOverview } from '@/shared/examinations/queries';
import { SessionList } from '@/shared/examinations/schedule-items';
import { WorkList } from '@/shared/examinations/work-list';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';

const base = '/examinations';

/** What the controller has to do next comes first. Everything else on the page explains it. */
export function ControllerHome() {
  const t = useTranslations('Examinations.home');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const query = useExamOverview();
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          query.data?.may.create ? (
            <Button asChild size="lg" className="max-sm:w-full">
              <Link href={`${base}/exams/new`}>
                <CalendarPlus aria-hidden />
                {t('create')}
              </Link>
            </Button>
          ) : null
        }
      />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(data) => {
          const running = data.exams.filter(
            ({ stage }) => stage !== 'cancelled' && stage !== 'published' && stage !== 'draft',
          );
          return (
            <div className="grid gap-4">
              <SampleRules policy={data.policy} />
              <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <WorkList work={data.work} base={base} />
                <Card>
                  <CardHeader title={t('running')} />
                  {running.length === 0 ? (
                    <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noRunning')}</p>
                  ) : (
                    <ul className="divide-y divide-line">
                      {running.map((exam) => (
                        <li key={exam.id} className="grid gap-2 px-4 py-4 md:px-6">
                          <p className="flex flex-wrap items-center justify-between gap-2">
                            <Link
                              href={`${base}/exams/${exam.id}`}
                              className="inline-flex min-h-11 items-center font-semibold hover:text-primary hover:underline md:min-h-0"
                            >
                              {localized(exam.name)}
                            </Link>
                            <ExamBadge kind="stage" value={exam.stage} />
                          </p>
                          <p className="text-label text-ink-secondary">
                            {dates.range(exam.startsOn, exam.endsOn)}
                          </p>
                          <MarksProgress exam={exam} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
              <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                  <CardHeader
                    title={t('upcoming')}
                    action={
                      <Button asChild size="sm" variant="secondary">
                        <Link href={`${base}/schedule`}>{t('wholeSchedule')}</Link>
                      </Button>
                    }
                  />
                  <SessionList items={data.upcoming} empty={t('noUpcoming')} />
                </Card>
                <Card>
                  <CardHeader title={t('activity')} />
                  <div className="px-4 pb-5 md:px-6">
                    <ExamHistory items={data.activity} />
                  </div>
                </Card>
              </div>
            </div>
          );
        }}
      </QueryView>
    </>
  );
}
