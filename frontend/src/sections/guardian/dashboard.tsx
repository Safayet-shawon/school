'use client';

import { CalendarClock, MailOpen, MessageSquareText, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { guardianMessagesService } from '@/api/services/discipline';
import type { OwnRecord, OwnSchoolDay } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCan, useHasModule, useQueryKeys, useWorkspace } from '@/platform/workspace-context';
import { useDates } from '@/shared/forms/use-dates';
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
import { NextSteps, type Step } from '@/shared/portal/next-steps';
import { CardSkeleton, WithDay } from '@/shared/portal/parts';
import { useChildren, useSchoolDay } from '@/shared/portal/queries';
import { AboutChild, useWho } from '@/shared/portal/who';
import { QueryView } from '@/shared/shell/query-view';
import { ChildChoice } from './child-choice';
import { useOwnRequests } from './queries';

/** One child at a time: first what needs an answer, then how the child is doing. */
export function GuardianDashboard({ chosen }: { chosen: string | null }) {
  const t = useTranslations('Portal.home');
  const own = useTranslations('Own');
  const localized = useLocalized();
  const format = useFormat();
  const { session } = useWorkspace();
  const day = useSchoolDay().data;
  const children = useChildren();
  return (
    <>
      <div className="mb-4">
        <Text as="h1" variant="title">
          {t('hello', { name: localized(session.user.name) })}
        </Text>
        <p className="min-h-6 text-ink-secondary">
          {day
            ? format.dateTime(new Date(`${day.date}T12:00:00Z`), 'fullDate', { timeZone: 'UTC' })
            : null}
        </p>
      </div>
      <QueryView query={children} loading={<CardSkeleton rows={2} />}>
        {(rows) => {
          // An address that names somebody else's child simply opens the own first one.
          const child = rows.find(({ id }) => id === chosen) ?? rows[0];
          return child ? (
            <>
              <ChildChoice
                childRows={rows}
                studentId={child.id}
                hrefOf={(id) => `/guardian?child=${id}`}
              />
              <AboutChild studentId={child.id}>
                <WithDay>{(school) => <Child child={child} day={school} />}</WithDay>
              </AboutChild>
            </>
          ) : (
            <Card>
              <StateMessage
                icon={UsersRound}
                title={own('noChildren')}
                description={own('noChildrenBody')}
              />
            </Card>
          );
        }}
      </QueryView>
    </>
  );
}

/** What only a guardian can do for this child: answer the school, or come to it. */
function useGuardianSteps(studentId: string, today: string) {
  const t = useTranslations('Portal.steps');
  const words = useTranslations('Discipline');
  const dates = useDates();
  const keys = useQueryKeys();
  const mayAnswer = useCan()('discipline.acknowledge');
  const messages = useQuery({
    queryKey: keys.own.messages,
    queryFn: ({ signal }) => guardianMessagesService.list(signal),
    enabled: mayAnswer,
  });
  const requests = useOwnRequests();
  const about = messages.data?.find(({ child }) => child.id === studentId);
  const steps: Step[] = [
    ...(about?.meetings ?? [])
      .filter((row) => row.mayAnswer)
      .map((row): Step => ({
        key: row.id,
        icon: CalendarClock,
        title: t('meeting'),
        detail: row.date ? dates.date(row.date) : words('guardian.noTime'),
        href: '/guardian/messages',
        on: row.date ?? today,
      })),
    ...(about?.contacts ?? [])
      .filter((row) => !row.acknowledgedAt)
      .map((row): Step => ({
        key: row.id,
        icon: MailOpen,
        title: t('message'),
        detail: t('answerBy', { date: dates.date(row.answerBy) }),
        href: '/guardian/messages',
        on: row.answerBy,
      })),
    ...(requests.data ?? [])
      .filter(
        (row) =>
          row.child.id === studentId && row.appointment !== null && row.appointment.date >= today,
      )
      .map((row): Step => ({
        key: row.id,
        icon: MessageSquareText,
        title: t('appointment'),
        detail: `${dates.date(row.appointment!.date)}, ${dates.clock(row.appointment!.startsAt)}, ${row.appointment!.place}`,
        href: '/guardian/requests',
        on: row.appointment!.date,
      })),
  ];
  return { steps, queries: mayAnswer ? [messages, requests] : [requests] };
}

function Child({ child, day }: { child: OwnRecord; day: OwnSchoolDay }) {
  const t = useTranslations('Portal.home');
  const localized = useLocalized();
  const can = useCan();
  const has = useHasModule();
  const { base } = useWho();
  const today = day.date;
  const { steps, queries } = useGuardianSteps(child.id, today);
  const name = localized(child.name);
  return (
    <section aria-label={name} className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <div className="flex flex-wrap gap-2 lg:col-span-2">
        <Button asChild className="max-sm:w-full">
          <Link href={base}>{t('openChild', { name })}</Link>
        </Button>
        <Button asChild variant="secondary" className="max-sm:w-full">
          <Link href={`/guardian/requests/new?child=${child.id}`}>{t('ask')}</Link>
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-4">
        <NextSteps today={today} extra={steps} also={queries} />
        <AttendanceCard today={today} />
        <HomeworkCard today={today} />
        <TodayCard today={today} />
        {can('notices.view') ? <NoticesCard /> : null}
      </div>
      <div className="grid grid-cols-1 gap-4">
        {has('examinations') ? (
          <>
            <ExamsCard today={today} />
            <ResultCard />
          </>
        ) : null}
        {has('finance') ? <FeeSlot /> : null}
        <CalendarCard today={today} />
      </div>
    </section>
  );
}
