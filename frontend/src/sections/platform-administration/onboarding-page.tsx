'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Check, Send } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import {
  FormProvider,
  useForm,
  useFormContext,
  useWatch,
  type Path,
  type Resolver,
} from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem } from '@/api/problem';
import { platformService } from '@/api/services/platform';
import type {
  Language,
  PlatformCurrency,
  PlatformInterval,
  PlatformOptions,
  PlatformPlan,
  PlatformTenantInput,
} from '@/api/types';
import { zerosoftBrand } from '@/config/zerosoft';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { priceIn, unitPrice } from '@/platform/saas/billing';
import { themeIssues } from '@/platform/tenancy/theme';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink } from '@/shared/finance/parts';
import { Facts } from '@/shared/forms/facts';
import {
  BothLanguages,
  ChecksField,
  RadioField,
  SelectField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { bothLanguages, choice, ids, text } from '@/shared/forms/schemas';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { BrandPreview, ThemeFields } from './brand-preview';
import { choicesOf, intervals, timeZones, useLanguageChoices } from './choices';
import { InventedNote, LoadingCard, useModuleNames, usePlatformMoney } from './parts';
import { usePlatformOptions } from './queries';
import { themeShape } from './schemas';

type Draft = Omit<PlatformTenantInput, 'submissionKey'>;

const schema = z.object({
  name: bothLanguages(),
  shortName: bothLanguages(),
  address: bothLanguages(),
  campus: bothLanguages(),
  slug: z.string().check(
    z.minLength(1, 'required'),
    z.refine((value) => value === '' || /^[a-z][a-z0-9-]{2,29}$/.test(value), 'malformed'),
  ),
  theme: themeShape(),
  defaultLanguage: choice(),
  timeZone: choice(),
  planId: choice(),
  currency: choice(),
  interval: choice(),
  modules: ids(),
  administrator: z.object({
    name: bothLanguages(),
    email: text().check(
      z.refine((value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'malformed'),
    ),
  }),
});

const steps = ['institution', 'branding', 'plan', 'administrator', 'check'] as const;
const fieldsOf: readonly (readonly Path<Draft>[])[] = [
  ['name', 'shortName', 'address', 'campus', 'slug'],
  ['theme', 'defaultLanguage', 'timeZone'],
  ['planId', 'currency', 'interval', 'modules'],
  ['administrator'],
  [],
];
const stepOf = (field: string) =>
  Math.max(
    fieldsOf.findIndex((fields) => fields.some((name) => name === field.split('.')[0])),
    0,
  );
const none = { en: '', bn: '' };

/** Opens an institution in five steps. Nothing is saved before the last one. */
export function OnboardingPage() {
  const t = useTranslations('Platform.onboarding');
  const query = usePlatformOptions();
  return (
    <>
      <BackLink href="/platform/tenants">{t('back')}</BackLink>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView query={query} loading={<LoadingCard />}>
        {(options) => <Wizard options={options} />}
      </QueryView>
    </>
  );
}

function Wizard({ options }: { options: PlatformOptions }) {
  const t = useTranslations('Platform.onboarding');
  const common = useTranslations('Common');
  const locale = useLocale();
  const format = useFormat();
  const router = useRouter();
  const refusal = useRefusal('Platform.errors');
  const keyFor = useSubmissionKey();
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const plans = options.plans.filter((plan) => plan.status === 'active');
  const form = useForm<Draft>({
    resolver: zodResolver(schema) as unknown as Resolver<Draft>,
    defaultValues: {
      name: none,
      shortName: none,
      address: none,
      campus: none,
      slug: '',
      theme: zerosoftBrand.theme,
      defaultLanguage: locale as Language,
      timeZone: 'Asia/Dhaka',
      planId: '',
      currency: 'BDT',
      interval: 'monthly',
      modules: [],
      administrator: { name: none, email: '' },
    },
  });
  const save = useChange((draft: Draft) =>
    platformService.onboard({ ...draft, submissionKey: keyFor(draft) }),
  );

  // A new step begins at its heading, for the eyes as well as for a screen reader.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);
  const go = (to: number) => {
    moved.current = true;
    setStep(to);
  };

  const next = async () => {
    if (!(await form.trigger([...fieldsOf[step]!], { shouldFocus: true }))) return;
    if (step === 1) {
      const issues = themeIssues(form.getValues('theme'));
      for (const key of issues) form.setError(`theme.${key}`, { message: 'contrast' });
      if (issues.length > 0) return;
    }
    go(step + 1);
  };
  const finish = () =>
    form.handleSubmit((draft) =>
      save
        .mutateAsync(draft)
        .then(({ tenant }) => {
          toast.success(t('done'));
          router.push(`/platform/tenants/${tenant.id}`);
        })
        .catch((error: unknown) => {
          const entries = Object.entries(toProblem(error).fields);
          for (const [field, message] of entries) {
            form.setError(field as Path<Draft>, { type: 'server', message });
          }
          // Back to the first step that has to change. What is wrong stands beside its field there.
          if (entries.length > 0) go(Math.min(...entries.map(([field]) => stepOf(field))));
        }),
    )();

  return (
    <div className="max-w-4xl">
      <Card>
        <ol className="flex flex-wrap gap-x-5 gap-y-1 border-b border-line px-4 py-3 md:px-6">
          {steps.map((name, index) => (
            <li
              key={name}
              aria-current={index === step ? 'step' : undefined}
              className="flex items-center gap-1.5 text-label text-ink-muted aria-[current=step]:font-semibold aria-[current=step]:text-primary"
            >
              {index < step ? (
                <Check className="size-4 text-success" aria-hidden />
              ) : (
                <span className="tabular-nums">{format.number(index + 1)}.</span>
              )}
              {t(`step.${name}`)}
            </li>
          ))}
        </ol>
        <FormProvider {...form}>
          <form
            noValidate
            className="grid gap-5 px-4 py-5 md:px-6"
            onSubmit={(event) => {
              event.preventDefault();
              void (step < steps.length - 1 ? next() : finish());
            }}
          >
            <div>
              <h2 ref={heading} tabIndex={-1} className="text-heading font-semibold outline-none">
                {t(`step.${steps[step]!}`)}
              </h2>
              <p className="text-label text-ink-secondary">{t(`hint.${steps[step]!}`)}</p>
            </div>
            {save.error ? <Alert live tone="danger" title={refusal(save.error) ?? ''} /> : null}
            {step === 0 ? (
              <InstitutionStep />
            ) : step === 1 ? (
              <BrandingStep />
            ) : step === 2 ? (
              <PlanStep plans={plans} />
            ) : step === 3 ? (
              <AdministratorStep />
            ) : (
              <CheckStep plans={plans} />
            )}
            <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-4">
              {step > 0 ? (
                <Button variant="secondary" onClick={() => go(step - 1)}>
                  <ArrowLeft aria-hidden />
                  {common('previous')}
                </Button>
              ) : (
                <span />
              )}
              {step < steps.length - 1 ? (
                <Button key="next" type="submit">
                  {common('next')}
                  <ArrowRight aria-hidden />
                </Button>
              ) : (
                <Button key="finish" type="submit" loading={save.isPending}>
                  <Send aria-hidden />
                  {t('finish')}
                </Button>
              )}
            </div>
          </form>
        </FormProvider>
      </Card>
      <InventedNote className="mt-4" />
      <LeaveGuard
        active={form.formState.isDirty && !save.isPending && !save.isSuccess}
        onLeave={() => undefined}
      />
    </div>
  );
}

function InstitutionStep() {
  const t = useTranslations('Platform.onboarding');
  return (
    <>
      <BothLanguages name="name" label={t('name')} />
      <BothLanguages name="shortName" label={t('shortName')} hint={t('shortNameHint')} />
      <BothLanguages name="address" label={t('address')} />
      <BothLanguages name="campus" label={t('campus')} hint={t('campusHint')} />
      <TextField
        name="slug"
        label={t('slug')}
        hint={t('slugHint')}
        required
        spellCheck={false}
        autoCapitalize="none"
        className="max-w-md"
      />
    </>
  );
}

function BrandingStep() {
  const t = useTranslations('Platform');
  const languages = useLanguageChoices();
  const [name, shortName, theme] = useWatch<Draft, ['name', 'shortName', 'theme']>({
    name: ['name', 'shortName', 'theme'],
  });
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="grid gap-5">
        <ThemeFields />
        <RadioField
          name="defaultLanguage"
          label={t('tenant.language')}
          required
          columns="sm:grid-cols-2"
          options={languages}
        />
        <SelectField
          name="timeZone"
          label={t('tenant.timeZone')}
          required
          options={choicesOf(timeZones, (value) => t(`timeZone.${value}`))}
        />
      </div>
      <BrandPreview name={name} shortName={shortName} theme={theme} whiteLabel={false} />
    </div>
  );
}

function usePlanPrice() {
  const t = useTranslations('Platform');
  const money = usePlatformMoney();
  return (plan: PlatformPlan, currency: PlatformCurrency, interval: PlatformInterval) => {
    const minor = unitPrice(plan, { currency, interval, contractPriceMinor: null });
    if (minor === null) return t('plans.noPrice');
    return t(`plans.price.${plan.model}.${interval}`, { amount: money(minor, currency) });
  };
}

function PlanStep({ plans }: { plans: readonly PlatformPlan[] }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const price = usePlanPrice();
  const moduleName = useModuleNames();
  const form = useFormContext<Draft>();
  const [planId, currency, interval] = useWatch<Draft, ['planId', 'currency', 'interval']>({
    name: ['planId', 'currency', 'interval'],
  });
  const plan = plans.find(({ id }) => id === planId);
  return (
    <>
      <TwoColumns>
        <RadioField
          name="currency"
          label={t('common.currency')}
          required
          columns="grid-cols-2"
          options={choicesOf(['BDT', 'USD'] as const, (value) => t(`currency.${value}`))}
        />
        <RadioField
          name="interval"
          label={t('common.interval')}
          required
          columns="grid-cols-2"
          options={choicesOf(intervals, (value) => t(`interval.${value}`))}
        />
      </TwoColumns>
      <RadioField
        name="planId"
        label={t('common.plan')}
        required
        // A plan starts with everything it contains. Whoever opens the institution can take away.
        onChoose={(id) =>
          form.setValue('modules', plans.find((item) => item.id === id)?.modules ?? [])
        }
        options={plans.map((item) => ({
          value: item.id,
          label: localized(item.name),
          hint: `${price(item, currency, interval)} · ${t('onboarding.trial', { count: item.trialDays })}`,
          disabled: !priceIn(item, currency),
        }))}
      />
      {plan ? (
        <ChecksField
          name="modules"
          label={t('onboarding.modules')}
          hint={t('onboarding.modulesHint')}
          options={plan.modules.map((id) => ({ value: id, label: moduleName(id) }))}
        />
      ) : null}
    </>
  );
}

function AdministratorStep() {
  const t = useTranslations('Platform.onboarding');
  return (
    <>
      <BothLanguages name="administrator.name" label={t('administrator')} />
      <TextField
        name="administrator.email"
        type="email"
        label={t('email')}
        hint={t('emailHint')}
        required
        className="max-w-md"
      />
    </>
  );
}

function CheckStep({ plans }: { plans: readonly PlatformPlan[] }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const price = usePlanPrice();
  const moduleName = useModuleNames();
  const languages = useLanguageChoices();
  const draft = useFormContext<Draft>().getValues();
  const plan = plans.find(({ id }) => id === draft.planId);
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <Facts
        items={[
          [t('common.institution'), localized(draft.name)],
          [t('onboarding.campus'), localized(draft.campus)],
          [t('onboarding.slug'), draft.slug],
          [
            t('tenant.language'),
            languages.find(({ value }) => value === draft.defaultLanguage)?.label,
          ],
          [t('tenant.timeZone'), t(`timeZone.${draft.timeZone}`)],
          [t('common.plan'), plan ? localized(plan.name) : ''],
          [t('onboarding.price'), plan ? price(plan, draft.currency, draft.interval) : ''],
          [
            t('onboarding.trialLabel'),
            plan ? t('onboarding.trial', { count: plan.trialDays }) : '',
          ],
          [t('onboarding.modules'), draft.modules.map(moduleName).join(', ')],
          [
            t('onboarding.administrator'),
            <span key="administrator" className="wrap-anywhere">
              {localized(draft.administrator.name)} · {draft.administrator.email}
            </span>,
          ],
        ]}
      />
      <BrandPreview
        name={draft.name}
        shortName={draft.shortName}
        theme={draft.theme}
        whiteLabel={false}
      />
    </div>
  );
}
