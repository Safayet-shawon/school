'use client';

import { Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { platformService as service } from '@/api/services/platform';
import type {
  LocalizedText,
  PlatformBillingModel,
  PlatformPlan,
  PlatformPlanInput,
  PlatformPlanPrice,
  WorkspaceId,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { plainTaka } from '@/platform/finance/money';
import { workspaces } from '@/platform/navigation/workspaces';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { Facts } from '@/shared/forms/facts';
import {
  BothLanguages,
  ChecksField,
  NumberField,
  RadioField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { bothLanguages, choice, ids, optionalText, whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { useFormat } from '@/i18n/use-format';
import {
  AllowanceFields,
  allowanceOf,
  allowanceText,
  useAllowanceFacts,
  type AllowanceText,
} from './allowance';
import { choicesOf } from './choices';
import { InventedNote, LoadingCard, useMay, useModuleNames, usePlatformMoney } from './parts';
import { usePlans } from './queries';
import { allowanceShape, maybeAmount, minorOf, reasonText } from './schemas';

/** What Zerosoft26 offers. Every price stands here and nowhere in the program. */
export function PlansPage() {
  const t = useTranslations('Platform');
  const may = useMay();
  const query = usePlans();
  const [editing, setEditing] = useState<PlatformPlan | 'new' | null>(null);
  const manages = may('platform.billing.manage');
  return (
    <>
      <PageHeader
        title={t('plans.title')}
        description={t('plans.about')}
        action={
          manages ? (
            <Button onClick={() => setEditing('new')}>
              <Plus aria-hidden />
              {t('plans.add')}
            </Button>
          ) : null
        }
      />
      <InventedNote className="mb-4" />
      <QueryView query={query} loading={<LoadingCard />}>
        {({ items }) => (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            {items.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                onEdit={manages ? () => setEditing(plan) : undefined}
              />
            ))}
          </div>
        )}
      </QueryView>
      {editing ? (
        <PlanForm plan={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />
      ) : null}
    </>
  );
}

function PlanCard({ plan, onEdit }: { plan: PlatformPlan; onEdit?: () => void }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const format = useFormat();
  const money = usePlatformMoney();
  const moduleName = useModuleNames();
  const allowance = useAllowanceFacts();
  const name = localized(plan.name);
  return (
    <Card aria-label={name}>
      <CardHeader
        title={name}
        description={localized(plan.description)}
        action={
          onEdit ? (
            <Button variant="secondary" onClick={onEdit}>
              <Pencil aria-hidden />
              {t('common.change')}
              <span className="sr-only">: {name}</span>
            </Button>
          ) : null
        }
      />
      <div className="px-4 pb-4 md:px-6">
        <p className="mb-2 flex flex-wrap gap-2">
          <Badge tone="info">{t(`model.${plan.model}`)}</Badge>
          {plan.status === 'archived' ? <Badge>{t('plans.archived')}</Badge> : null}
          <Badge>{t('plans.tenants', { count: plan.tenants })}</Badge>
        </p>
        <Facts
          items={[
            ...plan.prices.flatMap((price) =>
              (['monthly', 'yearly'] as const).flatMap((interval) => {
                const minor = interval === 'monthly' ? price.monthlyMinor : price.yearlyMinor;
                return minor === null
                  ? []
                  : [
                      [
                        `${t(`currency.${price.currency}`)}, ${t(`interval.${interval}`)}`,
                        t(`plans.price.${plan.model}.${interval}`, {
                          amount: money(minor, price.currency),
                        }),
                      ] as const,
                    ];
              }),
            ),
            ...(plan.model === 'per_student'
              ? [[t('plans.minimum'), format.number(plan.minimumStudents)] as const]
              : []),
            [t('plans.trialDays'), format.number(plan.trialDays)],
            ...allowance(plan.allowance),
            ...plan.prices.map(
              (price) =>
                [
                  t('plans.overage', { currency: t(`currency.${price.currency}`) }),
                  t('plans.overageValue', {
                    ai: money(price.aiOverageMinor, price.currency),
                    sms: money(price.smsOverageMinor, price.currency),
                  }),
                ] as const,
            ),
          ]}
        />
        <p className="mt-3 text-label text-ink-secondary">
          {plan.modules.map(moduleName).join(', ')}
        </p>
      </div>
    </Card>
  );
}

interface PriceText {
  monthly: string;
  yearly: string;
  ai: string;
  sms: string;
}
interface PlanValues {
  name: LocalizedText;
  description: LocalizedText;
  model: PlatformBillingModel;
  minimumStudents: number;
  trialDays: number;
  BDT: PriceText;
  USD: PriceText;
  allowance: AllowanceText;
  modules: WorkspaceId[];
  status: 'active' | 'archived';
  reason: string;
}
const currencies = ['BDT', 'USD'] as const;
const moduleIds = workspaces.map(({ slug }) => slug).filter((slug) => slug !== 'platform');
const priceShape = () =>
  z.object({
    monthly: maybeAmount(),
    yearly: maybeAmount(),
    ai: maybeAmount(),
    sms: maybeAmount(),
  });
const write = (minor: number | null | undefined) => (minor ? plainTaka(minor) : '');
const priceText = (price?: PlatformPlanPrice): PriceText => ({
  monthly: write(price?.monthlyMinor),
  yearly: write(price?.yearlyMinor),
  ai: write(price?.aiOverageMinor),
  sms: write(price?.smsOverageMinor),
});

const planSchema = (isNew: boolean) =>
  z
    .object({
      name: bothLanguages(),
      description: bothLanguages(),
      model: choice(),
      minimumStudents: whole(0, 100_000),
      trialDays: whole(1, 180),
      BDT: priceShape(),
      USD: priceShape(),
      allowance: allowanceShape(),
      modules: ids(),
      status: choice(),
      reason: isNew ? optionalText(500) : reasonText(),
    })
    .check(
      z.refine(
        (value) => currencies.some((key) => value[key].monthly.trim() || value[key].yearly.trim()),
        { error: 'required', path: ['BDT', 'monthly'] },
      ),
    );

/** A currency without any price is a currency the plan is not sold in. */
const inputOf = (values: PlanValues): Omit<PlatformPlanInput, 'submissionKey'> => ({
  name: values.name,
  description: values.description,
  model: values.model,
  minimumStudents: values.model === 'per_student' ? values.minimumStudents : 0,
  trialDays: values.trialDays,
  prices: currencies.flatMap((currency) => {
    const { monthly, yearly, ai, sms } = values[currency];
    return monthly.trim() || yearly.trim()
      ? [
          {
            currency,
            monthlyMinor: minorOf(monthly),
            yearlyMinor: minorOf(yearly),
            aiOverageMinor: minorOf(ai) ?? 0,
            smsOverageMinor: minorOf(sms) ?? 0,
          },
        ]
      : [];
  }),
  allowance: allowanceOf(values.allowance),
  modules: values.modules,
});

function PlanForm({ plan, onClose }: { plan?: PlatformPlan; onClose: () => void }) {
  const t = useTranslations('Platform');
  const moduleName = useModuleNames();
  const keyFor = useSubmissionKey();
  const save = useChange((values: PlanValues) => {
    const body = { ...inputOf(values), submissionKey: keyFor([plan?.version, values]) };
    return plan
      ? service.changePlan(plan.id, {
          ...body,
          version: plan.version,
          status: values.status,
          reason: values.reason,
        })
      : service.createPlan(body);
  });
  const priceOf = (currency: string) => plan?.prices.find((row) => row.currency === currency);
  return (
    <FormDrawer<PlanValues>
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={plan ? t('plans.edit') : t('plans.add')}
      description={t('plans.formBody')}
      schema={planSchema(!plan)}
      values={{
        name: plan?.name ?? { en: '', bn: '' },
        description: plan?.description ?? { en: '', bn: '' },
        model: plan?.model ?? 'fixed',
        minimumStudents: plan?.minimumStudents ?? 0,
        trialDays: plan?.trialDays ?? 30,
        BDT: priceText(priceOf('BDT')),
        USD: priceText(priceOf('USD')),
        allowance: allowanceText(
          plan?.allowance ?? { aiIncluded: 0, aiLimit: null, smsIncluded: 0, smsLimit: null },
        ),
        modules: plan?.modules ?? ['admin'],
        status: plan?.status ?? 'active',
        reason: '',
      }}
      onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('common.saved')))}
    >
      <BothLanguages name="name" label={t('plans.name')} />
      <BothLanguages name="description" label={t('plans.description')} />
      <RadioField
        name="model"
        label={t('plans.model')}
        required
        options={(['fixed', 'per_student'] as const).map((value) => ({
          value,
          label: t(`model.${value}`),
          hint: t(`modelHint.${value}`),
        }))}
      />
      <TwoColumns>
        <NumberField
          name="minimumStudents"
          label={t('plans.minimum')}
          hint={t('plans.minimumHint')}
          min={0}
        />
        <NumberField name="trialDays" label={t('plans.trialDays')} min={1} max={180} />
      </TwoColumns>
      {currencies.map((currency) => (
        <fieldset key={currency} className="grid gap-4">
          <legend className="mb-1.5 font-semibold">
            {t('plans.pricesIn', { currency: t(`currency.${currency}`) })}
          </legend>
          <TwoColumns>
            <TextField
              name={`${currency}.monthly`}
              label={t('interval.monthly')}
              inputMode="decimal"
            />
            <TextField
              name={`${currency}.yearly`}
              label={t('interval.yearly')}
              inputMode="decimal"
            />
            <TextField name={`${currency}.ai`} label={t('plans.aiOverage')} inputMode="decimal" />
            <TextField name={`${currency}.sms`} label={t('plans.smsOverage')} inputMode="decimal" />
          </TwoColumns>
        </fieldset>
      ))}
      <AllowanceFields />
      <ChecksField
        name="modules"
        label={t('tenant.modules')}
        options={moduleIds.map((id) => ({ value: id, label: moduleName(id) }))}
      />
      {plan ? (
        <>
          <RadioField
            name="status"
            label={t('common.status')}
            hint={t('plans.statusHint')}
            required
            columns="sm:grid-cols-2"
            options={choicesOf(['active', 'archived'] as const, (value) =>
              value === 'active' ? t('plans.offered') : t('plans.archived'),
            )}
          />
          <TextAreaField name="reason" label={t('common.reason')} required most={500} />
        </>
      ) : null}
    </FormDrawer>
  );
}
