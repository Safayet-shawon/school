'use client';

import { CalendarX2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import type { ExamOverview, ExamSummary } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { Field } from '@/design-system/components/field';
import { Select } from '@/design-system/components/select';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useExamOverview } from '@/shared/examinations/queries';
import { QueryView } from '@/shared/shell/query-view';

/** Writes one choice to the address and forgets the choices that depended on it. */
export function choose(key: string, value: string, forget: readonly string[] = []) {
  const address = new URL(window.location.href);
  address.searchParams.set(key, value);
  for (const other of forget) address.searchParams.delete(other);
  window.history.replaceState(null, '', address);
}

/** Only an examination with a published schedule has sittings to prepare. */
export const examsToPrepare = ({ exams, today }: Pick<ExamOverview, 'exams' | 'today'>) =>
  exams
    .filter(({ scheduleVersion, stage }) => scheduleVersion > 0 && stage !== 'cancelled')
    // The next one first, then the ones that are over.
    .sort(
      (a, b) =>
        Number(a.endsOn < today) - Number(b.endsOn < today) ||
        (a.endsOn < today
          ? b.startsOn.localeCompare(a.startsOn)
          : a.startsOn.localeCompare(b.startsOn)),
    );

/** Asks for the examination first. The one that comes next is chosen already. */
export function ExamChoice({
  children,
  more,
}: {
  children: (exam: ExamSummary, today: string) => ReactNode;
  /** A second choice that stands beside the first one. */
  more?: (exam: ExamSummary) => ReactNode;
}) {
  const t = useTranslations('Examinations');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const asked = useSearchParams().get('examId');
  const query = useExamOverview();
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={5} label={common('loading')} />
        </Card>
      }
    >
      {(data) => {
        const exams = examsToPrepare(data);
        const exam = exams.find(({ id }) => id === asked) ?? exams[0];
        if (!exam) {
          return (
            <Card>
              <StateMessage
                icon={CalendarX2}
                title={t('noScheduleYet')}
                description={t('noScheduleYetBody')}
              />
            </Card>
          );
        }
        return (
          <>
            <Card className="mb-4 grid gap-4 p-4 sm:grid-cols-2 md:px-6 print:hidden">
              <Field label={t('exam')}>
                <Select
                  value={exam.id}
                  onValueChange={(id) => choose('examId', id, ['sessionId', 'sectionId', 'page'])}
                  options={exams.map(({ id, name }) => ({ value: id, label: localized(name) }))}
                />
              </Field>
              {more?.(exam)}
            </Card>
            {children(exam, data.today)}
          </>
        );
      }}
    </QueryView>
  );
}
