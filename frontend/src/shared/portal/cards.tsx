'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { DayList } from '../academic-planning/week-view';
import { QueryView } from '../shell/query-view';
import { AttendanceFigure, AttendanceLine } from './attendance-parts';
import { EventLine } from './calendar-page';
import { AdmitCardState, SittingLine } from './exam-parts';
import { HomeworkBadge, useDueText } from './homework-items';
import { MoreLink, Quiet } from './parts';
import {
  useFamilyCalendar,
  useOwnAttendance,
  useOwnExams,
  useOwnHomework,
  useOwnResults,
  useOwnRoutine,
} from './queries';
import { firstRanges } from './ranges';
import { ResultBadge, ResultFigures } from './result-parts';
import { useWho } from './who';

/** A card of the start page: a title, the way to everything, and its own loading and failure. */
export function PortalCard<T>({
  title,
  href,
  query,
  children,
}: {
  title: string;
  href: string;
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
}) {
  const id = useId();
  const common = useTranslations('Common');
  return (
    <Card aria-labelledby={id} className="overflow-hidden">
      <CardHeader title={title} titleId={id} action={<MoreLink href={href} of={title} />} />
      <QueryView
        query={query}
        name={title}
        loading={<SkeletonRows rows={2} label={common('loading')} />}
      >
        {children}
      </QueryView>
    </Card>
  );
}

const list = 'divide-y divide-line border-t border-line';
const line = 'px-4 py-3.5 md:px-6';

export function TodayCard({ today }: { today: string }) {
  const t = useTranslations('Portal.cards');
  const { base } = useWho();
  const query = useOwnRoutine(firstRanges.nextLessons(today));
  return (
    <PortalCard title={t('today')} href={`${base}/routine`} query={query}>
      {(schedule) => {
        const day = schedule.days.find(({ date }) => date === today);
        return (
          <div className="border-t border-line">
            {day ? <DayList day={day} known={['section']} /> : null}
          </div>
        );
      }}
    </PortalCard>
  );
}

export function HomeworkCard({ today }: { today: string }) {
  const t = useTranslations('Portal.cards');
  const localized = useLocalized();
  const due = useDueText(today);
  const { base } = useWho();
  return (
    <PortalCard title={t('homework')} href={`${base}/homework`} query={useOwnHomework()}>
      {(rows) => {
        const open = rows
          .filter(({ mark }) => mark === 'pending')
          .toSorted((a, b) => a.dueOn.localeCompare(b.dueOn))
          .slice(0, 4);
        return open.length === 0 ? (
          <Quiet>{t('noHomework')}</Quiet>
        ) : (
          <ul className={list}>
            {open.map((row) => (
              <li key={row.id} className={line}>
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <p className="min-w-0 font-semibold">{row.title}</p>
                  <HomeworkBadge mark={row.mark} />
                </div>
                <p className="text-label text-ink-secondary">
                  {localized(row.subject.name)} · {due(row.dueOn)}
                </p>
              </li>
            ))}
          </ul>
        );
      }}
    </PortalCard>
  );
}

export function AttendanceCard({ today }: { today: string }) {
  const t = useTranslations('Portal.cards');
  const { base } = useWho();
  const query = useOwnAttendance(firstRanges.lately(today));
  return (
    <PortalCard title={t('attendance')} href={`${base}/attendance`} query={query}>
      {({ tally, basis, rules, records }) => {
        const missed = records.filter(({ status }) => status !== 'present').slice(0, 3);
        return (
          <>
            <div className="border-t border-line px-4 py-4 md:px-6">
              <AttendanceFigure tally={tally} basis={basis} rules={rules} />
            </div>
            {tally.counted === 0 ? null : missed.length === 0 ? (
              <Quiet>{t('noMissed')}</Quiet>
            ) : (
              <ul aria-label={t('missed')} className={list}>
                {missed.map((row) => (
                  <li key={row.id} className={line}>
                    <AttendanceLine row={row} />
                  </li>
                ))}
              </ul>
            )}
          </>
        );
      }}
    </PortalCard>
  );
}

export function ExamsCard({ today }: { today: string }) {
  const t = useTranslations('Portal.cards');
  const localized = useLocalized();
  const { base } = useWho();
  return (
    <PortalCard title={t('exams')} href={`${base}/exams`} query={useOwnExams()}>
      {(exams) => {
        const next = exams
          .filter(({ over }) => !over)
          .toSorted((a, b) => a.startsOn.localeCompare(b.startsOn))[0];
        if (!next) return <Quiet>{t('noExams')}</Quiet>;
        return (
          <>
            <div className="grid gap-2 border-t border-line px-4 py-4 md:px-6">
              <p className="font-semibold">{localized(next.exam)}</p>
              <AdmitCardState exam={next} />
            </div>
            <ul className={list}>
              {next.sessions
                .filter(({ date }) => date >= today)
                .slice(0, 3)
                .map((row) => (
                  <li key={row.sessionId} className={line}>
                    <SittingLine row={row} />
                  </li>
                ))}
            </ul>
          </>
        );
      }}
    </PortalCard>
  );
}

export function ResultCard() {
  const t = useTranslations('Portal.cards');
  const localized = useLocalized();
  const format = useFormat();
  const { base } = useWho();
  return (
    <PortalCard title={t('result')} href={`${base}/results`} query={useOwnResults()}>
      {([latest]) =>
        latest ? (
          <div className="grid gap-3 border-t border-line px-4 py-4 md:px-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <Link
                  href={`${base}/results/${latest.examId}`}
                  className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline md:min-h-0"
                >
                  {localized(latest.exam)}
                </Link>
                <p className="text-label text-ink-muted">
                  {format.dateTime(new Date(latest.publishedAt), 'date')}
                </p>
              </div>
              <ResultBadge status={latest.status} />
            </div>
            <ResultFigures result={latest} />
          </div>
        ) : (
          <Quiet>{t('noResult')}</Quiet>
        )
      }
    </PortalCard>
  );
}

export function CalendarCard({ today }: { today: string }) {
  const t = useTranslations('Portal.cards');
  const { workspace } = useWorkspace();
  const query = useFamilyCalendar(firstRanges.ahead(today));
  return (
    <PortalCard title={t('calendar')} href={`/${workspace.slug}/calendar`} query={query}>
      {({ events }) =>
        events.length === 0 ? (
          <Quiet>{t('noEvents')}</Quiet>
        ) : (
          <ul className={list}>
            {events.slice(0, 4).map((row) => (
              <li key={row.id} className={line}>
                <EventLine row={row} />
              </li>
            ))}
          </ul>
        )
      }
    </PortalCard>
  );
}
