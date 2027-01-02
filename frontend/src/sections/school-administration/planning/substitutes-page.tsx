'use client';

import { CalendarOff, UserRoundCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { coversService } from '@/api/services/planning';
import type { CoverAssignment, ScheduledLesson } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { DateInput } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { DateSteps } from '@/shared/academic-planning/date-steps';
import { useChange, useCoverDay, useCovers } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { isCalendarDay } from '@/shared/calendar-day';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { ReasonDialog } from '@/shared/records/reason-dialog';
import { StatusBadge } from '@/shared/records/status-badge';
import { useMoment } from '@/shared/records/use-moment';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { ListPanel, useList } from '../kit/list-panel';

const AssignDialog = whenOpened(() =>
  import('./assign-dialog').then((module) => module.AssignDialog),
);

/** One day at a time: which lesson needs somebody, and who is free for it. */
export function SubstitutesPage() {
  const t = useTranslations('Planning.substitutes');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <WithReference>
        {(reference) => (
          <PageTabs
            label={t('title')}
            tabs={[
              { value: 'day', label: t('day'), content: <Day today={reference.today} /> },
              { value: 'history', label: t('history'), content: <Covers /> },
            ]}
          />
        )}
      </WithReference>
    </>
  );
}

const everyone = '*';

function Day({ today }: { today: string }) {
  const t = useTranslations('Planning.substitutes');
  const words = useTranslations('Planning.schedule');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const { weekStartsOn } = useWorkspace().institution;
  const [day, setDay] = useState(today);
  const [away, setAway] = useState(everyone);
  const [lesson, setLesson] = useState<ScheduledLesson | null>(null);
  const query = useCoverDay(day);
  const teachers = new Map(
    (query.data?.lessons ?? []).flatMap(({ teacher }) =>
      teacher ? [[teacher.id, localized(teacher.name)] as const] : [],
    ),
  );
  const chosen = teachers.has(away) ? away : everyone;
  return (
    <Card aria-label={t('day')}>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-3 md:px-6">
        <DateSteps
          span="day"
          day={day}
          today={today}
          weekStartsOn={weekStartsOn}
          onChange={setDay}
        />
        <div className="flex flex-wrap gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-1">
          <DateInput
            aria-label={t('chooseDay')}
            value={day}
            onChange={(event) =>
              isCalendarDay(event.target.value) ? setDay(event.target.value) : undefined
            }
            className="sm:w-44"
          />
          <Select
            aria-label={t('awayTeacher')}
            value={chosen}
            onValueChange={setAway}
            options={[
              { value: everyone, label: t('allTeachers') },
              ...[...teachers]
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([value, label]) => ({ value, label })),
            ]}
            className="sm:w-60"
          />
        </div>
      </div>
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(data) => {
          const lessons = data.lessons.filter(
            (item) => chosen === everyone || item.teacher?.id === chosen,
          );
          if (!data.open || lessons.length === 0) {
            return (
              <StateMessage
                icon={CalendarOff}
                title={data.open ? words('noLessons') : words('closed')}
                description={
                  data.events.map((event) => localized(event.title)).join(', ') || t('noneBody')
                }
              />
            );
          }
          return (
            <div
              // Until the chosen day is here, its lessons cannot be mistaken for the last one's.
              aria-busy={query.isPlaceholderData}
              inert={query.isPlaceholderData}
              className="transition-opacity aria-busy:opacity-60"
            >
              <Lessons lessons={lessons} onAssign={setLesson} />
            </div>
          );
        }}
      </QueryView>
      <AssignDialog
        key={lesson?.id}
        open={lesson !== null}
        lesson={lesson}
        onClose={() => setLesson(null)}
      />
    </Card>
  );
}

function Lessons({
  lessons,
  onAssign,
}: {
  lessons: readonly ScheduledLesson[];
  onAssign: (lesson: ScheduledLesson) => void;
}) {
  const t = useTranslations('Planning.substitutes');
  const words = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const dates = useDates();
  return (
    <DataTable
      caption={t('day')}
      rows={lessons}
      getKey={(row) => row.id}
      columns={[
        {
          key: 'lesson',
          header: t('lesson'),
          role: 'lead',
          cell: (row) => (
            <>
              <span className="block font-semibold">
                {localized(row.section.name)}, {localized(row.subject.name)}
              </span>
              <span className="block text-caption text-ink-muted">
                {row.room ? localized(row.room.name) : words('noRoom')}
              </span>
            </>
          ),
        },
        {
          key: 'time',
          header: words('time'),
          cell: (row) => (
            <span className="tabular-nums">{dates.hours(row.startsAt, row.endsAt)}</span>
          ),
        },
        {
          key: 'teacher',
          header: t('regular'),
          cell: (row) => (row.teacher ? localized(row.teacher.name) : words('noTeacher')),
        },
        {
          key: 'cover',
          header: t('substitute'),
          cell: (row) =>
            row.state === 'paused' ? (
              <Badge tone="neutral">{words('paused')}</Badge>
            ) : row.cover ? (
              <Badge tone="success" icon={UserRoundCheck}>
                {localized(row.cover.teacher.name)}
              </Badge>
            ) : (
              <span className="text-ink-muted">{t('notNeeded')}</span>
            ),
        },
        {
          key: 'action',
          header: t('action'),
          role: 'action',
          align: 'end',
          cell: (row) =>
            row.cover || row.state === 'paused' || row.over ? null : (
              <Button
                variant="secondary"
                size="sm"
                className="max-md:w-full"
                onClick={() => onAssign(row)}
              >
                {t('assign')}
                <span className="sr-only">
                  : {localized(row.section.name)}, {localized(row.subject.name)}
                </span>
              </Button>
            ),
        },
      ]}
    />
  );
}

