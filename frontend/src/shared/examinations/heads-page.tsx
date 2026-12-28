'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { ExamBadge, SampleRules } from './badges';
import { MarksProgress } from './exam-progress';
import { useExamOverview } from './queries';
import type { ExamBase } from './query';
import { SessionList } from './schedule-items';
import { WorkList } from './work-list';

/**
 * The examinations as the head of the school or of one shift sees them: what waits for a decision
 * and how far each examination is. The work itself stays with the examination controller.
 */
export function HeadsPage({
  base,
}: {
  base: Extract<ExamBase, '/leadership/examinations' | '/admin/examinations'>;
}) {
  const t = useTranslations('Examinations.home');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const query = useExamOverview();
  return (
    <>
      <PageHeader title={t('headsTitle')} description={t('headsAbout')} />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(data) => {
          const exams = data.exams.filter(({ stage }) => !['draft', 'cancelled'].includes(stage));
          return (
            <div className="grid gap-4">
              <SampleRules policy={data.policy} />
              <WorkList
                base={base}
                // The rest is the work of the controller, who has a workspace for it.
                work={data.work.filter(({ kind }) => ['approval', 'corrections'].includes(kind))}
              />
              <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                  <CardHeader title={t('exams')} />
                  {exams.length === 0 ? (
                    <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noExams')}</p>
                  ) : (
                    <ul className="divide-y divide-line">
                      {exams.map((exam) => (
                        <li key={exam.id} className="grid gap-2 px-4 py-4 md:px-6">
                          <p className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold">{localized(exam.name)}</span>
                            <ExamBadge kind="stage" value={exam.stage} />
                          </p>
                          <p className="text-label text-ink-secondary">
                            {dates.range(exam.startsOn, exam.endsOn)}
                          </p>
                          <MarksProgress exam={exam} />
                          {exam.resultVersion > 0 ? (
                            <Button asChild variant="secondary" size="sm" className="w-fit">
                              <Link href={`${base}/results/${exam.id}`}>
                                {t('seeResults')}
                                <span className="sr-only">: {localized(exam.name)}</span>
                              </Link>
                            </Button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <Card>
                  <CardHeader title={t('upcoming')} />
                  <SessionList items={data.upcoming} empty={t('noUpcoming')} />
                </Card>
              </div>
            </div>
          );
        }}
      </QueryView>
    </>
  );
}
