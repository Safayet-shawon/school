'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useFormat } from '@/i18n/use-format';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { toProblem } from '@/api/problem';
import { authService } from '@/api/services/auth';
import type { RecoveryTicket } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Field } from '@/design-system/components/field';
import { Input, PasswordInput } from '@/design-system/components/input';
import { useHydrated } from '@/design-system/lib/use-hydrated';
import { Alert } from '@/design-system/components/states';
import { Link } from '@/i18n/navigation';
import { recoverySchema, resetSchema } from './schemas';
import { useCredentials, useForgetOnLeave } from './use-credentials';

const emptyId = { institutionalId: '' };
const emptyReset = { code: '', newPassword: '' };

const DemoRecoveryHint =
  process.env.NEXT_PUBLIC_DEMO_TOOLS === 'true'
    ? dynamic(() => import('../demo-tools/demo-sign-in').then((module) => module.DemoRecoveryHint))
    : null;

type Step =
  | { name: 'identify' }
  | { name: 'reset'; ticket: RecoveryTicket; institutionalId: string }
  | { name: 'done' };

export function RecoveryFlow() {
  const [step, setStep] = useState<Step>({ name: 'identify' });
  if (step.name === 'identify') {
    return (
      <IdentifyStep
        onSent={(ticket, institutionalId) => setStep({ name: 'reset', ticket, institutionalId })}
      />
    );
  }
  if (step.name === 'reset') {
    return (
      <ResetStep
        ticket={step.ticket}
        institutionalId={step.institutionalId}
        onBack={() => setStep({ name: 'identify' })}
        onDone={() => setStep({ name: 'done' })}
      />
    );
  }
  return <DoneStep />;
}

/** Each step replaces the last, so focus moves to its heading to announce the change. */
function StepFrame({
  title,
  body,
  moveFocus = true,
  children,
}: {
  title: string;
  body: string;
  moveFocus?: boolean;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (moveFocus) heading.current?.focus();
  }, [moveFocus]);
  return (
    <div className="animate-page-in">
      <h1
        ref={heading}
        tabIndex={-1}
        className="text-title font-semibold tracking-[-0.015em] outline-none bn:tracking-normal"
      >
        {title}
      </h1>
      <p className="mt-1 text-ink-secondary">{body}</p>
      {children}
    </div>
  );
}

function BackToSignIn() {
  const t = useTranslations('Auth');
  return (
    <Button asChild variant="ghost">
      <Link href="/login">
        <ArrowLeft aria-hidden />
        {t('backToSignIn')}
      </Link>
    </Button>
  );
}

function IdentifyStep({
  onSent,
}: {
  onSent: (ticket: RecoveryTicket, institutionalId: string) => void;
}) {
  const t = useTranslations('Auth');
  const hydrated = useHydrated();
  const problems = useTranslations('Problems');
  const form = useForm({
    resolver: zodResolver(recoverySchema(t)),
    defaultValues: emptyId,
  });
  useForgetOnLeave(form, emptyId);
  const request = useCredentials(authService.requestRecovery, {
    onSuccess: (ticket) => onSent(ticket, form.getValues('institutionalId').trim()),
  });
  return (
    <StepFrame title={t('recoverTitle')} body={t('recoverBody')} moveFocus={false}>
      <form
        // Without scripts a form defaults to GET, which would put its fields in the address.
        method="post"
        noValidate
        className="mt-6 grid gap-5"
        onSubmit={form.handleSubmit((values) => request.submit(values))}
      >
        {request.error ? (
          <Alert live tone="danger" title={problems(toProblem(request.error).code)} />
        ) : null}
        <Field
          label={t('institutionalId')}
          hint={t('institutionalIdHint')}
          error={form.formState.errors.institutionalId?.message}
          required
        >
          <Input
            autoComplete="username"
            autoCapitalize="characters"
            spellCheck={false}
            {...form.register('institutionalId')}
          />
        </Field>
        <Button type="submit" size="lg" disabled={!hydrated} loading={request.isPending}>
          {t('sendCode')}
        </Button>
      </form>
      <div className="mt-3 flex justify-center">
        <BackToSignIn />
      </div>
    </StepFrame>
  );
}

interface ResetStepProps {
  ticket: RecoveryTicket;
  institutionalId: string;
  onBack: () => void;
  onDone: () => void;
}

function ResetStep({ ticket, institutionalId, onBack, onDone }: ResetStepProps) {
  const t = useTranslations('Auth');
  const hydrated = useHydrated();
  const problems = useTranslations('Problems');
  const format = useFormat();
  const form = useForm({
    resolver: zodResolver(resetSchema(t)),
    defaultValues: emptyReset,
  });
  useForgetOnLeave(form, emptyReset);
  const reset = useCredentials(authService.resetPassword, {
    onSuccess: onDone,
    onError: (error) => {
      if (toProblem(error).fields.code)
        form.setError('code', { message: t('codeWrong') }, { shouldFocus: true });
    },
  });
  const problem = reset.error ? toProblem(reset.error) : null;
  return (
    <StepFrame
      title={t('codeTitle')}
      body={t('codeBody', {
        id: institutionalId.toUpperCase(),
        minutes: format.number(ticket.expiresInMinutes),
      })}
    >
      <form
        // Without scripts a form defaults to GET, which would put its fields in the address.
        method="post"
        noValidate
        className="mt-6 grid gap-5"
        onSubmit={form.handleSubmit((values) =>
          reset.submit({ ...values, reference: ticket.reference }),
        )}
      >
        {problem && !problem.fields.code ? (
          <Alert live tone="danger" title={problems(problem.code)} />
        ) : null}
        {DemoRecoveryHint ? <DemoRecoveryHint /> : null}
        <Field label={t('code')} error={form.formState.errors.code?.message} required>
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            className="text-heading tracking-[0.3em] tabular-nums"
            {...form.register('code')}
          />
        </Field>
        <Field
          label={t('newPassword')}
          hint={t('newPasswordHint')}
          error={form.formState.errors.newPassword?.message}
          required
        >
          <PasswordInput
            autoComplete="new-password"
            showLabel={t('showPassword')}
            hideLabel={t('hidePassword')}
            {...form.register('newPassword')}
          />
        </Field>
        <Button type="submit" size="lg" disabled={!hydrated} loading={reset.isPending}>
          {t('changePassword')}
        </Button>
      </form>
      <div className="mt-3 flex justify-center">
        <Button variant="ghost" onClick={onBack}>
          {t('differentId')}
        </Button>
      </div>
    </StepFrame>
  );
}

function DoneStep() {
  const t = useTranslations('Auth');
  return (
    <div>
      <CircleCheck className="mb-4 size-12 animate-pop-in text-success" aria-hidden />
      <StepFrame title={t('changedTitle')} body={t('changedBody')}>
        <Button asChild size="lg" className="mt-6 w-full">
          <Link href="/login">{t('signInTitle')}</Link>
        </Button>
      </StepFrame>
    </div>
  );
}
