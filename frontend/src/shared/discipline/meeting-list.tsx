'use client';

import { CalendarClock, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { MeetingStatus } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useDates } from '@/shared/forms/use-dates';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { MeetingBadge } from './marks';
import { useMeetings } from './queries';
import { meetingQueryOf, type DisciplineBase } from './query';

const statuses = [
  'requested',
  'scheduled',
  'confirmed',
  'completed',
  'not_attended',
  'cancelled',
] as const satisfies readonly MeetingStatus[];

/** Every meeting with guardians the reader looks after, the nearest first. */
export function MeetingsPage({ base }: { base: DisciplineBase }) {
  const t = useTranslations('Discipline');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const list = useUrlList(['status']);
  const query = useMeetings(meetingQueryOf(list.query));
  return (
    <>
      <PageHeader title={t('meetingsTitle')} description={t('meetingsAbout')} />
      <Card>
        <ListToolbar
          filters={[
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: statuses.map((value) => ({ value, label: t(`meetingStatus.${value}`) })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={CalendarClock}
                title={t('noMeetings')}
                description={t('noMeetingsBody')}
              />
            ) : (
              <div
                aria-busy={query.isPlaceholderData}
                className="transition-opacity aria-busy:opacity-60"
              >
                <ul className="divide-y divide-line">
                  {data.items.map(({ meeting, caseId, student, section }) => (
                    <li key={meeting.id}>
                      <Link
                        href={`${base}/${caseId}`}
                        className="flex items-start gap-3 px-4 py-4 transition-colors hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <span className="font-semibold">{localized(student.name)}</span>
                            <MeetingBadge status={meeting.status} />
                          </span>
                          <span className="block text-label text-ink-secondary">
                            {localized(section.name)} ·{' '}
                            {meeting.date && meeting.startsAt && meeting.endsAt
                              ? `${dates.date(meeting.date)}, ${dates.hours(meeting.startsAt, meeting.endsAt)} · ${meeting.place}`
                              : t('noTimeYet')}
                          </span>
                          <span className="mt-1 block break-words">{meeting.purpose}</span>
                        </span>
                        <ChevronRight
                          className="mt-1 size-4.5 shrink-0 text-ink-muted"
                          aria-hidden
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}
