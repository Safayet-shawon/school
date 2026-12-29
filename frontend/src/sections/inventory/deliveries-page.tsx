'use client';

import { PackageCheck, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import {
  procurementService as service,
  type DecisionQuery,
  type DeliveryQuery,
} from '@/api/services/inventory';
import type { Delivery, PurchaseReturn } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { NumberField, TextAreaField } from '@/shared/forms/fields';
import { text, whole } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useUrlList } from '@/shared/records/use-url-list';
import { StatusBadge } from './badges';
import { most } from './line-fields';
import { useChoices } from './names';
import { AskedAndDecided, Decision, ItemName, ListCard, PaperLink, sendLines } from './parts';
import { useBack } from './paths';
import { useDeliveries, usePurchaseReturns } from './queries';
import { deliveryKeys, statusKeys } from './views';

export function DeliveriesPage() {
  const t = useTranslations('Inventory.deliveries');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'received', label: t('received'), content: <DeliveryList /> },
          { value: 'returns', label: t('sentBack'), content: <PurchaseReturnList /> },
        ]}
      />
    </>
  );
}

/** For whoever decides, without the rest of the store's work. */
export function PurchaseReturnsPage() {
  const t = useTranslations('Inventory.deliveries');
  return (
    <>
      <BackLink href={useBack('returns')}>{t('backToWaiting')}</BackLink>
      <PageHeader title={t('sentBack')} description={t('sentBackBody')} />
      <PurchaseReturnList />
    </>
  );
}

/** Every delivery, or the ones of one order. */
export function DeliveryList({ orderId }: { orderId?: string }) {
  const t = useTranslations('Inventory.deliveries');
  const list = useUrlList(orderId ? [] : deliveryKeys);
  const query = useDeliveries({
    ...(list.query as DeliveryQuery),
    ...(orderId ? { orderId } : {}),
  });
  const [returning, setReturning] = useState<Delivery | null>(null);
  return (
    <>
      <ListCard<Delivery>
        title={t('received')}
        list={list}
        query={query}
        search={orderId ? undefined : t('search')}
        empty={{ icon: PackageCheck, title: t('none'), body: t('noneBody') }}
        getKey={(row) => row.id}
        entry={(row) => (
          <DeliveryEntry row={row} order={!orderId} onReturn={() => setReturning(row)} />
        )}
      />
      {returning ? <ReturnForm row={returning} onClose={() => setReturning(null)} /> : null}
    </>
  );
}

function DeliveryEntry({
  row,
  order,
  onReturn,
}: {
  row: Delivery;
  order: boolean;
  onReturn: () => void;
}) {
  const t = useTranslations('Inventory.deliveries');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const can = useCan();
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h3 className="font-semibold">
            {row.number} · {localized(row.supplier.name)}
          </h3>
          <p className="text-label text-ink-secondary">
            {dates.date(row.on)} · {t('paper', { number: row.deliveryNote })} ·{' '}
            {localized(row.location.name)} · {localized(row.by)}
          </p>
          {order ? <PaperLink place="orders" paper={row.order} /> : null}
        </div>
        {can('procurement.receive') && row.lines.some((line) => line.returnable > 0) ? (
          <Button size="sm" variant="secondary" onClick={onReturn}>
            <Undo2 aria-hidden />
            {t('sendBack')}
            <span className="sr-only">: {row.number}</span>
          </Button>
        ) : null}
      </div>
      <ul className="mt-2 divide-y divide-line rounded-control border border-line">
        {row.lines.map((line) => (
          <li
            key={line.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2"
          >
            <ItemName item={line.item} link />
            <span className="tabular-nums sm:text-right">
              <span className="block font-semibold text-success">
                {t('accepted', { count: format.number(line.accepted) })}
              </span>
              {line.rejected > 0 ? (
                <span className="block text-label text-danger">
                  {t('rejected', { count: format.number(line.rejected) })}
                </span>
              ) : null}
              {line.damaged > 0 ? (
                <span className="block text-label text-danger">
                  {t('damaged', { count: format.number(line.damaged) })}
                </span>
              ) : null}
              {line.returned > 0 ? (
                <span className="block text-label text-ink-secondary">
                  {t('returned', { count: format.number(line.returned) })}
                </span>
              ) : null}
            </span>
            {line.reason ? <p className="w-full text-label wrap-anywhere">{line.reason}</p> : null}
          </li>
        ))}
      </ul>
      {row.note ? <p className="mt-2 text-label wrap-anywhere">{row.note}</p> : null}
    </>
  );
}

