'use client';

import { FlaskConical, Pencil, RotateCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { platformService as service } from '@/api/services/platform';
import type {
  PlatformCurrency,
  PlatformInterval,
  PlatformSubscriptionDetail,
  PlatformUsageKind,
} from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { plainTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink, Figure, Figures } from '@/shared/finance/parts';
import { Facts } from '@/shared/forms/facts';
import {
  CheckField,
  DateField,
  NumberField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { choice, whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import {
  AllowanceFields,
  allowanceOf,
  allowanceText,
  useAllowanceFacts,
  type AllowanceText,
} from './allowance';
import { choicesOf, intervals, usePlanChoices } from './choices';
import { InvoiceLines } from './invoice-lines';
import { MonthChart } from './month-chart';
import {
  HistoryLine,
  InventedNote,
  InvoiceBadge,
  LoadingCard,
  Meter,
  RowLink,
  Step,
  SubscriptionBadge,
  TenantLink,
  useDay,
  useMay,
  usePlatformMoney,
} from './parts';
import { usePlatformKey, usePlatformOptions, useSubscription } from './queries';
import { allowanceShape, maybeAmount, minorOf, reasonText } from './schemas';

export function SubscriptionPage({ subscriptionId }: { subscriptionId: string }) {
  const t = useTranslations('Platform.subscriptions');
  const query = useSubscription(subscriptionId);
  return (
    <>
      <BackLink href="/platform/subscriptions">{t('back')}</BackLink>
      <QueryView query={query} page loading={<LoadingCard />}>
        {(detail) => <Subscription detail={detail} />}
      </QueryView>
    </>
  );
}

function Subscription({ detail }: { detail: PlatformSubscriptionDetail }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const format = useFormat();
  const day = useDay();
  const may = useMay();
  const money = usePlatformMoney();
  const allowance = useAllowanceFacts();
  const [editing, setEditing] = useState<'terms' | 'usage' | null>(null);
  const { subscription: row, invoices, usage } = detail;
  const { terms } = row;
  const key = usePlatformKey('subscriptions', row.id);
  const manages = may('platform.billing.manage');
  const ended = row.status === 'ended';
  const total = money(row.nextTotalMinor, terms.currency);
  const number = (value: number) => format.number(value);
  return (
    <>
      <PageHeader
        title={localized(row.tenant.name)}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <SubscriptionBadge status={row.status} />
            {localized(row.planName)}
          </span>
        }
        action={
          manages && !ended ? (
            <>
              <Button variant="secondary" onClick={() => setEditing('terms')}>
                <Pencil aria-hidden />
                {t('subscriptions.changeTerms')}
              </Button>
              {row.renewable ? (
                <Step
                  label={t('subscriptions.renew')}
                  icon={<RotateCw aria-hidden />}
                  title={t('subscriptions.renewTitle')}
                  description={t('subscriptions.renewBody', { amount: total })}
                  facts={[row.id, row.version]}
                  send={(_, submissionKey) =>
                    service.renew(row.id, { version: row.version, submissionKey })
                  }
                  record={key}
                  done={t('subscriptions.renewed')}
                />
              ) : null}
            </>
          ) : null
        }
      />
      <InventedNote className="mb-4" />
      <Figures>
        <Figure
          label={t('subscriptions.renewsOn')}
          value={ended ? '—' : day(row.renewsOn)}
          hint={t('subscriptions.period', {
            from: day(row.periodStart),
            interval: t(`interval.${terms.interval}`),
          })}
        />
        <Figure label={t('subscriptions.nextInvoice')} value={total} />
        <Figure
          label={t('common.outstanding')}
          value={
            row.outstandingMinor.length > 0
              ? row.outstandingMinor
                  .map((item) => money(item.amountMinor, item.currency))
                  .join(' + ')
              : money(0, terms.currency)
          }
          tone={row.status === 'past_due' ? 'danger' : undefined}
        />
        <Figure
          label={t('subscriptions.billedStudents')}
          value={row.billedStudents === null ? t('model.fixed') : number(row.billedStudents)}
        />
      </Figures>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title={t('usage.title')}
            description={t('usage.body')}
            action={
              manages && !ended && row.status !== 'paused' ? (
                <Button variant="secondary" onClick={() => setEditing('usage')}>
                  <FlaskConical aria-hidden />
                  {t('usage.simulate')}
                </Button>
              ) : null
            }
          />
          <div className="grid gap-5 px-4 pb-5 md:px-6">
            {row.meters.map((meter) => (
              <Meter key={meter.kind} meter={meter} />
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader
            title={t('subscriptions.nextInvoice')}
            description={t('subscriptions.nextBody')}
          />
          <InvoiceLines
            lines={row.nextLines}
            currency={terms.currency}
            totalMinor={row.nextTotalMinor}
          />
        </Card>
        <Card>
          <CardHeader title={t('subscriptions.terms')} />
          <div className="px-4 pb-4 md:px-6">
            <Facts
              items={[
                [t('common.institution'), <TenantLink key="tenant" tenant={row.tenant} />],
                [t('common.plan'), localized(row.planName)],
                [
                  terms.contractPriceMinor === null
                    ? t('subscriptions.planPrice')
                    : t('subscriptions.contractPrice'),
                  t(`plans.price.${row.model}.${terms.interval}`, {
                    amount: money(row.unitMinor, terms.currency),
                  }),
                ],
                [
                  t('subscriptions.discount'),
                  terms.discountPercent === 0
                    ? t('subscriptions.noDiscount')
                    : terms.discountUntil
                      ? t('subscriptions.discountUntilValue', {
                          percent: number(terms.discountPercent),
                          day: day(terms.discountUntil),
                        })
                      : t('subscriptions.discountValue', {
                          percent: number(terms.discountPercent),
                        }),
                ],
                [
                  t('subscriptions.autoRenew'),
                  terms.autoRenew ? t('value.true') : t('value.false'),
                ],
                ...(terms.allowance ? allowance(terms.allowance) : []),
                [t('subscriptions.started'), day(row.startedOn)],
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title={t('invoices.title')} />
          {invoices.length === 0 ? (
            <p className="px-4 pb-5 text-label text-ink-secondary md:px-6">{t('invoices.none')}</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {invoices.map((invoice) => (
                <li
                  key={invoice.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 px-4 py-2.5 md:px-6"
                >
                  <span>
                    <RowLink href={`/platform/invoices/${invoice.id}`}>{invoice.number}</RowLink>
                    <span className="block text-label text-ink-secondary">
                      {day(invoice.issuedOn)}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <InvoiceBadge status={invoice.status} />
                    <span className="font-semibold tabular-nums">
                      {money(invoice.totalMinor, invoice.currency)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {usage.length > 0
          ? (['ai', 'sms'] as const).map((kind) => (
              <Card key={kind}>
                <CardHeader title={t('usage.trend', { kind: t(`usage.${kind}`) })} />
                <MonthChart
                  label={t('usage.trend', { kind: t(`usage.${kind}`) })}
                  months={usage.map(({ month }) => month)}
                  series={[
                    {
                      name: t(`usage.${kind}`),
                      values: usage.map((item) => item[kind]),
                      fill: 'bg-data-1',
                    },
                  ]}
                  write={number}
                />
              </Card>
            ))
          : null}
        <Card className="xl:col-span-2">
          <CardHeader title={t('audit.history')} description={t('audit.historyBody')} />
          <HistoryLine entries={detail.history} />
        </Card>
      </div>
      {editing === 'terms' ? (
        <TermsForm detail={detail} onClose={() => setEditing(null)} />
      ) : editing === 'usage' ? (
        <UsageForm detail={detail} onClose={() => setEditing(null)} />
      ) : null}
    </>
  );
}

interface TermsValues {
  planId: string;
  currency: PlatformCurrency;
  interval: PlatformInterval;
  contractPrice: string;
  discountPercent: number;
  discountUntil: string;
  autoRenew: boolean;
  ownAllowance: boolean;
  allowance: AllowanceText;
  reason: string;
}

const termsSchema = z.object({
  planId: choice(),
  currency: choice(),
  interval: choice(),
  contractPrice: maybeAmount(),
  discountPercent: whole(0, 100),
  discountUntil: z.string(),
  autoRenew: z.boolean(),
  ownAllowance: z.boolean(),
  allowance: allowanceShape(),
  reason: reasonText(),
});

interface FormProps {
  detail: PlatformSubscriptionDetail;
  onClose: () => void;
}

function TermsForm({ detail, onClose }: FormProps) {
  const t = useTranslations('Platform');
  const row = detail.subscription;
  const { terms } = row;
  const plans = usePlatformOptions().data?.plans ?? [];
  const choices = usePlanChoices()(
    plans.filter((plan) => plan.status === 'active' || plan.id === terms.planId),
  );
  const planAllowance = plans.find((plan) => plan.id === terms.planId)?.allowance;
  const keyFor = useSubmissionKey();
  const save = useChange(
    ({ contractPrice, ownAllowance, allowance, discountUntil, ...values }: TermsValues) => {
      const body = {
        ...values,
        contractPriceMinor: minorOf(contractPrice),
        discountUntil: values.discountPercent > 0 && discountUntil ? discountUntil : null,
        allowance: ownAllowance ? allowanceOf(allowance) : null,
      };
      return service.changeTerms(row.id, {
        ...body,
        version: row.version,
        submissionKey: keyFor([row.version, body]),
      });
    },
    usePlatformKey('subscriptions', row.id),
  );
  return (
    <FormDrawer<TermsValues>
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('subscriptions.changeTerms')}
      description={t('subscriptions.termsBody')}
      schema={termsSchema}
      values={{
        planId: terms.planId,
        currency: terms.currency,
        interval: terms.interval,
        contractPrice: terms.contractPriceMinor === null ? '' : plainTaka(terms.contractPriceMinor),
        discountPercent: terms.discountPercent,
        discountUntil: terms.discountUntil ?? '',
        autoRenew: terms.autoRenew,
        ownAllowance: terms.allowance !== null,
        allowance: allowanceText(
          terms.allowance ??
            planAllowance ?? { aiIncluded: 0, aiLimit: null, smsIncluded: 0, smsLimit: null },
        ),
        reason: '',
      }}
      onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('common.saved')))}
    >
      <SelectField name="planId" label={t('common.plan')} required options={choices} />
      {row.tenant.state === 'trial' ? (
        <RadioField
          name="currency"
          label={t('common.currency')}
          required
          columns="sm:grid-cols-2"
          options={choicesOf(['BDT', 'USD'] as const, (value) => t(`currency.${value}`))}
        />
      ) : null}
      <RadioField
        name="interval"
        label={t('common.interval')}
        required
        columns="sm:grid-cols-2"
        options={choicesOf(intervals, (value) => t(`interval.${value}`))}
      />
      <TextField
        name="contractPrice"
        label={t('subscriptions.contractPrice')}
        hint={t(`subscriptions.contractHint.${row.model}`)}
        inputMode="decimal"
      />
      <TwoColumns>
        <NumberField
          name="discountPercent"
          label={t('subscriptions.discountPercent')}
          min={0}
          max={100}
        />
        <DateField
          name="discountUntil"
          label={t('subscriptions.discountUntil')}
          hint={t('subscriptions.discountHint')}
          required={false}
        />
      </TwoColumns>
      <CheckField
        name="autoRenew"
        label={t('subscriptions.autoRenew')}
        hint={t('subscriptions.autoRenewHint')}
      />
      <CheckField
        name="ownAllowance"
        label={t('subscriptions.ownAllowance')}
        hint={t('subscriptions.ownAllowanceHint')}
      />
      <OwnAllowance />
      <TextAreaField name="reason" label={t('common.reason')} required most={500} />
    </FormDrawer>
  );
}

function OwnAllowance() {
  return useWatch<TermsValues, 'ownAllowance'>({ name: 'ownAllowance' }) ? (
    <AllowanceFields />
  ) : null;
}

function UsageForm({ detail, onClose }: FormProps) {
  const t = useTranslations('Platform');
  const row = detail.subscription;
  // The same number sent twice from one opened form is one report. Opened again, it is another.
  const [opened] = useState(() => Date.now());
  const keyFor = useSubmissionKey();
  const save = useChange(
    (values: { kind: PlatformUsageKind; units: number }) =>
      service.simulateUsage(row.id, { ...values, submissionKey: keyFor([opened, values]) }),
    usePlatformKey('subscriptions', row.id),
  );
  return (
    <FormDrawer<{ kind: PlatformUsageKind; units: number }>
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('usage.simulate')}
      description={t('usage.simulateBody')}
      submitLabel={t('usage.record')}
      schema={z.object({ kind: choice(), units: whole(1, 1_000_000) })}
      values={{ kind: 'ai', units: 100 }}
      onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('usage.recorded')))}
    >
      <RadioField
        name="kind"
        label={t('usage.kind')}
        required
        columns="sm:grid-cols-2"
        options={choicesOf(['ai', 'sms'] as const, (value) => t(`usage.${value}`))}
      />
      <NumberField name="units" label={t('usage.units')} min={1} className="max-w-xs" />
    </FormDrawer>
  );
}
