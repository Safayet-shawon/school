'use client';

import { useTranslations } from 'next-intl';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useFormat } from '@/i18n/use-format';
import { Facts } from '@/shared/forms/facts';
import { useDates } from '@/shared/forms/use-dates';
import { QueryView } from '@/shared/shell/query-view';
import { CaseRows } from './case-list';
import { LevelMark } from './marks';
import { useStudentDiscipline } from './queries';

/** The short version for a student's record. Whoever may see more opens a case from here. */
export function StudentDisciplineSummary({ studentId }: { studentId: string }) {
  const t = useTranslations('Discipline');
  const common = useTranslations('Common');
  const format = useFormat();
  const dates = useDates();
  const query = useStudentDiscipline(studentId);
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={4} label={common('loading')} />
        </Card>
      }
    >
      {({ warning, open, resolved, cases }) => (
        <div className="grid grid-cols-1 gap-4">
          <Card aria-labelledby="student-discipline" className="max-w-3xl">
            <CardHeader
              title={t('summaryTitle')}
              titleId="student-discipline"
              description={t('summaryAbout')}
            />
            <div className="px-4 pb-4 md:px-6">
              <Facts
                items={[
                  [
                    t('activeWarning'),
                    <span key="level">
                      <LevelMark level={warning.level} name={warning.name} />
                      {warning.endsOn ? (
                        <span className="block text-label font-normal text-ink-secondary">
                          {t('warningEnds', { date: dates.date(warning.endsOn) })}
                        </span>
                      ) : null}
                    </span>,
                  ],
                  [t('incidentsKept'), format.number(warning.incidents)],
                  [t('caseState.open'), format.number(open)],
                  [t('caseState.resolved'), format.number(resolved)],
                ]}
              />
            </div>
          </Card>
          <Card aria-labelledby="student-cases">
            <CardHeader title={t('cases')} titleId="student-cases" />
            <div className="border-t border-line">
              {cases.length === 0 ? (
                <p className="px-4 py-4 text-ink-secondary md:px-6">{t('noStudentCases')}</p>
              ) : (
                <CaseRows cases={cases} base="/admin/discipline" />
              )}
            </div>
          </Card>
        </div>
      )}
    </QueryView>
  );
}
