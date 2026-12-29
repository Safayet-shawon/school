'use client';

import { ArrowRight, ArrowRightLeft, Microscope, PackageMinus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { stockService as service, type IssueQuery } from '@/api/services/inventory';
import type { Department, StockCostLine, StockIssue, StockTransfer } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { SelectField, TextField, TwoColumns } from '@/shared/forms/fields';
import { choice, optionalText, text, whole } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { LineFields, lineItem, most, type LineItem } from './line-fields';
import { departments, useChoices } from './names';
import { ItemName, ListCard } from './parts';
import { useAssets, useIssues, useMoves, useStockSetup } from './queries';
import { issueKeys } from './views';

/** Goods that leave the stores for a department, and goods that only change their store. */
export function IssuesPage() {
  const t = useTranslations('Inventory.issues');
  const can = useCan();
  const [open, setOpen] = useState<'issue' | 'move' | null>(null);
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
                onClick={() => setOpen('move')}
              >
                <ArrowRightLeft aria-hidden />
                {t('move')}
              </Button>
              <Button size="lg" className="max-sm:w-full" onClick={() => setOpen('issue')}>
                <PackageMinus aria-hidden />
                {t('handOut')}
              </Button>
            </>
          ) : null
        }
      />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'issues', label: t('handedOut'), content: <IssueList /> },
          { value: 'moves', label: t('moved'), content: <MoveList /> },
          { value: 'equipment', label: t('equipment'), content: <EquipmentList /> },
        ]}
      />
      {open === 'issue' ? <IssueForm onClose={() => setOpen(null)} /> : null}
      {open === 'move' ? <MoveForm onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/** Items with their number and cost, as they stand under every paper of the store. */
export function CostLines({ lines }: { lines: readonly StockCostLine[] }) {
  const format = useFormat();
  const money = useMoney();
  return (
    <ul className="mt-2 divide-y divide-line rounded-control border border-line">
      {lines.map((line) => (
        <li
          key={line.item.id}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2"
        >
          <ItemName item={line.item} />
          <span className="text-right tabular-nums">
            <span className="block font-semibold">{format.number(line.quantity)}</span>
            <span className="block text-label text-ink-secondary">{money(line.costMinor)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function IssueList() {
  const t = useTranslations('Inventory.issues');
  const words = useTranslations('Inventory.department');
  const localized = useLocalized();
  const moment = useMoment();
  const money = useMoney();
  const choices = useChoices();
  const list = useUrlList(issueKeys);
  const query = useIssues(list.query as IssueQuery);
  return (
    <ListCard<StockIssue>
      title={t('handedOut')}
      list={list}
      query={query}
      filters={[
        {
          key: 'department',
          label: t('department'),
          all: t('allDepartments'),
          options: choices.departments,
        },
      ]}
      empty={{ icon: PackageMinus, title: t('none'), body: t('noneBody') }}
      getKey={(row) => row.id}
      entry={(row) => (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="font-semibold">
              {words(row.department)} · {row.recipient}
            </h2>
            <span className="font-semibold tabular-nums">{money(row.costMinor)}</span>
          </div>
          <p className="wrap-anywhere">{row.purpose}</p>
          <p className="text-label text-ink-secondary">
            {row.number} · {localized(row.location.name)} · {moment(row.at)} · {localized(row.by)}
          </p>
          <CostLines lines={row.lines} />
        </>
      )}
    />
  );
}

function MoveList() {
  const t = useTranslations('Inventory.issues');
  const localized = useLocalized();
  const moment = useMoment();
  const list = useUrlList([]);
  const query = useMoves(list.query);
  return (
    <ListCard<StockTransfer>
      title={t('moved')}
      list={list}
      query={query}
      empty={{ icon: ArrowRightLeft, title: t('noMoves'), body: t('noMovesBody') }}
      getKey={(row) => row.id}
      entry={(row) => (
        <>
          <h2 className="flex flex-wrap items-center gap-2 font-semibold">
            {localized(row.from.name)}
            <ArrowRight className="size-4" aria-label={t('to')} />
            {localized(row.to.name)}
          </h2>
          {row.note ? <p className="wrap-anywhere">{row.note}</p> : null}
          <p className="text-label text-ink-secondary">
            {row.number} · {moment(row.at)} · {localized(row.by)}
          </p>
          <CostLines lines={row.lines} />
        </>
      )}
    />
  );
}

/** What Phase 11 will look after. Until then this only says what was handed to whom. */
function EquipmentList() {
  const t = useTranslations('Inventory.issues');
  const words = useTranslations('Inventory.department');
  const format = useFormat();
  const dates = useDates();
  const money = useMoney();
  const list = useUrlList([]);
  const query = useAssets(list.query);
  return (
    <ListCard
      title={t('equipment')}
      list={list}
      query={query}
      empty={{ icon: Microscope, title: t('noEquipment'), body: t('noEquipmentBody') }}
      getKey={(row) => row.id}
      columns={[
        {
          key: 'item',
          header: t('item'),
          role: 'lead',
          cell: (row) => <ItemName item={row.item} link />,
        },
        {
          key: 'who',
          header: t('recipient'),
          cell: (row) => `${words(row.department)}, ${row.recipient}`,
        },
        { key: 'on', header: t('on'), cell: (row) => dates.date(row.issuedOn) },
        {
          key: 'quantity',
          header: t('quantity'),
          align: 'end',
          cell: (row) => format.number(row.quantity),
        },
        { key: 'cost', header: t('cost'), align: 'end', cell: (row) => money(row.valueMinor) },
        { key: 'paper', header: t('paper'), cell: (row) => row.issue.number },
      ]}
    />
  );
}

const lines = z
  .array(z.object({ item: lineItem, quantity: whole(1, most) }))
  .check(z.minLength(1, 'nothing_chosen'));
type Line = { item: LineItem; quantity: number };
const sent = (rows: Line[]) => rows.map(({ item, quantity }) => ({ itemId: item.id, quantity }));

function useStores() {
  const setup = useStockSetup().data;
  return useNamed()(setup?.locations.filter(({ status }) => status === 'active'));
}

interface IssueValues {
  locationId: string;
  department: string;
  recipient: string;
  purpose: string;
  lines: Line[];
}
const issueSchema = z.object({
  locationId: choice(),
  department: z.enum(departments, 'required'),
  recipient: text(120),
  purpose: text(500),
  lines,
});

function IssueForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Inventory.issues');
  const choices = useChoices();
  const stores = useStores();
  const keyFor = useSubmissionKey();
  const save = useChange((values: IssueValues) => {
    const facts = {
      ...values,
      department: values.department as Department,
      lines: sent(values.lines),
    };
    return service.issue({ ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <FormDrawer<IssueValues>
      open
      onOpenChange={onClose}
      title={t('handOut')}
      description={t('handOutBody')}
      submitLabel={t('handOut')}
      schema={issueSchema}
      values={{ locationId: '', department: '', recipient: '', purpose: '', lines: [] }}
      onSubmit={async (values) => {
        const row = await save.mutateAsync(values);
        toast.success(t('handedOutDone', { number: row.number }));
      }}
    >
      <TwoColumns>
        <SelectField name="locationId" label={t('fromStore')} required options={stores} />
        <SelectField
          name="department"
          label={t('department')}
          required
          options={choices.departments}
        />
      </TwoColumns>
      <TextField name="recipient" label={t('recipient')} required />
      <TextField name="purpose" label={t('purpose')} required />
      <LineFields<Line> start={() => ({ quantity: 1 })} hint={t('linesHint')} />
    </FormDrawer>
  );
}

interface MoveValues {
  fromId: string;
  toId: string;
  note: string;
  lines: Line[];
}
const moveSchema = z
  .object({ fromId: choice(), toId: choice(), note: optionalText(500), lines })
  .check(
    z.refine((value) => !value.toId || value.fromId !== value.toId, {
      error: 'same_place',
      path: ['toId'],
    }),
  );

function MoveForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Inventory.issues');
  const stores = useStores();
  const keyFor = useSubmissionKey();
  const save = useChange((values: MoveValues) => {
    const facts = { ...values, lines: sent(values.lines) };
    return service.move({ ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <FormDrawer<MoveValues>
      open
      onOpenChange={onClose}
      title={t('move')}
      description={t('moveBody')}
      submitLabel={t('move')}
      schema={moveSchema}
      values={{ fromId: '', toId: '', note: '', lines: [] }}
      onSubmit={async (values) => {
        const row = await save.mutateAsync(values);
        toast.success(t('movedDone', { number: row.number }));
      }}
    >
      <TwoColumns>
        <SelectField name="fromId" label={t('fromStore')} required options={stores} />
        <SelectField name="toId" label={t('toStore')} required options={stores} />
      </TwoColumns>
      <TextField name="note" label={t('note')} />
      <LineFields<Line> start={() => ({ quantity: 1 })} hint={t('linesHint')} />
    </FormDrawer>
  );
}
