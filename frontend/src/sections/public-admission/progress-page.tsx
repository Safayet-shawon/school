'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Check, SearchX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem } from '@/api/problem';
import { publicAdmissionsService } from '@/api/services/admissions';
import type {
  ApplicationLookup,
  ApplicationProgress,
  ApplicationStatus,
  DocumentKind,
} from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert, StateMessage } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { latinDigits } from '@/shared/digits';
import { DateField, TextAreaField, TextField } from '@/shared/forms/fields';
import { day, optionalText, text } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { uploadOf } from '@/shared/student-records/document-file';
import { DemoFilesNotice, DocumentPicker } from '@/shared/student-records/document-picker';
import { useRecordWords } from '@/shared/student-records/use-record-words';

const lookupSchema = z.object({
  reference: z.string().check(
    z.trim(),
    z.minLength(1, { error: 'required', abort: true }),
    z.refine(
      (value) =>
        /^(APP)?[A-Z0-9]{8}$/.test(
          latinDigits(value)
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, ''),
        ),
      'reference',
    ),
  ),
  dateOfBirth: day(),
});

/**
 * Two things only the family has: the reference and the birthday. Both travel in
 * the body of the request and stay in the memory of this page.
 */
export function ProgressPage() {
  const t = useTranslations('Apply');
  const records = useTranslations('Records');
  const [found, setFound] = useState<{
    lookup: ApplicationLookup;
    progress: ApplicationProgress;
  }>();
  const form = useForm<ApplicationLookup>({
    resolver: zodResolver(lookupSchema),
    defaultValues: { reference: '', dateOfBirth: '' },
  });
  const look = useMutation({
    mutationFn: publicAdmissionsService.progress,
    onSuccess: (progress, lookup) => setFound({ lookup, progress }),
  });
  const problem = look.error ? toProblem(look.error) : null;

  if (found) {
    return (
      <Progress
        lookup={found.lookup}
        progress={found.progress}
        onAnswered={(progress) => setFound({ ...found, progress })}
        onLeave={() => {
          form.reset();
          look.reset();
          setFound(undefined);
        }}
      />
    );
  }
  return (
    <div className="mx-auto max-w-md">
      <Text as="h1" variant="title">
        {t('progressTitle')}
      </Text>
      <p className="mt-1 text-lead text-ink-secondary">{t('progressBody')}</p>
      <FormProvider {...form}>
        <form
          // Without scripts a form defaults to GET, which would put both in the address.
          method="post"
          noValidate
          className="mt-6 grid gap-5"
          onSubmit={form.handleSubmit((values) => look.mutate(values))}
        >
          {problem?.code === 'not_found' ? (
            <Card>
              <StateMessage
                role="alert"
                icon={SearchX}
                title={t('notFoundTitle')}
                description={t('notFoundBody')}
                className="py-6"
              />
            </Card>
          ) : problem ? (
            <ConnectionProblem />
          ) : null}
          <TextField
            name="reference"
            label={records('reference')}
            hint={t('referenceHint')}
            autoCapitalize="characters"
            spellCheck={false}
            required
          />
          <DateField name="dateOfBirth" label={records('dateOfBirth')} />
          <Button type="submit" size="lg" loading={look.isPending}>
            {t('show')}
          </Button>
        </form>
      </FormProvider>
    </div>
  );
}

function ConnectionProblem() {
  const states = useTranslations('States');
  const problems = useTranslations('Problems');
  return (
    <Alert live tone="danger" title={states('errorTitle')}>
      {problems('network_error')}
    </Alert>
  );
}

const stages = ['sent', 'review', 'decision', 'enrollment'] as const;
/** The stage an application stands at. The ones before it are done. */
const stageOf: Record<ApplicationStatus, number> = {
  submitted: 1,
  under_review: 1,
  needs_information: 1,
  assessment_pending: 1,
  waitlisted: 2,
  rejected: 3,
  accepted: 3,
  enrolled: 4,
};

