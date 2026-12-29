'use client';

import { Check, Fingerprint, FlaskConical, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { staffService as service } from '@/api/services/staff';
import type { StaffDeviceEvent, StaffDeviceEventInput, StaffDeviceEventPage } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { SelectField, TextField, TwoColumns } from '@/shared/forms/fields';
import { choice, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { EventBadge } from '@/shared/staff/badges';
import { PersonLine, StaffStep } from '@/shared/staff/parts';
import { useDeviceEvents, useEmployees } from '@/shared/staff/queries';
import { eventKeys, eventQueryOf } from '@/shared/staff/query';

const statuses = [
  'accepted',
  'duplicate',
  'conflicting',
  'unknown_employee',
  'unknown_device',
  'wrong_school',
  'invalid_time',
  'clock_difference',
  'dismissed',
] as const;

/** The inbox of the simulated devices. Every delivery stays in it, also those that do not count. */
export function EventsPage() {
  const t = useTranslations('Hr.events');
  const words = useTranslations('Hr.eventStatus');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const can = useCan();
  const list = useUrlList(eventKeys);
  const query = useDeviceEvents(eventQueryOf(list.query));
  const [form, setForm] = useState({ round: 0, open: false });
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          can('staff_attendance.manage') ? (
            <Button
              size="lg"
              className="max-sm:w-full"
              disabled={!query.data}
              onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}
            >
              <FlaskConical aria-hidden />
              {t('simulate')}
            </Button>
          ) : null
        }
      />
      <div
        role="note"
        className="mb-4 flex items-start gap-3 rounded-control border border-dashed border-warning bg-warning-soft px-4 py-3"
      >
        <FlaskConical className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
        <div>
          <p className="font-semibold">{t('demoTitle')}</p>
          <p className="text-label text-ink-secondary">{t('demoBody')}</p>
        </div>
      </div>
      <Card>
        <ListToolbar
          search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
          filters={[
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: statuses.map((value) => ({ value, label: words(value) })),
            },
            { key: 'date', label: t('received'), kind: 'day' },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={Fingerprint}
                title={t('none')}
              />
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {data.items.map((event) => (
                    <EventItem key={event.id} event={event} />
                  ))}
                </ul>
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
      {form.round > 0 && query.data ? (
        <SimulateForm
          key={form.round}
          inbox={query.data}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
        />
      ) : null}
    </>
  );
}

