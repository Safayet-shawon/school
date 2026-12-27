'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react';
import { FormProvider, useForm, useFormState, type Path, type Resolver } from 'react-hook-form';
import { toProblem } from '@/api/problem';
import { publicAdmissionsService } from '@/api/services/admissions';
import type { PublicAdmission } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { ApplicationSent } from './application-sent';
import { draftFor, forgetDraft, rememberDraft } from './draft';
import {
  applySchema,
  formField,
  partsOf,
  stepOfField,
  steps,
  submissionOf,
  type ApplyValues,
  type Step,
} from './form-rules';
import { ChoiceStep } from './steps/choice-step';
import { DocumentsStep } from './steps/documents-step';
import { GuardiansStep } from './steps/guardians-step';
import { ReviewStep } from './steps/review-step';
import { StudentStep } from './steps/student-step';

/**
 * One question at a time, with the way back always open. The step stands in the
 * address, so the back button of the phone goes one step back and not away.
 */
export function ApplyForm({ admission }: { admission: PublicAdmission }) {
  const t = useTranslations('Apply');
  const localized = useLocalized();
  const params = useSearchParams();
  const client = useQueryClient();
  const [draft, setDraft] = useState(() => draftFor(admission.id));
  const [reached, setReached] = useState(draft.reached);
  const [checking, setChecking] = useState(false);
  const [moving, startMoving] = useTransition();
  const schema = useMemo(() => applySchema(admission), [admission]);
  const form = useForm<ApplyValues>({
    resolver: zodResolver(schema) as unknown as Resolver<ApplyValues>,
    defaultValues: draft.values,
  });
  const heading = useRef<HTMLHeadingElement>(null);

  const asked = params.get('step');
  const place = Math.min(asked ? Math.max(1, Number(asked) || 1) - 1 : draft.step, reached, 4);
  const step = steps[place]!;
  const shown = useRef(place);

  const open = (next: number) => window.history.pushState(null, '', addressOf(admission.id, next));
  // Every step has an address from the start, so "back" always finds the one before. On the
  // first page of a visit, Next takes over the history only after this effect. An address
  // written before that is unknown to it, and "back" would change the address but not the step.
  useEffect(() => {
    if (asked) return;
    const later = setTimeout(() =>
      window.history.replaceState(null, '', addressOf(admission.id, place)),
    );
    return () => clearTimeout(later);
  }, [admission.id, asked, place]);

  // Everything written so far goes along when the language changes.
  useEffect(() => rememberDraft({ step: place, reached }), [place, reached]);
  useEffect(
    () =>
      form.subscribe({
        formState: { values: true },
        callback: ({ values, name, type }) => {
          rememberDraft({ values });
          // A marked answer is checked again as soon as it changes, not at the next press.
          const changed = type === 'change' ? (name as Path<ApplyValues>) : undefined;
          if (changed && typeof form.getFieldState(changed).error?.type === 'string') {
            void form.trigger(changed);
          }
        },
      }),
    [form],
  );

  // The next step replaces this one, so the keyboard and the screen reader go with it.
  useEffect(() => {
    if (shown.current === place) return;
    shown.current = place;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [place]);

  const send = useMutation({
    mutationFn: (values: ApplyValues) =>
      publicAdmissionsService.apply(submissionOf(admission.id, draft.submissionKey, values)),
    onSuccess: () => forgetDraft(),
    onError: (error) => {
      const { fields } = toProblem(error);
      for (const [field, code] of Object.entries(fields)) {
        form.setError(formField(field) as Path<ApplyValues>, { type: 'server', message: code });
      }
      const named = Object.keys(fields).filter((field) => !/^(application|cycleId)$/.test(field));
      if (named.length > 0)
        open(Math.min(...named.map((field) => steps.indexOf(stepOfField(field)))));
      // The school has closed the admission since this page was opened. Other pages load it
      // again when they open. This one keeps the explanation and what the family wrote.
      if (fields.cycleId) {
        void client.invalidateQueries({ queryKey: ['public'], refetchType: 'none' });
      }
    },
  });

  if (send.isSuccess) {
    return (
      <ApplicationSent
        receipt={send.data}
        onAnother={() => {
          const fresh = draftFor(admission.id);
          form.reset(fresh.values);
          setDraft(fresh);
          setReached(0);
          send.reset();
          open(0);
        }}
      />
    );
  }

  const forward = async () => {
    setChecking(true);
    const parts = partsOf[step];
    const right = await form.trigger(parts, { shouldFocus: true });
    if (right && step === 'review') {
      send.mutate(form.getValues(), { onSettled: () => setChecking(false) });
      return;
    }
    setChecking(false);
    if (!right) return;
    // The next step takes a moment to open. The button stays busy until it has, so a second
    // press can neither skip a step nor send an application nobody has looked at.
    startMoving(() => {
      setReached(Math.max(reached, place + 1));
      open(place + 1);
    });
  };

  const { errors } = form.formState;
  const wrong = partsOf[step].reduce((sum, part) => sum + countErrors(errors[part]), 0);
  const problem = send.error ? toProblem(send.error) : null;

  return (
    <FormProvider {...form}>
      <LeaveWarning begun={reached > 0} />
      <form
        // Without scripts a form defaults to GET, which would put its answers in the address.
        method="post"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void forward();
        }}
      >
        <p className="text-label font-semibold text-ink-secondary">
          {t('applyTitle')}, {localized(admission.name)}
        </p>
        <Progress place={place} />
        <Text as="h1" variant="title" ref={heading} tabIndex={-1} className="mt-6 outline-none">
          {t(titles[step])}
        </Text>
        <p className="mt-1 max-w-[60ch] text-lead text-ink-secondary">{t(bodies[step])}</p>
        <div className="mt-5 grid gap-5">
          {problem ? <SendProblem code={problem.code} fields={problem.fields} /> : null}
          {wrong > 0 ? <Alert live tone="danger" title={t('fixFirst', { count: wrong })} /> : null}
          {step === 'choice' ? (
            <Sheet>
              <ChoiceStep admission={admission} />
            </Sheet>
          ) : null}
          {step === 'student' ? (
            <Sheet>
              <StudentStep admission={admission} />
            </Sheet>
          ) : null}
          {step === 'guardians' ? <GuardiansStep admission={admission} /> : null}
          {step === 'documents' ? <DocumentsStep admission={admission} /> : null}
          {step === 'review' ? <ReviewStep admission={admission} onChange={open} /> : null}
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          {place > 0 ? (
            <Button variant="secondary" size="lg" onClick={() => open(place - 1)}>
              {t('back')}
            </Button>
          ) : null}
          <Button
            type="submit"
            size="lg"
            className="sm:ml-auto sm:min-w-44"
            loading={send.isPending || checking || moving}
          >
            {t(step === 'review' ? 'send' : 'next')}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

/** Its own part of the page, so the first answer does not draw the whole form again. */
function LeaveWarning({ begun }: { begun: boolean }) {
  const { isDirty } = useFormState<ApplyValues>();
  const warn = isDirty || begun;
  useEffect(() => {
    if (!warn) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [warn]);
  return null;
}

function addressOf(cycleId: string, place: number) {
  const address = new URL(window.location.href);
  address.searchParams.set('for', cycleId);
  address.searchParams.set('step', String(place + 1));
  return address;
}

const titles = {
  choice: 'choiceTitle',
  student: 'studentTitle',
  guardians: 'guardiansTitle',
  documents: 'documentsTitle',
  review: 'reviewTitle',
} as const satisfies Record<Step, string>;
const bodies = {
  choice: 'choiceBody',
  student: 'studentBody',
  guardians: 'guardiansBody',
  documents: 'documentsBody',
  review: 'reviewBody',
} as const satisfies Record<Step, string>;

const Sheet = ({ children }: { children: ReactNode }) => (
  <Card className="grid gap-6 px-4 py-5 md:px-6 md:py-6">{children}</Card>
);

/** Counts messages, however deep they lie in lists and records. */
function countErrors(found: unknown): number {
  if (!found || typeof found !== 'object' || found instanceof Element) return 0;
  if ('message' in found && typeof found.message === 'string') return 1;
  return Object.entries(found).reduce(
    (sum, [key, value]) => (key === 'ref' ? sum : sum + countErrors(value)),
    0,
  );
}

function SendProblem({ code, fields }: { code: string; fields: Record<string, string> }) {
  const t = useTranslations('Apply');
  if (fields.application) {
    return (
      <Alert live tone="warning" title={t('sameTitle')}>
        {t('sameBody')}
      </Alert>
    );
  }
  if (fields.cycleId) {
    return (
      <Alert live tone="danger" title={t('nowClosedTitle')}>
        {t('nowClosedBody')}
      </Alert>
    );
  }
  // Marked answers are counted and shown beside their questions.
  if (code === 'validation_failed') return null;
  return (
    <Alert live tone="danger" title={t('failedTitle')}>
      {t('failedBody')}
    </Alert>
  );
}

function Progress({ place }: { place: number }) {
  const t = useTranslations('Apply');
  const format = useFormat();
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-label text-ink-secondary sm:hidden">
        {t('stepOf', { step: format.number(place + 1), total: format.number(steps.length) })}
      </p>
      <ol aria-label={t('steps')} className="grid grid-cols-5 gap-1.5">
        {steps.map((name, index) => (
          <li key={name} aria-current={index === place ? 'step' : undefined}>
            <span
              className={cn('block h-1.5 rounded-full', index <= place ? 'bg-primary' : 'bg-line')}
            />
            <span
              className={cn(
                'mt-1.5 block text-caption max-sm:sr-only',
                index === place ? 'font-semibold' : 'text-ink-muted',
              )}
            >
              {t(`step_${name}`)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