function Progress({
  lookup,
  progress,
  onAnswered,
  onLeave,
}: {
  lookup: ApplicationLookup;
  progress: ApplicationProgress;
  onAnswered: (progress: ApplicationProgress) => void;
  onLeave: () => void;
}) {
  const t = useTranslations('Apply');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const heading = useRef<HTMLHeadingElement>(null);
  const { status, request } = progress;
  // A refusal ends the way before the enrollment.
  const shown = status === 'rejected' ? stages.slice(0, 3) : stages;
  const at = stageOf[status];
  useEffect(() => heading.current?.focus({ preventScroll: true }), [status]);
  return (
    <>
      <p className="text-label font-semibold text-ink-secondary">
        {progress.reference}, {localized(progress.class.name)}, {localized(progress.year.name)}
      </p>
      <Text as="h1" variant="title" ref={heading} tabIndex={-1} className="mt-1 outline-none">
        {t(`is_${status}`)}
      </Text>
      <p className="mt-1 max-w-[60ch] text-lead text-ink-secondary">{t(`isBody_${status}`)}</p>
      {progress.assessmentOn ? (
        <p className="mt-4 text-heading font-semibold">{dates.date(progress.assessmentOn)}</p>
      ) : null}

      <Card className="mt-6 px-4 py-5 md:px-6">
        <ol aria-label={t('stages')} className="grid sm:auto-cols-fr sm:grid-flow-col">
          {shown.map((stage, index) => (
            <li
              key={stage}
              aria-current={index === at ? 'step' : undefined}
              className="relative flex gap-3 pb-5 last:pb-0 sm:flex-col sm:gap-2 sm:pb-0"
            >
              {index < shown.length - 1 ? (
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-8 bottom-1 left-[0.8125rem] w-0.5 sm:top-[0.8125rem] sm:right-2 sm:bottom-auto sm:left-9 sm:h-0.5 sm:w-auto',
                    index < at ? 'bg-primary' : 'bg-line',
                  )}
                />
              ) : null}
              <span
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full border text-label font-semibold',
                  index < at && 'border-primary bg-primary text-white',
                  index === at && 'border-primary bg-primary-soft text-primary',
                  index > at && 'border-line-strong text-ink-muted',
                )}
              >
                {index < at ? <Check className="size-4" aria-hidden /> : format.number(index + 1)}
              </span>
              <span
                className={cn(
                  'pt-0.5 sm:pt-0',
                  index === at ? 'font-semibold' : index > at && 'text-ink-muted',
                )}
              >
                {t(`stage_${stage}`)}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-5 border-t border-line pt-3 text-label text-ink-secondary">
          {t('sentAndChanged', {
            sent: format.dateTime(new Date(progress.submittedAt), 'date'),
            changed: format.dateTime(new Date(progress.updatedAt), 'date'),
          })}
        </p>
      </Card>

      {status === 'needs_information' && request ? (
        <Answer lookup={lookup} request={request} onAnswered={onAnswered} />
      ) : null}
      <Button variant="ghost" size="lg" className="mt-6 -ml-5" onClick={onLeave}>
        {t('other')}
      </Button>
    </>
  );
}

function Answer({
  lookup,
  request,
  onAnswered,
}: {
  lookup: ApplicationLookup;
  request: NonNullable<ApplicationProgress['request']>;
  onAnswered: (progress: ApplicationProgress) => void;
}) {
  const t = useTranslations('Apply');
  const records = useTranslations('Records');
  const words = useRecordWords();
  const needsNote = request.documents.length === 0;
  const [files, setFiles] = useState<Partial<Record<DocumentKind, File>>>({});
  const [missing, setMissing] = useState<Record<string, string>>({});
  const form = useForm({
    resolver: zodResolver(z.object({ note: needsNote ? text(500) : optionalText(500) })),
    defaultValues: { note: '' },
  });
  const send = useMutation({
    mutationFn: publicAdmissionsService.answer,
    onSuccess: onAnswered,
    onError: (error) =>
      setMissing(
        Object.fromEntries(
          Object.entries(toProblem(error).fields).map(([field, code]) => [
            field.replace('documents.', ''),
            code,
          ]),
        ),
      ),
  });
  const submit = form.handleSubmit(({ note }) => {
    const left = request.documents.filter((kind) => !files[kind]);
    setMissing(Object.fromEntries(left.map((kind) => [kind, 'document_missing'])));
    if (left.length > 0) return;
    send.mutate({
      ...lookup,
      note,
      documents: request.documents.map((kind) => uploadOf(kind, files[kind]!)),
    });
  });
  return (
    <FormProvider {...form}>
      <form method="post" noValidate className="mt-5 grid gap-5" onSubmit={submit}>
        <Card className="px-4 py-5 md:px-6">
          <h2 className="text-heading font-semibold">{t('fromSchool')}</h2>
          <p className="mt-1 text-lead whitespace-pre-line">{request.message}</p>
        </Card>
        {request.documents.length > 0 ? (
          <>
            <DemoFilesNotice />
            <Card
              aria-label={records('documents')}
              className="divide-y divide-line px-4 py-1 md:px-6"
            >
              {request.documents.map((kind) => (
                <DocumentPicker
                  key={kind}
                  name={words.document(kind)}
                  required
                  file={files[kind]}
                  error={missing[kind]}
                  onChange={(file) => {
                    setFiles((current) => ({ ...current, [kind]: file }));
                    setMissing({});
                  }}
                />
              ))}
            </Card>
          </>
        ) : null}
        <TextAreaField name="note" label={t('answer')} required={needsNote} />
        {send.error && Object.keys(missing).length === 0 ? <ConnectionProblem /> : null}
        <Button type="submit" size="lg" className="sm:justify-self-start" loading={send.isPending}>
          {t('sendAnswer')}
        </Button>
      </form>
    </FormProvider>
  );
}
