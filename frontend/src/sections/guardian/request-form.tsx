'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { FormProvider, useForm, useWatch, type Path, type Resolver } from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem } from '@/api/problem';
import { guardianRequestsService } from '@/api/services/portal';
import type { GuardianRequestInput, OwnRecord } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRouter } from '@/i18n/navigation';
import { limits } from '@/shared/academic-planning/limits';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { DateField, RadioField, SelectField, TextAreaField } from '@/shared/forms/fields';
import { choice, maybe, text } from '@/shared/forms/schemas';
import { BackLink, CardSkeleton, Quiet, WithDay } from '@/shared/portal/parts';
import { useChildren } from '@/shared/portal/queries';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { useRequestChange } from './queries';

const topics = [
  'studies',
  'attendance',
  'behaviour',
  'wellbeing',
  'safety',
  'facilities',
  'other',
] as const satisfies readonly GuardianRequestInput['topic'][];
const times = ['morning', 'midday', 'afternoon'] as const;

interface Values {
  studentId: string;
  kind: GuardianRequestInput['kind'];
  topic: GuardianRequestInput['topic'] | '';
  message: string;
  preferredOn: string;
  preferredTime: GuardianRequestInput['preferredTime'];
}

const schemaFrom = (today: string) =>
  z.object({
    studentId: choice(),
    kind: choice(),
    topic: choice(),
    message: text(limits.request),
    preferredOn: z.string().check(z.refine((value) => value === '' || value >= today, 'past')),
    preferredTime: maybe(),
  });

/** One short form for both: whom it is about, what it is about, and a few words. */
export function NewRequestPage({ chosen }: { chosen: string | null }) {
  const own = useTranslations('Own');
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.requests');
  const children = useChildren();
  return (
    <>
      <BackLink href="/guardian/requests">{shell('nav_own_requests')}</BackLink>
      <PageHeader title={t('new')} description={t('newAbout')} />
      <WithDay>
        {({ date }) => (
          <QueryView query={children} loading={<CardSkeleton />}>
            {(rows) =>
              rows.length === 0 ? (
                <Card className="max-w-2xl">
                  <Quiet>{own('noChildrenBody')}</Quiet>
                </Card>
              ) : (
                <Form childRows={rows} chosen={chosen} today={date} />
              )
            }
          </QueryView>
        )}
      </WithDay>
    </>
  );
}

function Form({
  childRows,
  chosen,
  today,
}: {
  childRows: readonly OwnRecord[];
  chosen: string | null;
  today: string;
}) {
  const t = useTranslations('Portal.requests');
  const localized = useLocalized();
  const router = useRouter();
  const refusal = useRefusal('Portal.errors');
  const keyFor = useSubmissionKey();
  const send = useRequestChange(
    ({ studentId, body }: { studentId: string; body: GuardianRequestInput }) =>
      guardianRequestsService.send(studentId, body),
  );
  const first =
    childRows.find(({ id }) => id === chosen) ??
    (childRows.length === 1 ? childRows[0] : undefined);
  const form = useForm<Values>({
    resolver: zodResolver(schemaFrom(today)) as unknown as Resolver<Values>,
    defaultValues: {
      studentId: first?.id ?? '',
      kind: 'appointment',
      topic: '',
      message: '',
      preferredOn: '',
      preferredTime: null,
    },
  });
  const kind = useWatch({ control: form.control, name: 'kind' });
  const submit = form.handleSubmit(async ({ studentId, topic, ...values }) => {
    const appointment = values.kind === 'appointment';
    const content = {
      kind: values.kind,
      topic: topic as GuardianRequestInput['topic'],
      message: values.message,
      preferredOn: appointment ? values.preferredOn || null : null,
      preferredTime: appointment ? values.preferredTime : null,
    };
    try {
      // Pressing twice, or again after a lost connection, sends the same key and counts once.
      const submissionKey = keyFor([studentId, content]);
      await send.mutateAsync({ studentId, body: { ...content, submissionKey } });
      toast.success(t('sent'));
      router.push('/guardian/requests');
    } catch (error) {
      for (const [field, code] of Object.entries(toProblem(error).fields)) {
        if (field in values || field === 'topic') {
          form.setError(field as Path<Values>, { type: 'server', message: code });
        }
      }
    }
  });
  return (
    <Card className="max-w-2xl px-4 py-5 md:px-6">
      <FormProvider {...form}>
        <form noValidate onSubmit={submit} className="grid gap-6">
          {send.error ? <Alert live tone="danger" title={refusal(send.error)} /> : null}
          {childRows.length > 1 ? (
            <RadioField
              required
              name="studentId"
              label={t('whichChild')}
              columns="sm:grid-cols-2"
              options={childRows.map(({ id, name }) => ({ value: id, label: localized(name) }))}
            />
          ) : null}
          <RadioField
            required
            name="kind"
            label={t('what')}
            columns="sm:grid-cols-2"
            options={[
              { value: 'appointment', label: t('appointment'), hint: t('appointmentHint') },
              { value: 'complaint', label: t('complaint'), hint: t('complaintHint') },
            ]}
          />
          <SelectField
            required
            name="topic"
            label={t('topic')}
            options={topics.map((value) => ({ value, label: t(`topic_${value}`) }))}
          />
          <TextAreaField
            required
            name="message"
            label={t('message')}
            hint={t('messageHint')}
            most={limits.request}
          />
          {kind === 'appointment' ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <DateField name="preferredOn" label={t('day')} min={today} />
              <SelectField
                name="preferredTime"
                label={t('time')}
                noneLabel={t('anyTime')}
                options={times.map((value) => ({ value, label: t(`time_${value}`) }))}
              />
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              size="lg"
              loading={form.formState.isSubmitting}
              className="max-sm:w-full"
            >
              {t('send')}
            </Button>
          </div>
          <p className="text-label text-ink-muted">{t('whoReads')}</p>
        </form>
      </FormProvider>
    </Card>
  );
}
