'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MailOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FormProvider, useForm, type Resolver } from 'react-hook-form';
import * as z from 'zod/mini';
import { guardianMessagesService } from '@/api/services/discipline';
import type { ChildDiscipline } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useQueryKeys } from '@/platform/workspace-context';
import { limits } from '@/shared/academic-planning/limits';
import { MeetingBadge } from '@/shared/discipline/marks';
import { TextAreaField } from '@/shared/forms/fields';
import { optionalText, text } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';

/** What the school wrote about each child, and the one or two answers it hopes for. */
export function MessagesPage() {
  const t = useTranslations('Discipline.guardian');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.own.messages,
    queryFn: ({ signal }) => guardianMessagesService.list(signal),
  });
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView
        query={query}
        loading={
          <Card className="max-w-3xl">
            <SkeletonRows rows={3} label={common('loading')} />
          </Card>
        }
      >
        {(children) =>
          children.every((item) => item.contacts.length + item.meetings.length === 0) ? (
            <Card className="max-w-3xl">
              <StateMessage icon={MailOpen} title={t('empty')} description={t('emptyBody')} />
            </Card>
          ) : (
            <div className="grid max-w-3xl grid-cols-1 gap-4">
              {children.map((item) => (
                <Card key={item.child.id} aria-labelledby={`child-${item.child.id}`}>
                  <CardHeader
                    title={localized(item.child.name)}
                    titleId={`child-${item.child.id}`}
                  />
                  {item.contacts.length + item.meetings.length === 0 ? (
                    <p className="border-t border-line px-4 py-4 text-ink-secondary md:px-6">
                      {t('nothingForChild')}
                    </p>
                  ) : (
                    <ul className="divide-y divide-line border-t border-line">
                      {item.meetings.map((meeting) => (
                        <Meeting key={meeting.id} meeting={meeting} />
                      ))}
                      {item.contacts.map((contact) => (
                        <Contact key={contact.id} contact={contact} />
                      ))}
                    </ul>
                  )}
                </Card>
              ))}
            </div>
          )
        }
      </QueryView>
    </>
  );
}

/** Sends one answer, then reads the messages and the bell again. */
function useAnswer<Value>(send: (value: Value) => Promise<unknown>) {
  const t = useTranslations('Discipline.guardian');
  const client = useQueryClient();
  const keys = useQueryKeys();
  return useMutation({
    mutationFn: send,
    onSuccess: () => toast.success(t('sent')),
    // Also after a refusal: the link or the meeting may have changed in the meantime.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.own.messages });
      void client.invalidateQueries({ queryKey: keys.notifications });
    },
  });
}

const row = 'grid gap-2 px-4 py-4 md:px-6';

function Contact({ contact }: { contact: ChildDiscipline['contacts'][number] }) {
  const t = useTranslations('Discipline');
  const dates = useDates();
  const moment = useMoment();
  const answer = useAnswer((note: string) =>
    guardianMessagesService.acknowledge(contact.id, { note }),
  );
  return (
    <li className={row}>
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{t(`contact.${contact.kind}`)}</span>
        {contact.acknowledgedAt ? (
          <Badge tone="success">{t('guardian.read')}</Badge>
        ) : (
          <Badge tone="info">{t('guardian.new')}</Badge>
        )}
      </p>
      <p className="break-words whitespace-pre-line">{contact.message}</p>
      <p className="text-label text-ink-secondary">
        {moment(contact.sentAt)}
        {contact.acknowledgedAt ? null : (
          <> · {t('guardian.answerBy', { date: dates.date(contact.answerBy) })}</>
        )}
      </p>
      {contact.acknowledgedAt ? null : (
        <Reply
          label={t('guardian.reply')}
          submit={t('guardian.acknowledge')}
          pending={answer.isPending}
          error={answer.error}
          onSend={(note) => answer.mutate(note)}
        />
      )}
    </li>
  );
}

function Meeting({ meeting }: { meeting: ChildDiscipline['meetings'][number] }) {
  const t = useTranslations('Discipline');
  const dates = useDates();
  const refusal = useRefusal();
  const [other, setOther] = useState(false);
  const answer = useAnswer((body: { answer: 'confirmed' | 'other_time'; note: string }) =>
    guardianMessagesService.answer(meeting.id, { version: meeting.version, ...body }),
  );
  return (
    <li className={row}>
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{t('meeting')}</span>
        <MeetingBadge status={meeting.status} />
      </p>
      <p className="break-words">{meeting.purpose}</p>
      <p className="font-semibold">
        {meeting.date && meeting.startsAt && meeting.endsAt
          ? `${dates.date(meeting.date)}, ${dates.hours(meeting.startsAt, meeting.endsAt)}, ${meeting.place}`
          : t('guardian.noTime')}
      </p>
      {meeting.outcome ? (
        <p className="text-label">
          <span className="font-semibold">{t('meetingOutcome')}: </span>
          {meeting.outcome}
        </p>
      ) : null}
      {meeting.followUp ? (
        <p className="text-label">
          <span className="font-semibold">{t('followUp')}: </span>
          {meeting.followUp}
        </p>
      ) : null}
      {meeting.mayAnswer ? (
        other ? (
          <Reply
            label={t('guardian.whichTime')}
            submit={t('guardian.askOther')}
            required
            pending={answer.isPending}
            error={answer.error}
            onSend={(note) =>
              answer.mutate({ answer: 'other_time', note }, { onSuccess: () => setOther(false) })
            }
            onCancel={() => setOther(false)}
          />
        ) : (
          <>
            {answer.error ? <Alert live tone="danger" title={refusal(answer.error)} /> : null}
            <div className="flex flex-wrap gap-2">
              <Button
                loading={answer.isPending}
                className="max-sm:w-full"
                onClick={() => answer.mutate({ answer: 'confirmed', note: '' })}
              >
                {t('guardian.confirm')}
              </Button>
              <Button variant="secondary" className="max-sm:w-full" onClick={() => setOther(true)}>
                {t('guardian.otherTime')}
              </Button>
            </div>
          </>
        )
      ) : null}
    </li>
  );
}

function Reply({
  label,
  submit,
  required,
  pending,
  error,
  onSend,
  onCancel,
}: {
  label: string;
  submit: string;
  required?: boolean;
  pending: boolean;
  error: unknown;
  onSend: (note: string) => void;
  onCancel?: () => void;
}) {
  const common = useTranslations('Common');
  const refusal = useRefusal();
  const form = useForm<{ note: string }>({
    resolver: zodResolver(
      z.object({ note: required ? text(limits.reason) : optionalText(limits.reason) }),
    ) as unknown as Resolver<{ note: string }>,
    defaultValues: { note: '' },
  });
  return (
    <FormProvider {...form}>
      <form
        noValidate
        className="grid gap-3"
        onSubmit={form.handleSubmit(({ note }) => onSend(note))}
      >
        {error ? <Alert live tone="danger" title={refusal(error)} /> : null}
        <TextAreaField name="note" label={label} required={required} most={limits.reason} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={pending} className="max-sm:w-full">
            {submit}
          </Button>
          {onCancel ? (
            <Button type="button" variant="secondary" className="max-sm:w-full" onClick={onCancel}>
              {common('cancel')}
            </Button>
          ) : null}
        </div>
      </form>
    </FormProvider>
  );
}
