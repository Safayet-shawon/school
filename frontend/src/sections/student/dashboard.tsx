'use client';

import { useTranslations } from 'next-intl';
import { Text } from '@/design-system/components/typography';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan, useHasModule, useWorkspace } from '@/platform/workspace-context';
import { NoticesCard } from '@/shared/notices/notices-card';
import {
  AttendanceCard,
  CalendarCard,
  ExamsCard,
  HomeworkCard,
  ResultCard,
  TodayCard,
} from '@/shared/portal/cards';
import { FeeSlot } from '@/shared/portal/fee-slot';
import { NextLesson } from '@/shared/portal/next-lesson';
import { NextSteps } from '@/shared/portal/next-steps';
import { WithDay } from '@/shared/portal/parts';
import { useSchoolDay } from '@/shared/portal/queries';
import { useStudentFacts } from '@/shared/portal/use-student-facts';

/** A student's day: where to be, what to do, and how it is going. */
export function StudentDashboard() {
  const t = useTranslations('Portal.home');
  const localized = useLocalized();
  const format = useFormat();
  const { session } = useWorkspace();
  const can = useCan();
  const has = useHasModule();
  const day = useSchoolDay().data;
  const { place, roll, institutionalId } = useStudentFacts();
  return (
    <>
      <div className="mb-4">
        <Text as="h1" variant="title">
          {t('hello', { name: localized(session.user.name) })}
        </Text>
        <p className="min-h-6 text-ink-secondary">
          {[place, roll, institutionalId].filter(Boolean).join(' · ')}
        </p>
        <p className="min-h-5 text-label text-ink-muted">
          {day
            ? format.dateTime(new Date(`${day.date}T12:00:00Z`), 'fullDate', { timeZone: 'UTC' })
            : null}
        </p>
      </div>
      <WithDay>
        {(school, readAt) => (
          <div className="grid grid-cols-1 gap-4">
            <NextLesson day={school} readAt={readAt} />
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <div className="grid grid-cols-1 gap-4">
                <NextSteps today={school.date} />
                <TodayCard today={school.date} />
                <HomeworkCard today={school.date} />
                {can('notices.view') ? <NoticesCard /> : null}
                {has('finance') ? <FeeSlot /> : null}
              </div>
              <div className="grid grid-cols-1 gap-4">
                <AttendanceCard today={school.date} />
                {has('examinations') ? (
                  <>
                    <ExamsCard today={school.date} />
                    <ResultCard />
                  </>
                ) : null}
                <CalendarCard today={school.date} />
              </div>
            </div>
          </div>
        )}
      </WithDay>
    </>
  );
}
