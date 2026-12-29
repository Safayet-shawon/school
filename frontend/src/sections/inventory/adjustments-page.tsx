'use client';

import { ClipboardCheck, PackageX, SlidersHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { stockService as service, type DecisionQuery } from '@/api/services/inventory';
import type { StockAdjustment, StockCount, StockItem } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Dialog } from '@/design-system/components/overlay';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { parseTaka } from '@/platform/finance/money';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField } from '@/shared/finance/money-field';
import { BackLink } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import {
  NumberField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { choice, optionalText, text, whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { StatusBadge } from './badges';
import { LineFields, lineItem, maybeTaka, most, type LineItem } from './line-fields';
import { useSigned } from './movements-page';
import { useChoices } from './names';
import {
  AskedAndDecided,
  Decision,
  ItemName,
  ListCard,
  LoadingCard,
  PaperLink,
  refOf,
} from './parts';
import { useBack } from './paths';
import {
  useAdjustment,
  useAdjustments,
  useCounts,
  useInventoryKeys,
  useStockItems,
  useStockSetup,
} from './queries';
import { statusKeys } from './views';

/** Counting what is there, and correcting the books only after somebody else agreed. */
export function AdjustmentsPage() {
  const t = useTranslations('Inventory.adjustments');
  const can = useCan();
  const [open, setOpen] = useState<'count' | 'adjust' | null>(null);
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          can('inventory.manage') ? (
            <>
              <Button
                size="lg"
                variant="secondary"
                className="max-sm:w-full"
                onClick={() => setOpen('adjust')}
              >
                <PackageX aria-hidden />
                {t('report')}
              </Button>
              <Button size="lg" className="max-sm:w-full" onClick={() => setOpen('count')}>
                <ClipboardCheck aria-hidden />
                {t('count')}
              </Button>
            </>
          ) : null
        }
      />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'corrections', label: t('corrections'), content: <AdjustmentList /> },
          { value: 'counts', label: t('counts'), content: <CountList /> },
        ]}
      />
      {open === 'adjust' ? <AdjustmentForm onClose={() => setOpen(null)} /> : null}
      {open === 'count' ? <CountForm onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function AdjustmentList() {
  const t = useTranslations('Inventory.adjustments');
  const admin = useTranslations('Admin.common');
  const choices = useChoices();
  const list = useUrlList(statusKeys);
  const query = useAdjustments(list.query as DecisionQuery);
  return (
    <ListCard<StockAdjustment>
      title={t('corrections')}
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
      empty={{ icon: SlidersHorizontal, title: t('none'), body: t('noneBody') }}
      getKey={(row) => row.id}
      entry={(row) => <AdjustmentEntry row={row} />}
    />
  );
}

function AdjustmentEntry({ row, page }: { row: StockAdjustment; page?: boolean }) {
  const t = useTranslations('Inventory.adjustments');
  const localized = useLocalized();
  const signed = useSigned();
  const money = useMoney();
  const keys = useInventoryKeys();
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {page ? (
          <span className="font-semibold">{t(`kinds.${row.kind}`)}</span>
        ) : (
          <PaperLink place="adjustments" paper={row}>
            {row.number} · {t(`kinds.${row.kind}`)}
          </PaperLink>
        )}
        <StatusBadge status={row.status} />
      </div>
      <p className="wrap-anywhere">
        {localized(row.location.name)} · {row.reason}
      </p>
      <ul className="divide-y divide-line rounded-control border border-line">
        {row.lines.map((line) => (
          <li
            key={line.item.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2"
          >
            <ItemName item={line.item} />
            <span className="text-right tabular-nums">
              <span className="block font-semibold">{signed(line.quantity)}</span>
              <span className="block text-label text-ink-secondary">
                {line.valueMinor !== null
                  ? money(line.valueMinor)
                  : line.unitCostMinor !== null
                    ? t('each', { amount: money(line.unitCostMinor) })
                    : t('costLater')}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <AskedAndDecided row={row} />
      <div className="flex flex-wrap gap-2 empty:hidden">
        <Decision
          row={row}
          waits={row.status === 'requested'}
          open={row.mayDecide}
          body={t('approveBody')}
          send={(body) => service.decideAdjustment(row.id, body)}
          record={keys.one('adjustments', row.id)}
        />
      </div>
    </div>
  );
}

export function AdjustmentPage({ adjustmentId }: { adjustmentId: string }) {
  const t = useTranslations('Inventory.adjustments');
  const back = useBack('adjustments');
  const query = useAdjustment(adjustmentId);
  return (
    <>
      <BackLink href={back}>{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard />}>
        {(row) => (
          <>
            <PageHeader title={t('oneTitle', { number: row.number })} />
            <Card className="px-4 py-4 md:px-6">
              <AdjustmentEntry row={row} page />
            </Card>
          </>
        )}
      </QueryView>
    </>
  );
}

function CountList() {
  const t = useTranslations('Inventory.adjustments');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const list = useUrlList([]);
  const query = useCounts(list.query);
  return (
    <ListCard<StockCount>
      title={t('counts')}
      list={list}
      query={query}
      empty={{ icon: ClipboardCheck, title: t('noCounts'), body: t('noCountsBody') }}
      getKey={(row) => row.id}
      entry={(row) => {
        const wrong = row.lines.filter((line) => line.counted !== line.expected);
        return (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">
                {row.number} · {localized(row.location.name)}
              </h2>
              <Badge tone={wrong.length > 0 ? 'warning' : 'success'}>
                {wrong.length > 0 ? t('different', { count: wrong.length }) : t('allRight')}
              </Badge>
            </div>
            <p className="text-label text-ink-secondary">
              {moment(row.at)} · {localized(row.by)}
              {row.note ? ` · ${row.note}` : ''}
            </p>
            <ul className="mt-2 divide-y divide-line rounded-control border border-line">
              {row.lines.map((line) => (
                <li
                  key={line.item.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 px-3 py-2"
                >
                  <ItemName item={line.item} />
                  <span className="tabular-nums">
                    {t('countedOf', {
                      counted: format.number(line.counted),
                      expected: format.number(line.expected),
                    })}
                  </span>
                </li>
              ))}
            </ul>
            {row.adjustment ? (
              <p className="mt-2 text-label">
                {t('leadsTo')} <PaperLink place="adjustments" paper={row.adjustment} />
              </p>
            ) : null}
          </>
        );
      }}
    />
  );
}

interface AdjustmentValues {
  kind: 'damage' | 'correction';
  locationId: string;
  reason: string;
  lines: { item: LineItem; quantity: number; way: 'less' | 'more'; cost: string }[];
}
const adjustmentSchema = z.object({
  kind: z.enum(['damage', 'correction']),
  locationId: choice(),
  reason: text(500),
  lines: z
    .array(
      z.object({
        item: lineItem,
        quantity: whole(1, most),
        way: z.enum(['less', 'more']),
        cost: maybeTaka(),
      }),
    )
    .check(z.minLength(1, 'nothing_chosen')),
});

function AdjustmentForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Inventory.adjustments');
  const named = useNamed();
  const setup = useStockSetup().data;
  const keyFor = useSubmissionKey();
  const save = useChange((values: AdjustmentValues) => {
    const facts = {
      kind: values.kind,
      locationId: values.locationId,
      reason: values.reason,
      lines: values.lines.map(({ item, quantity, way, cost }) => {
        const more = values.kind === 'correction' && way === 'more';
        return {
          itemId: item.id,
          quantity: more ? quantity : -quantity,
          unitCostMinor: more && cost.trim() ? parseTaka(cost) : null,
        };
      }),
    };
    return service.adjust({ ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <FormDrawer<AdjustmentValues>
      open
      onOpenChange={onClose}
      title={t('report')}
      description={t('reportBody')}
      submitLabel={t('ask')}
      schema={adjustmentSchema}
      values={{ kind: 'damage', locationId: '', reason: '', lines: [] }}
      onSubmit={async (values) => {
        const row = await save.mutateAsync(values);
        toast.success(t('asked', { number: row.number }));
      }}
    >
      <RadioField
        name="kind"
        label={t('kind')}
        required
        columns="sm:grid-cols-2"
        options={(['damage', 'correction'] as const).map((value) => ({
          value,
          label: t(`kinds.${value}`),
          hint: t(`kindHints.${value}`),
        }))}
      />
      <SelectField
        name="locationId"
        label={t('store')}
        required
        options={named(setup?.locations.filter(({ status }) => status === 'active'))}
      />
      <TextAreaField name="reason" label={t('reason')} required most={500} />
      <LineFields<AdjustmentValues['lines'][number]>
        start={() => ({ quantity: 1, way: 'less', cost: '' })}
      >
        {(index) => <AdjustmentLine index={index} />}
      </LineFields>
    </FormDrawer>
  );
}

/** Damaged goods only ever go away. A correction can go both ways, and what is found has a cost. */
function AdjustmentLine({ index }: { index: number }) {
  const t = useTranslations('Inventory.adjustments');
  const lines = useTranslations('Inventory.lines');
  const { control } = useFormContext<AdjustmentValues>();
  const [kind, way] = useWatch({ control, name: ['kind', `lines.${index}.way`] });
  const correcting = kind === 'correction';
  return (
    <div className="grid gap-3">
      {correcting ? (
        <RadioField
          name={`lines.${index}.way`}
          label={t('way')}
          required
          columns="sm:grid-cols-2"
          options={(['less', 'more'] as const).map((value) => ({ value, label: t(value) }))}
        />
      ) : null}
      <TwoColumns>
        <NumberField name={`lines.${index}.quantity`} label={lines('quantity')} min={1} />
        {correcting && way === 'more' ? (
          <MoneyField name={`lines.${index}.cost`} label={t('unitCost')} hint={t('unitCostHint')} />
        ) : null}
      </TwoColumns>
    </div>
  );
}

interface CountValues {
  note: string;
  lines: { itemId: string; expected: number; counted: string }[];
}
const countSchema = z.object({
  note: optionalText(500),
  lines: z.array(
    z.object({
      itemId: z.string(),
      expected: z.number(),
      counted: z
        .string()
        .check(z.refine((value) => !value || (/^\d+$/.test(value) && +value <= most), 'number')),
    }),
  ),
});

/** The store first, because the sheet to count from is the list of what should be there. */
function CountForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Inventory.adjustments');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const setup = useStockSetup().data;
  const [locationId, setLocationId] = useState<string>();
  const query = useStockItems(
    { locationId, status: 'active', page: 1, pageSize: 100 },
    Boolean(locationId),
  );
  if (locationId && query.data && !query.isPlaceholderData) {
    const { items, pageInfo } = query.data;
    return (
      <CountSheet
        locationId={locationId}
        items={items}
        more={pageInfo.total - items.length}
        onClose={onClose}
      />
    );
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t('chooseStore')}
      description={t('chooseStoreBody')}
      closeLabel={common('close')}
    >
      {locationId ? (
        <SkeletonRows rows={2} label={common('loading')} />
      ) : (
        <div className="grid gap-2">
          {setup?.locations
            .filter(({ status }) => status === 'active')
            .map((row) => (
              <Button key={row.id} variant="secondary" onClick={() => setLocationId(row.id)}>
                {localized(row.name)}
              </Button>
            ))}
        </div>
      )}
    </Dialog>
  );
}

function CountSheet({
  locationId,
  items,
  more,
  onClose,
}: {
  locationId: string;
  items: readonly StockItem[];
  /** Items that do not fit on this sheet. */
  more: number;
  onClose: () => void;
}) {
  const t = useTranslations('Inventory.adjustments');
  const localized = useLocalized();
  const format = useFormat();
  const keyFor = useSubmissionKey();
  const save = useChange((values: CountValues) => {
    const facts = {
      locationId,
      note: values.note,
      lines: values.lines
        .filter(({ counted }) => counted !== '')
        .map((line) => ({
          itemId: line.itemId,
          expected: line.expected,
          counted: Number(line.counted),
        })),
    };
    return service.count({ ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <FormDrawer<CountValues>
      open
      onOpenChange={onClose}
      title={t('count')}
      description={t('countBody')}
      submitLabel={t('finishCount')}
      schema={countSchema}
      values={{
        note: '',
        lines: items.map((item) => ({ itemId: item.id, expected: item.onHand, counted: '' })),
      }}
      onSubmit={async (values) => {
        const row = await save.mutateAsync(values);
        toast.success(
          row.adjustment
            ? t('countedDifferent', { number: row.adjustment.number })
            : t('countedRight'),
        );
      }}
    >
      {more > 0 ? <Alert tone="info" title={t('moreItems', { count: more })} /> : null}
      <ul className="grid gap-3">
        {items.map((item, index) => (
          <li
            key={item.id}
            className="grid items-end gap-3 rounded-control border border-line p-3 sm:grid-cols-[minmax(0,1fr)_9rem]"
          >
            <div>
              <ItemName item={refOf(item)} />
              <p className="text-label text-ink-secondary">
                {t('should', { count: format.number(item.onHand) })}
              </p>
            </div>
            <TextField
              name={`lines.${index}.counted`}
              label={
                <>
                  {t('counted')}
                  <span className="sr-only">: {localized(item.name)}</span>
                </>
              }
              inputMode="numeric"
            />
          </li>
        ))}
      </ul>
      <TextAreaField name="note" label={t('note')} most={500} />
    </FormDrawer>
  );
}
