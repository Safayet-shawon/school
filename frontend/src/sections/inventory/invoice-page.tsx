'use client';

import { Banknote, CircleCheck, Scale, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { procurementService as service } from '@/api/services/inventory';
import type { SupplierInvoice, SupplierInvoiceLine } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { parseTaka, plainTaka, sumOf } from '@/platform/finance/money';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField, taka } from '@/shared/finance/money-field';
import { BackLink, Figure, Figures, SimulationNote } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { NumberField, RadioField, TextAreaField, TextField } from '@/shared/forms/fields';
import { optionalText, text, whole } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { StatusBadge } from './badges';
import { most } from './line-fields';
import { AskedAndDecided, Decision, ItemName, LoadingCard, PaperLink, Step, Trail } from './parts';
import { useBack } from './paths';
import { useInventoryKeys, useSupplierInvoice } from './queries';

export function InvoicePage({ invoiceId }: { invoiceId: string }) {
  const t = useTranslations('Inventory.invoices');
  const back = useBack('invoices');
  const query = useSupplierInvoice(invoiceId);
  return (
    <>
      <BackLink href={back}>{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard />}>
        {(row) => <Invoice row={row} />}
      </QueryView>
    </>
  );
}

function Invoice({ row }: { row: SupplierInvoice }) {
  const t = useTranslations('Inventory.invoices');
  const decision = useTranslations('Inventory.decision');
  const localized = useLocalized();
  const dates = useDates();
  const moment = useMoment();
  const money = useMoney();
  const can = useCan();
  const keys = useInventoryKeys();
  const [open, setOpen] = useState<'approve' | 'pay' | 'adjust' | null>(null);
  const record = keys.one('invoices', row.id);
  const waiting = row.status === 'waiting';
  const decided = row.approvedMinor !== null;
  return (
    <>
      <PageHeader
        title={t('oneTitle', { number: row.number })}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={row.status} />
            {localized(row.supplier.name)} · {t('theirs', { number: row.supplierNumber })}
          </span>
        }
        action={
          <>
            {row.steps.includes('adjust') ? (
              <Button variant="secondary" onClick={() => setOpen('adjust')}>
                <Scale aria-hidden />
                {t('adjust')}
              </Button>
            ) : null}
            {row.steps.includes('pay') ? (
              <Button onClick={() => setOpen('pay')}>
                <Banknote aria-hidden />
                {t('pay')}
              </Button>
            ) : null}
          </>
        }
      />
      <Trail now={decided ? 'payment' : 'invoice'} />
      <div className="grid gap-4">
        <Figures>
          <Figure label={t('claimed')} value={money(row.claimedMinor)} />
          <Figure
            label={t('approved')}
            value={row.approvedMinor === null ? '—' : money(row.approvedMinor)}
            hint={
              row.adjustedMinor !== 0 || row.creditedMinor !== 0
                ? t('changes', {
                    adjusted: money(row.adjustedMinor),
                    credited: money(row.creditedMinor),
                  })
                : undefined
            }
          />
          <Figure label={t('paid')} value={money(row.paidMinor)} />
          <Figure
            label={t('due')}
            value={money(row.dueMinor)}
            hint={t('payUntil', { date: dates.date(row.dueOn) })}
            tone={decided && row.dueMinor > 0 ? 'danger' : undefined}
          />
        </Figures>
        <Alert
          tone={row.matched ? 'success' : 'warning'}
          title={t(row.matched ? 'matches' : 'differsTitle')}
        >
          {t(row.matched ? 'matchesBody' : 'differsBody')}
        </Alert>
        <Match row={row} />
        {waiting ? (
          <div className="flex flex-wrap items-center gap-2">
            {row.steps.includes('decide') ? (
              <>
                <Button onClick={() => setOpen('approve')}>
                  <CircleCheck aria-hidden />
                  {t('approve')}
                </Button>
                <Step
                  label={decision('reject')}
                  about={row.number}
                  variant="secondary"
                  title={decision('rejectTitle', { number: row.number })}
                  description={t('rejectBody')}
                  reason="required"
                  facts={[row.id, row.version, 'rejected']}
                  send={(note, submissionKey) =>
                    service.decideInvoice(row.id, {
                      version: row.version,
                      submissionKey,
                      decision: 'rejected',
                      note,
                      lines: [],
                    })
                  }
                  record={record}
                  done={decision('rejected', { number: row.number })}
                />
              </>
            ) : (
              <p className="text-label text-ink-secondary">{decision(row.own ? 'own' : 'waits')}</p>
            )}
          </div>
        ) : null}
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('payments')} description={t('paymentsBody')} />
            {row.payments.length === 0 ? (
              <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noPayments')}</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {row.payments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3 md:px-6"
                  >
                    <div>
                      <p className="font-semibold">{payment.number}</p>
                      <p className="text-label text-ink-secondary">
                        {dates.date(payment.on)} · {t(`from.${payment.from}`)} · {payment.reference}{' '}
                        · {localized(payment.by)}
                      </p>
                      <p className="text-label text-ink-secondary">
                        {t('journal', { number: payment.journal.number })}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">{money(payment.amountMinor)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="px-4 py-2 md:px-6">
            <Facts
              items={[
                [t('order'), <PaperLink key="o" place="orders" paper={row.order} />],
                [
                  t('supplier'),
                  <PaperLink key="s" place="suppliers" paper={row.supplier}>
                    {localized(row.supplier.name)}
                  </PaperLink>,
                ],
                [t('on'), dates.date(row.on)],
                [t('dueOn'), dates.date(row.dueOn)],
                [t('recordedBy'), `${localized(row.recordedBy)}, ${moment(row.recordedAt)}`],
                ...(row.decidedBy && row.decidedAt
                  ? [
                      [
                        t('decidedBy'),
                        `${localized(row.decidedBy)}, ${moment(row.decidedAt)}`,
                      ] as const,
                    ]
                  : []),
                ...(row.decisionNote ? [[t('note'), row.decisionNote] as const] : []),
                ...(row.journals.length > 0
                  ? [[t('journals'), row.journals.map(({ number }) => number).join(', ')] as const]
                  : []),
              ]}
            />
          </Card>
        </div>
        {row.adjustments.length > 0 ? (
          <Card>
            <CardHeader title={t('adjustments')} description={t('adjustmentsBody')} />
            <ul className="divide-y divide-line border-t border-line">
              {row.adjustments.map((adjustment) => (
                <li key={adjustment.id} className="grid gap-2 px-4 py-4 md:px-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {adjustment.number} ·{' '}
                      {t(`direction.${adjustment.direction}`, {
                        amount: money(adjustment.amountMinor),
                      })}
                    </span>
                    <StatusBadge status={adjustment.status} />
                  </div>
                  <p className="wrap-anywhere">{adjustment.reason}</p>
                  <AskedAndDecided row={adjustment} />
                  <div className="flex flex-wrap gap-2 empty:hidden">
                    <Decision
                      row={adjustment}
                      waits={adjustment.status === 'requested'}
                      open={adjustment.mayDecide}
                      body={t('adjustmentApprove')}
                      send={(body) => service.decidePayable(adjustment.id, body)}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        {decided && row.dueMinor > 0 && !row.steps.includes('pay') && can('finance.account') ? (
          <p className="text-label text-ink-secondary">{t('notYou')}</p>
        ) : null}
      </div>
      {open === 'approve' ? <ApproveForm row={row} onClose={() => setOpen(null)} /> : null}
      {open === 'pay' ? <PayForm row={row} onClose={() => setOpen(null)} /> : null}
      {open === 'adjust' ? <AdjustForm row={row} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/** What was ordered, what arrived and what is asked for, on one line. Closer together until there is room. */
function Match({ row }: { row: SupplierInvoice }) {
  const t = useTranslations('Inventory.invoices');
  const format = useFormat();
  const money = useMoney();
  const columns: Column<SupplierInvoiceLine>[] = [
    {
      key: 'item',
      header: t('item'),
      role: 'lead',
      cell: (line) => <ItemName item={line.item} link />,
    },
    {
      key: 'ordered',
      header: t('ordered'),
      align: 'end',
      cell: (line) => format.number(line.ordered),
    },
    {
      key: 'accepted',
      header: t('accepted'),
      align: 'end',
      cell: (line) => format.number(line.accepted),
    },
    {
      key: 'toInvoice',
      header: t('toInvoice'),
      align: 'end',
      cell: (line) => format.number(line.toInvoice),
    },
    {
      key: 'quantity',
      header: t('invoiced'),
      align: 'end',
      cell: (line) => <span className="font-semibold">{format.number(line.quantity)}</span>,
    },
    {
      key: 'price',
      header: t('invoicePrice'),
      align: 'end',
      cell: (line) => (
        <span className="grid">
          <span className="font-semibold">{money(line.unitPriceMinor)}</span>
          <span className="text-caption text-ink-secondary">
            {t('orderedAt', { price: money(line.orderPriceMinor) })}
          </span>
        </span>
      ),
    },
    {
      key: 'result',
      header: t('result'),
      cell: (line) =>
        line.problems.length === 0 ? (
          <Badge tone="success" icon={CircleCheck}>
            {t('fits')}
          </Badge>
        ) : (
          <span className="inline-flex flex-wrap gap-1.5">
            {line.problems.map((problem) => (
              <Badge key={problem} tone="danger" icon={TriangleAlert}>
                {t(`problems.${problem}`)}
              </Badge>
            ))}
          </span>
        ),
    },
  ];
  if (row.approvedMinor !== null) {
    columns.push({
      key: 'approved',
      header: t('approvedLine'),
      align: 'end',
      cell: (line) =>
        line.approvedQuantity === null || line.approvedUnitMinor === null
          ? '—'
          : `${format.number(line.approvedQuantity)} × ${money(line.approvedUnitMinor)}`,
    });
  }
  return (
    <Card>
      <CardHeader title={t('match')} description={t('matchBody')} />
      <DataTable
        caption={t('match')}
        columns={columns.map((column) => ({ ...column, className: 'md:px-1 lg:px-2 xl:px-4' }))}
        rows={row.lines}
        getKey={(line) => line.id}
      />
    </Card>
  );
}

interface FormProps {
  row: SupplierInvoice;
  onClose: () => void;
}

interface ApproveValues {
  note: string;
  lines: { id: string; quantity: number; price: 'order' | 'invoice' }[];
}

/** Only what arrived can be approved. Every difference is settled line by line and explained. */
function ApproveForm({ row, onClose }: FormProps) {
  const t = useTranslations('Inventory.invoices');
  const decision = useTranslations('Inventory.decision');
  const format = useFormat();
  const money = useMoney();
  const keys = useInventoryKeys();
  const keyFor = useSubmissionKey();
  const save = useChange(
    (values: ApproveValues) => {
      const facts = {
        version: row.version,
        decision: 'approved' as const,
        note: values.note,
        lines: values.lines.map(({ id, quantity, price }) => ({ lineId: id, quantity, price })),
      };
      return service.decideInvoice(row.id, { ...facts, submissionKey: keyFor(facts) });
    },
    keys.one('invoices', row.id),
  );
  const schema = z.object({
    note: row.matched ? optionalText(500) : text(500),
    lines: z.array(
      z.object({ id: z.string(), quantity: whole(0, most), price: z.enum(['order', 'invoice']) }),
    ),
  });
  return (
    <FormDrawer<ApproveValues>
      open
      onOpenChange={onClose}
      title={t('approve')}
      description={t('approveBody')}
      submitLabel={t('approve')}
      schema={schema}
      values={{
        note: '',
        lines: row.lines.map((line) => ({
          id: line.id,
          // The safe proposal: not more than arrived, and the price that was agreed.
          quantity: Math.min(line.quantity, line.toInvoice),
          price: 'order',
        })),
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(decision('approved', { number: row.number }));
      }}
    >
      <ul className="grid gap-3">
        {row.lines.map((line, index) => (
          <li key={line.id} className="grid gap-3 rounded-control border border-line p-3">
            <div>
              <ItemName item={line.item} />
              <p className="text-label">
                {t('lineFacts', {
                  invoiced: format.number(line.quantity),
                  open: format.number(line.toInvoice),
                })}
              </p>
            </div>
            <NumberField
              name={`lines.${index}.quantity`}
              label={t('approveQuantity')}
              hint={t('approveQuantityHint')}
              min={0}
            />
            {line.unitPriceMinor === line.orderPriceMinor ? null : (
              <RadioField
                name={`lines.${index}.price`}
                label={t('whichPrice')}
                required
                columns="sm:grid-cols-2"
                options={[
                  { value: 'order', label: t('orderPrice'), hint: money(line.orderPriceMinor) },
                  {
                    value: 'invoice',
                    label: t('invoicePrice'),
                    hint: money(line.unitPriceMinor),
                  },
                ]}
              />
            )}
          </li>
        ))}
      </ul>
      <ApprovedTotal row={row} />
      <TextAreaField
        name="note"
        label={t('note')}
        hint={row.matched ? undefined : t('noteHint')}
        required={!row.matched}
        most={500}
      />
    </FormDrawer>
  );
}

function ApprovedTotal({ row }: { row: SupplierInvoice }) {
  const t = useTranslations('Inventory.invoices');
  const money = useMoney();
  const { control } = useFormContext<ApproveValues>();
  const lines = useWatch({ control, name: 'lines' });
  const total = sumOf(row.lines, (line) => {
    const chosen = lines.find(({ id }) => id === line.id);
    if (!chosen || !Number.isInteger(chosen.quantity)) return 0;
    const price = chosen.price === 'order' ? line.orderPriceMinor : line.unitPriceMinor;
    return chosen.quantity * price;
  });
  return (
    <p className="flex flex-wrap justify-between gap-2 text-lead font-semibold">
      {t('toPay')}
      <output className="tabular-nums">{money(total)}</output>
    </p>
  );
}

interface PayValues {
  amount: string;
  from: 'cash' | 'bank';
  reference: string;
}
const paySchema = z.object({
  amount: taka(),
  from: z.enum(['cash', 'bank']),
  reference: text(120),
});

function PayForm({ row, onClose }: FormProps) {
  const t = useTranslations('Inventory.invoices');
  const money = useMoney();
  const keys = useInventoryKeys();
  const keyFor = useSubmissionKey();
  const save = useChange(
    (values: PayValues) => {
      const facts = {
        version: row.version,
        amountMinor: parseTaka(values.amount) ?? 0,
        from: values.from,
        reference: values.reference,
      };
      return service.pay(row.id, { ...facts, submissionKey: keyFor(facts) });
    },
    keys.one('invoices', row.id),
  );
  return (
    <FormDrawer<PayValues>
      open
      onOpenChange={onClose}
      title={t('pay')}
      description={t('payBody', { amount: money(row.dueMinor) })}
      submitLabel={t('pay')}
      schema={paySchema}
      values={{ amount: plainTaka(row.dueMinor), from: 'bank', reference: '' }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('payDone'));
      }}
    >
      <SimulationNote />
      <MoneyField name="amount" label={t('amount')} required />
      <RadioField
        name="from"
        label={t('payFrom')}
        required
        columns="sm:grid-cols-2"
        options={(['bank', 'cash'] as const).map((value) => ({ value, label: t(`from.${value}`) }))}
      />
      <TextField name="reference" label={t('reference')} hint={t('referenceHint')} required />
    </FormDrawer>
  );
}

interface AdjustValues {
  direction: 'less' | 'more';
  amount: string;
  reason: string;
}
const adjustSchema = z.object({
  direction: z.enum(['less', 'more']),
  amount: taka(),
  reason: text(500),
});

function AdjustForm({ row, onClose }: FormProps) {
  const t = useTranslations('Inventory.invoices');
  const keyFor = useSubmissionKey();
  const save = useChange((values: AdjustValues) => {
    const facts = {
      invoiceId: row.id,
      direction: values.direction,
      amountMinor: parseTaka(values.amount) ?? 0,
      reason: values.reason,
    };
    return service.adjustPayable({ ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <FormDrawer<AdjustValues>
      open
      onOpenChange={onClose}
      title={t('adjust')}
      description={t('adjustBody')}
      submitLabel={t('adjustAsk')}
      schema={adjustSchema}
      values={{ direction: 'less', amount: '', reason: '' }}
      onSubmit={async (values) => {
        const made = await save.mutateAsync(values);
        toast.success(t('adjustDone', { number: made.number }));
      }}
    >
      <RadioField
        name="direction"
        label={t('directionLabel')}
        required
        columns="sm:grid-cols-2"
        options={(['less', 'more'] as const).map((value) => ({
          value,
          label: t(`directions.${value}`),
        }))}
      />
      <MoneyField name="amount" label={t('amount')} required />
      <TextAreaField name="reason" label={t('reason')} required most={500} />
    </FormDrawer>
  );
}