function EventItem({ event }: { event: StaffDeviceEvent }) {
  const t = useTranslations('Hr.events');
  const why = useTranslations('Hr.eventWhy');
  const localized = useLocalized();
  const moment = useMoment();
  // A device can write anything. What is no time at all is shown as it came.
  const at = Number.isNaN(Date.parse(event.at)) ? event.at : moment(event.at);
  const step = (decision: 'accepted' | 'dismissed') => ({
    about: event.eventId,
    reason: 'required' as const,
    facts: [event.id, event.version, decision],
    send: (note: string, submissionKey: string) =>
      service.decideEvent(event.id, { version: event.version, submissionKey, decision, note }),
  });
  return (
    <li className="grid gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="min-w-0">
        {event.employee ? (
          <PersonLine person={event.employee} />
        ) : (
          <p className="font-semibold wrap-anywhere">
            {t('unknownRef', { ref: event.employeeRef })}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <EventBadge status={event.status} />
          {event.outOfOrder ? <Badge tone="info">{t('outOfOrder')}</Badge> : null}
        </div>
      </div>
      <div className="min-w-0">
        <p className="font-semibold wrap-anywhere">
          {t(event.direction ?? 'noDirection')} · {at}
        </p>
        <p className="text-label text-ink-secondary">
          {why(event.status, { minutes: Math.abs(event.differenceMinutes ?? 0) })}
        </p>
        <dl className="mt-2 grid gap-x-6 gap-y-1 text-label sm:grid-cols-2">
          {(
            [
              ['eventId', event.eventId],
              ['device', event.device ? localized(event.device) : event.deviceId],
              ['school', event.schoolRef],
              ['received', moment(event.receivedAt)],
            ] as const
          ).map(([key, value]) => (
            <div key={key} className="flex flex-wrap gap-x-1.5">
              <dt className="text-ink-secondary">{t(key)}:</dt>
              <dd className="min-w-0 wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
        {event.decidedBy && event.decidedAt ? (
          <p className="mt-2 text-label wrap-anywhere text-ink-secondary">
            {t('decidedBy', { name: localized(event.decidedBy), when: moment(event.decidedAt) })} ·{' '}
            {event.decisionNote}
          </p>
        ) : null}
        {event.may.decide ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <StaffStep
              {...step('accepted')}
              label={t('accept')}
              icon={<Check aria-hidden />}
              title={t('acceptTitle')}
              description={t('acceptBody', { at })}
              done={t('accepted')}
            />
            <StaffStep
              {...step('dismissed')}
              label={t('dismiss')}
              icon={<X aria-hidden />}
              variant="secondary"
              tone="danger"
              title={t('dismissTitle')}
              description={t('dismissBody')}
              done={t('dismissed')}
            />
          </div>
        ) : null}
      </div>
    </li>
  );
}

const scenarios = [
  'normal',
  'duplicate',
  'unknown_employee',
  'unknown_device',
  'out_of_order',
  'clock',
  'invalid',
] as const;
type Scenario = (typeof scenarios)[number];

interface Values extends Omit<StaffDeviceEventInput, 'direction'> {
  scenario: Scenario;
  direction: 'in' | 'out' | null;
}
const short = () => text(60);
const schema = z.object({
  scenario: z.enum(scenarios),
  eventId: short(),
  schoolRef: short(),
  deviceId: short(),
  employeeRef: choice(),
  at: short(),
  sentAt: short(),
  direction: z.nullable(z.enum(['in', 'out'])),
});

/** "2026-11-17T10:42:00+06:00" some minutes later, still written in school time. */
function later(moment: string, minutes: number) {
  const zone = moment.slice(19);
  const local = new Date(`${moment.slice(0, 19)}Z`);
  return new Date(local.getTime() + minutes * 60_000).toISOString().slice(0, 19) + zone;
}

/**
 * Hands one synthetic event to the inbox. Each example fills in the boxes the way a device would
 * send that case, and every box can be changed before it is sent.
 */
function SimulateForm({
  inbox,
  open,
  onOpenChange,
}: {
  inbox: StaffDeviceEventPage;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Hr.events');
  const words = useTranslations('Hr.eventStatus');
  const send = useChange(service.simulate);
  const [newId] = useState(() => `SIM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('simulate')}
      description={t('simulateBody')}
      schema={schema}
      submitLabel={t('send')}
      values={{
        scenario: 'normal',
        eventId: newId,
        schoolRef: inbox.schoolRef,
        deviceId: inbox.devices[0]?.id ?? '',
        employeeRef: '',
        at: inbox.now,
        sentAt: inbox.now,
        direction: 'in',
      }}
      onSubmit={({ scenario: _scenario, ...event }) =>
        send
          .mutateAsync(event)
          .then(({ status }) => toast.success(t('received_as', { status: words(status) })))
      }
    >
      <SimulateFields inbox={inbox} newId={newId} />
    </FormDrawer>
  );
}

function SimulateFields({ inbox, newId }: { inbox: StaffDeviceEventPage; newId: string }) {
  const t = useTranslations('Hr.events');
  const localized = useLocalized();
  const { getValues, setValue } = useFormContext<Values>();
  const people = useEmployees({ page: 1, pageSize: 100 }).data?.items ?? [];
  const unknown = 'EMP-0000';
  const strange = 'DEV-UNKNOWN-01';
  const known = inbox.items.find(({ status }) => status === 'accepted');
  const fill = (scenario: Scenario) => {
    const { now, schoolRef, devices } = inbox;
    const chosen = getValues('employeeRef');
    const event: Omit<Values, 'scenario'> = {
      eventId: newId,
      schoolRef,
      deviceId: devices[0]?.id ?? '',
      employeeRef: chosen === unknown ? '' : chosen,
      at: now,
      sentAt: now,
      direction: 'in',
    };
    if (scenario === 'duplicate' && known) {
      const { eventId, deviceId, employeeRef, at, sentAt, direction } = known;
      Object.assign(event, { eventId, deviceId, employeeRef, at, sentAt, direction });
    }
    if (scenario === 'unknown_employee') event.employeeRef = unknown;
    if (scenario === 'unknown_device') event.deviceId = strange;
    // Kept by a device without a connection and sent an hour later. Its own clock is right.
    if (scenario === 'out_of_order') event.at = later(now, -60);
    if (scenario === 'clock')
      Object.assign(event, { at: later(now, -35), sentAt: later(now, -35) });
    if (scenario === 'invalid') event.at = '2026-13-45T99:99';
    for (const [key, value] of Object.entries(event)) {
      setValue(key as keyof typeof event, value, { shouldDirty: true });
    }
  };
  return (
    <>
      <SelectField
        name="scenario"
        label={t('example')}
        required
        options={scenarios
          .filter((value) => value !== 'duplicate' || known)
          .map((value) => ({ value, label: t(`example_${value}`) }))}
        onChoose={(value) => fill(value as Scenario)}
      />
      <SelectField
        name="employeeRef"
        label={t('employeeRef')}
        required
        options={[
          ...people.map((row) => ({
            value: row.employeeId,
            label: `${localized(row.name)}, ${row.employeeId}`,
          })),
          { value: unknown, label: t('unknownRef', { ref: unknown }) },
        ]}
      />
      <TwoColumns>
        <SelectField
          name="direction"
          label={t('direction')}
          noneLabel={t('noDirection')}
          options={(['in', 'out'] as const).map((value) => ({ value, label: t(value) }))}
        />
        <SelectField
          name="deviceId"
          label={t('device')}
          required
          options={[
            ...inbox.devices.map(({ id, name }) => ({ value: id, label: localized(name) })),
            { value: strange, label: t('unknownDevice') },
          ]}
        />
        <TextField name="at" label={t('at')} hint={t('atHint')} required />
        <TextField name="sentAt" label={t('sentAt')} hint={t('sentAtHint')} required />
        <TextField name="eventId" label={t('eventId')} hint={t('eventIdHint')} required />
        <TextField name="schoolRef" label={t('school')} required />
      </TwoColumns>
    </>
  );
}
