'use client';

import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MessageSquareText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { guardianRequestsService, type GuardianRequestQuery } from '@/api/services/portal';
import type { GuardianRequestAnswer, StaffGuardianRequest } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useQueryKeys } from '@/platform/workspace-context';
import { limits } from '@/shared/academic-planning/limits';
import { DateField, RadioField, TextAreaField, TextField, TimeField } from '@/shared/forms/fields';
import { choice, optionalText } from '@/shared/forms/schemas';
import { RequestBadge, RequestBody } from '@/shared/portal/request-parts';
import { FormDrawer } from '@/shared/records/form-drawer';
import { guardianRequestKeys } from '../kit/first-view';
import { ListPanel } from '../kit/list-panel';
import { PageHeader } from '../kit/page-header';
import { useUrlList } from '../kit/use-url-list';

type Answer = GuardianRequestAnswer['status'];
interface Values {
  status: Answer | '';
  note: string;
  date: string;
  startsAt: string;
  place: string;
}

/** What may follow each state. The API decides again when the answer arrives. */
const next: Partial<Record<StaffGuardianRequest['status'], readonly Answer[]>> = {
  submitted: ['in_progress', 'scheduled', 'closed', 'declined'],
  in_progress: ['scheduled', 'closed', 'declined'],
  scheduled: ['scheduled', 'closed'],
};
const needsNote: readonly string[] = ['closed', 'declined'];

type Facts = Omit<Values, 'status'> & { status: string };
const schema = z
  .object({
    status: choice(),
    note: optionalText(limits.reason),
    date: z.string(),
    startsAt: z.string(),
    place: optionalText(),
  })
  .check(
    z.refine((value) => !needsNote.includes(value.status) || value.note !== '', {
      error: 'required',
      path: ['note'],
    }),
    ...(['date', 'startsAt', 'place'] as const).map((field) =>
      z.refine<Facts>((value) => value.status !== 'scheduled' || value[field].trim() !== '', {
        error: 'required',
        path: [field],
      }),
    ),
  );

/** Appointments and complaints from guardians, with the answer the guardian reads. */
export function GuardianRequestsPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Portal.requests');
  const words = useTranslations('Admin.common');
  const keys = useQueryKeys();
  const list = useUrlList(guardianRequestKeys);
  const request = list.query as unknown as GuardianRequestQuery;
  const query = useQuery({
    queryKey: keys.admin.guardianRequests(request),
    queryFn: ({ signal }) => guardianRequestsService.list(request, signal),
    placeholderData: keepPreviousData,
  });
  const [open, setOpen] = useState<StaffGuardianRequest | null>(null);
  return (
    <>
      <Link
        href="/admin/guardians"
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {nav('nav_guardian_links')}
      </Link>
      <PageHeader title={t('officeTitle')} description={t('officeAbout')} />
      <ListPanel
        title={t('officeTitle')}
        icon={MessageSquareText}
        empty={t('officeNone')}
        emptyBody={t('officeNoneBody')}
        list={list}
        query={query}
        filters={[
          {
            key: 'kind',
            label: t('kind'),
            all: t('allKinds'),
            options: (['appointment', 'complaint'] as const).map((value) => ({
              value,
              label: t(value),
            })),
          },
          {
            key: 'status',
            label: words('status'),
            all: t('allStates'),
            options: (
              ['submitted', 'in_progress', 'scheduled', 'closed', 'declined', 'withdrawn'] as const
            ).map((value) => ({ value, label: t(`status_${value}`) })),
          },
        ]}
        after={open ? <AnswerForm key={open.id} row={open} onClose={() => setOpen(null)} /> : null}
      >
        {(rows) => (
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <Row key={row.id} row={row} onAnswer={() => setOpen(row)} />
            ))}
          </ul>
        )}
      </ListPanel>
    </>
  );
}

function Row({ row, onAnswer }: { row: StaffGuardianRequest; onAnswer: () => void }) {
  const t = useTranslations('Portal.requests');
  const localized = useLocalized();
  return (
    <li className="grid gap-3 px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <div>
          <h2 className="font-semibold">
            {t(row.kind)}: {t(`topic_${row.topic}`)}
          </h2>
          <p className="text-label text-ink-secondary">
            {t('from', {
              guardian: localized(row.guardian.name),
              child: localized(row.child.name),
            })}
            {row.section ? ` · ${localized(row.section)}` : ''}
          </p>
        </div>
        <RequestBadge status={row.status} />
      </div>
      <RequestBody row={row} />
      {row.mayAnswer ? (
        <div>
          <Button variant="secondary" className="max-sm:w-full" onClick={onAnswer}>
            {t('answer')}
          </Button>
        </div>
      ) : null}
    </li>
  );
}

function AnswerForm({ row, onClose }: { row: StaffGuardianRequest; onClose: () => void }) {
  const t = useTranslations('Portal.requests');
  const localized = useLocalized();
  const client = useQueryClient();
  const keys = useQueryKeys();
  const send = async ({ status, note, date, startsAt, place }: Values) => {
    await guardianRequestsService.answer(row.id, {
      version: row.version,
      status: status as Answer,
      note,
      appointment: status === 'scheduled' ? { date, startsAt, place } : null,
    });
    toast.success(t('answered'));
    await client.invalidateQueries({ queryKey: keys.admin.all });
  };
  return (
    <FormDrawer<Values>
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('answer')}
      description={t('from', {
        guardian: localized(row.guardian.name),
        child: localized(row.child.name),
      })}
      schema={schema}
      values={{
        status: '',
        note: '',
        date: row.appointment?.date ?? row.preferredOn ?? '',
        startsAt: row.appointment?.startsAt ?? '',
        place: row.appointment?.place ?? '',
      }}
      submitLabel={t('sendAnswer')}
      onSubmit={send}
    >
      <AnswerFields row={row} />
    </FormDrawer>
  );
}

function AnswerFields({ row }: { row: StaffGuardianRequest }) {
  const t = useTranslations('Portal.requests');
  const status = useWatch<Values, 'status'>({ name: 'status' });
  const options = (next[row.status] ?? []).filter(
    (value) => value !== 'scheduled' || row.kind === 'appointment',
  );
  return (
    <>
      <RadioField
        required
        name="status"
        label={t('decision')}
        options={options.map((value) => ({ value, label: t(`answer_${value}`) }))}
      />
      {status === 'scheduled' ? (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <DateField required name="date" label={t('appointmentDay')} />
            <TimeField required name="startsAt" label={t('appointmentTime')} />
          </div>
          <TextField required name="place" label={t('place')} />
        </>
      ) : null}
      <TextAreaField
        name="note"
        required={needsNote.includes(status)}
        label={t('note')}
        hint={t('noteHint')}
        most={limits.reason}
      />
    </>
  );
}
