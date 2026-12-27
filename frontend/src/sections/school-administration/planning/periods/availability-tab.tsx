'use client';

import { CalendarX2, DoorOpen, Plus, Trash2, UserRound, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { periodsService } from '@/api/services/planning';
import type { Availability, Weekday } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { useAvailability, useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import {
  RadioField,
  SelectField,
  TextAreaField,
  TimeField,
  TwoColumns,
} from '@/shared/forms/fields';
import { limits } from '@/shared/academic-planning/limits';
import { choice, optionalText, time } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { ReasonDialog } from '@/shared/records/reason-dialog';
import type { Lookup } from '@/shared/records/reference';
import { useWeekdays } from '@/shared/records/use-weekdays';
import { weekdaysFrom } from '@/shared/school-time';
import { QueryView } from '@/shared/shell/query-view';

const kinds = ['teacher', 'room', 'section'] as const;
const icons = { teacher: UserRound, room: DoorOpen, section: UsersRound } as const;
const lists = { teacher: 'teachers', room: 'rooms', section: 'sections' } as const;

const schema = z
  .object({
    kind: z.enum(kinds),
    recordId: choice(),
    weekday: choice(),
    startsAt: time(),
    endsAt: time(),
    strength: z.enum(['blocked', 'avoid']),
    reason: optionalText(limits.absence),
  })
  .check(
    z.refine((value) => !value.startsAt || !value.endsAt || value.endsAt > value.startsAt, {
      error: 'time_range',
      path: ['endsAt'],
    }),
  );
type Values = z.infer<typeof schema>;

/** Weekly times at which somebody or something is not there. One day off is not kept here. */
export function AvailabilityTab({ lookup }: { lookup: Lookup }) {
  const t = useTranslations('Planning.periods');
  const words = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const weekdays = useWeekdays();
  const refusal = useRefusal();
  const query = useAvailability();
  const [adding, setAdding] = useState({ key: 0, open: false });
  const [removing, setRemoving] = useState<Availability | null>(null);
  const add = useChange((values: Values) =>
    periodsService.addAvailability({ ...values, weekday: Number(values.weekday) as Weekday }),
  );
  const remove = useChange((id: string) => periodsService.removeAvailability(id));
  return (
    <Card aria-label={t('availability')}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 md:px-6">
        <p className="max-w-2xl text-label text-ink-secondary">{t('availabilityHint')}</p>
        <Button
          onClick={() => setAdding((now) => ({ key: now.key + 1, open: true }))}
          className="max-sm:w-full"
        >
          <Plus aria-hidden />
          {t('addTime')}
        </Button>
      </div>
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {(rows) =>
          rows.length === 0 ? (
            <StateMessage
              icon={CalendarX2}
              title={t('noAvailability')}
              description={t('noAvailabilityBody')}
            />
          ) : (
            <ul className="divide-y divide-line">
              {rows.map((row) => {
                const Icon = icons[row.kind];
                return (
                  <li key={row.id} className="flex items-start gap-3 px-4 py-3.5 md:px-6">
                    <Icon className="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                        {localized(row.name)}
                        <Badge tone={row.strength === 'blocked' ? 'danger' : 'warning'}>
                          {t(row.strength)}
                        </Badge>
                      </p>
                      <p className="text-label text-ink-secondary">
                        {weekdays[row.weekday]}, {dates.hours(row.startsAt, row.endsAt)}
                      </p>
                      {row.reason ? (
                        <p className="text-label text-ink-muted">{row.reason}</p>
                      ) : null}
                    </div>
                    <IconButton
                      label={t('removeTime', { name: localized(row.name) })}
                      onClick={() => setRemoving(row)}
                    >
                      <Trash2 aria-hidden />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryView>
      <FormDrawer<Values>
        key={adding.key}
        open={adding.open}
        onOpenChange={(open) => setAdding((now) => ({ ...now, open }))}
        title={t('addTime')}
        description={t('addTimeBody')}
        schema={schema}
        values={{
          kind: 'teacher',
          recordId: '',
          weekday: '',
          startsAt: '',
          endsAt: '',
          strength: 'blocked',
          reason: '',
        }}
        onSubmit={async (values) => {
          await add.mutateAsync(values);
          toast.success(t('timeAdded'));
        }}
      >
        <Fields lookup={lookup} />
      </FormDrawer>
      {removing ? (
        <ReasonDialog
          open
          onOpenChange={(open) => (open ? undefined : setRemoving(null))}
          title={t('removeTimeTitle', { name: localized(removing.name) })}
          description={t('removeTimeBody')}
          confirmLabel={words('remove')}
          tone="danger"
          reason="none"
          loading={remove.isPending}
          problem={refusal(remove.error)}
          onConfirm={() =>
            remove.mutate(removing.id, {
              onSuccess: () => {
                toast.success(t('timeRemoved'));
                setRemoving(null);
              },
            })
          }
        />
      ) : null}
    </Card>
  );
}

function Fields({ lookup }: { lookup: Lookup }) {
  const t = useTranslations('Planning.periods');
  const words = useTranslations('Admin.common');
  const weekdays = useWeekdays();
  const { weekend, weekStartsOn } = useWorkspace().institution;
  const { watch, setValue } = useFormContext<Values>();
  const kind = watch('kind');
  return (
    <>
      <RadioField
        name="kind"
        label={t('who')}
        required
        columns="sm:grid-cols-3"
        options={kinds.map((value) => ({ value, label: t(`who_${value}`) }))}
        onChoose={() => setValue('recordId', '')}
      />
      <SelectField
        name="recordId"
        label={t(`who_${kind}`)}
        required
        options={lookup.options(lists[kind])}
      />
      <SelectField
        name="weekday"
        label={t('weekday')}
        required
        options={weekdaysFrom(weekStartsOn)
          .filter((day) => !weekend.includes(day))
          .map((day) => ({ value: String(day), label: weekdays[day]! }))}
      />
      <TwoColumns>
        <TimeField name="startsAt" label={t('startsAt')} />
        <TimeField name="endsAt" label={t('endsAt')} />
      </TwoColumns>
      <RadioField
        name="strength"
        label={t('strength')}
        required
        options={[
          { value: 'blocked', label: t('blocked'), hint: t('blockedHint') },
          { value: 'avoid', label: t('avoid'), hint: t('avoidHint') },
        ]}
      />
      <TextAreaField
        name="reason"
        label={words('reason')}
        hint={t('reasonHint')}
        most={limits.absence}
      />
    </>
  );
}