/** Every assignment that was ever made. A cancelled one stays, with the reason. */
function Covers() {
  const t = useTranslations('Planning.substitutes');
  const words = useTranslations('Admin');
  const localized = useLocalized();
  const dates = useDates();
  const moment = useMoment();
  const list = useList();
  const query = useCovers({ pageSize: 10, ...list.query });
  const [cancelling, setCancelling] = useState<CoverAssignment | null>(null);
  return (
    <ListPanel
      title={t('history')}
      icon={UserRoundCheck}
      empty={t('historyNone')}
      emptyBody={t('historyNoneBody')}
      list={list}
      query={query}
      filters={[
        {
          key: 'status',
          label: words('common.status'),
          all: words('common.allStatuses'),
          options: (['assigned', 'cancelled'] as const).map((value) => ({
            value,
            label: words(`status.${value}`),
          })),
        },
        { key: 'from', label: t('from'), kind: 'day' },
        { key: 'to', label: t('to'), kind: 'day' },
      ]}
      after={
        cancelling ? <CancelCover cover={cancelling} onClose={() => setCancelling(null)} /> : null
      }
    >
      {(items) => (
        <DataTable
          caption={t('history')}
          rows={items}
          getKey={(row) => row.id}
          columns={[
            {
              key: 'lesson',
              header: t('lesson'),
              role: 'lead',
              cell: (row) => (
                <>
                  <span className="block font-semibold">
                    {localized(row.section.name)}, {localized(row.subject.name)}
                  </span>
                  <span className="block text-caption text-ink-muted tabular-nums">
                    {dates.date(row.date)}, {dates.hours(row.startsAt, row.endsAt)}
                  </span>
                </>
              ),
            },
            {
              key: 'teachers',
              header: t('substitute'),
              cell: (row) => (
                <>
                  <span className="block font-medium">{localized(row.teacher.name)}</span>
                  <span className="block text-caption text-ink-muted">
                    {t('insteadOf', { teacher: localized(row.regularTeacher.name) })}
                  </span>
                </>
              ),
            },
            {
              key: 'status',
              header: words('common.status'),
              cell: (row) => <StatusBadge status={row.status} />,
            },
            {
              key: 'by',
              header: t('trail'),
              cell: (row) => (
                <span className="block text-label">
                  {t('assignedBy', {
                    person: localized(row.assignedBy),
                    date: moment(row.assignedAt),
                  })}
                  {row.reason ? (
                    <span className="block text-ink-secondary">{row.reason}</span>
                  ) : null}
                  {row.cancelledBy && row.cancelledAt ? (
                    <span className="mt-1 block">
                      {t('cancelledBy', {
                        person: localized(row.cancelledBy),
                        date: moment(row.cancelledAt),
                      })}
                      <span className="block text-ink-secondary">{row.cancelReason}</span>
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'action',
              header: t('action'),
              role: 'action',
              align: 'end',
              cell: (row) =>
                row.mayCancel ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="max-md:w-full"
                    onClick={() => setCancelling(row)}
                  >
                    {t('cancel')}
                    <span className="sr-only">
                      : {localized(row.section.name)}, {dates.date(row.date)}
                    </span>
                  </Button>
                ) : null,
            },
          ]}
        />
      )}
    </ListPanel>
  );
}

function CancelCover({
  cover,
  onClose,
}: {
  cover: { id: string; version: number };
  onClose: () => void;
}) {
  const t = useTranslations('Planning.substitutes');
  const refusal = useRefusal();
  const cancel = useChange((reason: string) =>
    coversService.cancel(cover.id, { version: cover.version, reason }),
  );
  return (
    <ReasonDialog
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('cancelTitle')}
      description={t('cancelBody')}
      confirmLabel={t('cancel')}
      tone="danger"
      reason="required"
      loading={cancel.isPending}
      problem={refusal(cancel.error)}
      onConfirm={(reason) =>
        cancel.mutate(reason, {
          onSuccess: () => {
            toast.success(t('cancelled'));
            onClose();
          },
        })
      }
    />
  );
}
