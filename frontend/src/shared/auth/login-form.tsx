'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useForm } from 'react-hook-form';
import { toProblem } from '@/api/problem';
import { authService } from '@/api/services/auth';
import type { Institution, LoginRequest } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Field } from '@/design-system/components/field';
import { Input, PasswordInput } from '@/design-system/components/input';
import { Alert } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { useHydrated } from '@/design-system/lib/use-hydrated';
import { Link, useRouter } from '@/i18n/navigation';
import { homePath, rememberSession } from '@/platform/session/client';
import { loginSchema } from './schemas';
import { useCredentials, useForgetOnLeave } from './use-credentials';

const empty: LoginRequest = { institutionalId: '', password: '' };

const DemoSignIn =
  process.env.NEXT_PUBLIC_DEMO_TOOLS === 'true'
    ? dynamic(() => import('../demo-tools/demo-sign-in').then((module) => module.DemoSignIn))
    : null;

export function LoginForm({ enabledWorkspaces }: Pick<Institution, 'enabledWorkspaces'>) {
  const t = useTranslations('Auth');
  const hydrated = useHydrated();
  const problems = useTranslations('Problems');
  const router = useRouter();
  const form = useForm<LoginRequest>({
    resolver: zodResolver(loginSchema(t)),
    defaultValues: empty,
  });
  useForgetOnLeave(form, empty);
  const login = useCredentials(authService.login, {
    onSuccess: (session) => {
      rememberSession(session);
      router.replace(homePath(session, { enabledWorkspaces }));
    },
    onError: (error) => {
      // A password the server refused is of no more use. After an outage it can be sent again.
      if (toProblem(error).code === 'invalid_credentials')
        form.resetField('password', { defaultValue: '' });
      form.setFocus('password', { shouldSelect: true });
    },
  });

  const problem = login.error ? toProblem(login.error) : null;
  const problemTitle =
    problem?.code === 'invalid_credentials'
      ? t('failedTitle')
      : problem?.code === 'account_locked'
        ? t('lockedTitle')
        : t('outageTitle');
  const busy = login.isPending || login.isSuccess;

  return (
    <div className="animate-page-in">
      <Text as="h1" variant="title">
        {t('signInTitle')}
      </Text>
      <Text tone="secondary" className="mt-1">
        {t('signInBody')}
      </Text>

      <form
        // Without scripts a form defaults to GET, which would put its fields in the address.
        method="post"
        noValidate
        className="mt-6 grid gap-5"
        onSubmit={form.handleSubmit((values) => login.submit(values))}
      >
        {problem ? (
          <Alert live tone="danger" title={problemTitle}>
            {problems(problem.code)}
          </Alert>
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
        <Field label={t('password')} error={form.formState.errors.password?.message} required>
          <PasswordInput
            autoComplete="current-password"
            showLabel={t('showPassword')}
            hideLabel={t('hidePassword')}
            {...form.register('password')}
          />
        </Field>
        <Button type="submit" size="lg" disabled={!hydrated} loading={busy}>
          {busy ? t('submitting') : t('submit')}
        </Button>
        <p role="status" className="sr-only">
          {login.isSuccess ? t('success') : ''}
        </p>
      </form>

      <div className="mt-3 flex justify-center">
        <Button asChild variant="ghost">
          <Link href="/forgot-password">{t('forgot')}</Link>
        </Button>
      </div>
      <Text variant="label" tone="muted" className="mt-3 text-center font-normal">
        {t('help')}
      </Text>
      <div className="mt-1 flex justify-center">
        <Button asChild variant="ghost">
          <Link href="/admission">{t('applyLink')}</Link>
        </Button>
      </div>

      {DemoSignIn ? (
        <DemoSignIn
          onPick={(values) => {
            login.reset();
            form.reset(values);
          }}
        />
      ) : null}
    </div>
  );
}