function PurchaseReturnList() {
  const t = useTranslations('Inventory.deliveries');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  const choices = useChoices();
  const list = useUrlList(statusKeys);
  const query = usePurchaseReturns(list.query as DecisionQuery);
  return (
    <ListCard<PurchaseReturn>
      title={t('sentBack')}
      list={list}
      query={query}
      filters={[
        {
          key: 'status',
          label: admin('status'),
          all: admin('allStatuses'),
          options: choices.status(['requested', 'approved', 'rejected']),
        },
      ]}
      empty={{ icon: Undo2, title: t('noReturns'), body: t('noReturnsBody') }}
      getKey={(row) => row.id}
      entry={(row) => (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">
              {row.number} · {localized(row.supplier.name)}
            </h2>
            <StatusBadge status={row.status} />
          </div>
          <p className="wrap-anywhere">{row.reason}</p>
          <ul className="divide-y divide-line rounded-control border border-line">
            {row.lines.map((line) => (
              <li
                key={line.item.id}
                className="flex flex-wrap items-center justify-between gap-x-4 px-3 py-2"
              >
                <ItemName item={line.item} />
                <span className="text-right tabular-nums">
                  <span className="block font-semibold">{format.number(line.quantity)}</span>
                  {line.valueMinor === null ? null : (
                    <span className="block text-label text-ink-secondary">
                      {money(line.valueMinor)}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          {row.creditMinor === null ? null : (
            <p className="font-semibold">{t('credit', { amount: money(row.creditMinor) })}</p>
          )}
          <p className="text-label text-ink-secondary">
            {t('ofDelivery', { number: row.delivery.number, store: localized(row.location.name) })}
          </p>
          <AskedAndDecided row={row} />
          <div className="flex flex-wrap gap-2 empty:hidden">
            <Decision
              row={row}
              waits={row.status === 'requested'}
              open={row.mayDecide}
              body={t('approveBody')}
              send={(body) => service.decideReturn(row.id, body)}
            />
          </div>
        </div>
      )}
    />
  );
}

interface ReturnValues {
  reason: string;
  lines: { id: string; quantity: number }[];
}
const returnSchema = z.object({
  reason: text(500),
  lines: z.array(z.object({ id: z.string(), quantity: whole(0, most) })),
});

function ReturnForm({ row, onClose }: { row: Delivery; onClose: () => void }) {
  const t = useTranslations('Inventory.deliveries');
  const lines = useTranslations('Inventory.lines');
  const format = useFormat();
  const keyFor = useSubmissionKey();
  const open = row.lines.filter((line) => line.returnable > 0);
  const save = useChange((values: ReturnValues) => {
    const places = values.lines.flatMap(({ quantity }, index) => (quantity > 0 ? [index] : []));
    const facts = {
      deliveryId: row.id,
      reason: values.reason,
      lines: places.map((index) => ({
        deliveryLineId: values.lines[index]!.id,
        quantity: values.lines[index]!.quantity,
      })),
    };
    return sendLines(places, () => service.sendBack({ ...facts, submissionKey: keyFor(facts) }));
  });
  return (
    <FormDrawer<ReturnValues>
      open
      onOpenChange={onClose}
      title={t('sendBack')}
      description={t('sendBackBody')}
      submitLabel={t('askReturn')}
      schema={returnSchema}
      values={{ reason: '', lines: open.map((line) => ({ id: line.id, quantity: 0 })) }}
      onSubmit={async (values) => {
        const made = await save.mutateAsync(values);
        toast.success(t('asked', { number: made.number }));
      }}
    >
      <ul className="grid gap-3">
        {open.map((line, index) => (
          <li key={line.id} className="grid gap-3 rounded-control border border-line p-3">
            <div>
              <ItemName item={line.item} />
              <p className="text-label">
                {t('returnable', { count: format.number(line.returnable) })}
              </p>
            </div>
            <NumberField name={`lines.${index}.quantity`} label={lines('quantity')} min={0} />
          </li>
        ))}
      </ul>
      <TextAreaField name="reason" label={t('reason')} required most={500} />
    </FormDrawer>
  );
}
