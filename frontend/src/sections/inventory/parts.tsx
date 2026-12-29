'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { Check, X, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';
import { ApiProblem, toProblem } from '@/api/problem';
import type { FinanceDecision, ItemRef, PageInfo, ProcurementEvent, StockItem } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { MoneyStep } from '@/shared/finance/parts';
import {
  EmptyList,
  ListPagination,
  ListToolbar,
  type ListFilterDefinition,
} from '@/shared/records/list-tools';
import { useMoment } from '@/shared/records/use-moment';
import type { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { usePaths, type Place } from './paths';

export function LoadingCard({ rows = 6 }: { rows?: number }) {
  const common = useTranslations('Common');
  return (
    <Card>
      <SkeletonRows rows={rows} label={common('loading')} />
    </Card>
  );
}

/** A number that opens its paper, or plain text where this workspace has no such page. */
export function PaperLink({
  place,
  paper,
  children,
}: {
  place: Place;
  paper: { id: string; number?: string };
  children?: ReactNode;
}) {
  const href = usePaths()(place, paper.id);
  const label = children ?? paper.number;
  return href ? (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline md:min-h-0"
    >
      {label}
    </Link>
  ) : (
    <span className="font-semibold">{label}</span>
  );
}

/** What a paper keeps of an item, taken from its full record. */
export const refOf = ({ id, sku, name, unit }: StockItem): ItemRef => ({
  id,
  sku,
  name,
  unit: unit.name,
});

/** The name with its code and unit, because a number alone does not say of what. */
export function ItemName({ item, link }: { item: ItemRef; link?: boolean }) {
  const localized = useLocalized();
  const name = localized(item.name);
  return (
    <span className="block min-w-0">
      {link ? (
        <PaperLink place="items" paper={item}>
          {name}
        </PaperLink>
      ) : (
        <span className="block font-semibold">{name}</span>
      )}
      <span className="block text-label text-ink-secondary">
        {item.sku} · {localized(item.unit)}
      </span>
    </span>
  );
}

/** One step with goods: it says what will happen, asks once more, and reports back. */
export function Step<T>(props: Omit<ComponentProps<typeof MoneyStep<T>>, 'errors'>) {
  return <MoneyStep errors="Inventory.errors" {...props} />;
}

interface DecisionProps {
  row: { id: string; version: number; number: string; own: boolean };
  /** Whether this person may decide now. */
  open: boolean;
  /** Whether it waits for anybody at all. */
  waits: boolean;
  /** What follows when it is approved. */
  body: string;
  send: (body: FinanceDecision) => Promise<unknown>;
  record?: ComponentProps<typeof MoneyStep>['record'];
}

/** Approve or refuse. The own request waits for somebody else, and the page says so. */
export function Decision({ row, open, waits, body, send, record }: DecisionProps) {
  const t = useTranslations('Inventory.decision');
  if (!waits) return null;
  if (!open) {
    return <p className="text-label text-ink-secondary">{t(row.own ? 'own' : 'waits')}</p>;
  }
  const step = (decision: 'approved' | 'rejected') => (note: string, submissionKey: string) =>
    send({ version: row.version, submissionKey, decision, note });
  return (
    <>
      <Step
        label={t('approve')}
        about={row.number}
        icon={<Check aria-hidden />}
        title={t('approveTitle', { number: row.number })}
        description={body}
        reason="optional"
        facts={[row.id, row.version, 'approved']}
        send={step('approved')}
        record={record}
        done={t('approved', { number: row.number })}
      />
      <Step
        label={t('reject')}
        about={row.number}
        icon={<X aria-hidden />}
        variant="secondary"
        title={t('rejectTitle', { number: row.number })}
        description={t('rejectBody')}
        reason="required"
        facts={[row.id, row.version, 'rejected']}
        send={step('rejected')}
        record={record}
        done={t('rejected', { number: row.number })}
      />
    </>
  );
}

/** Who asked, who decided and why. The same two lines on every request. */
export function AskedAndDecided({
  row,
}: {
  row: {
    requestedBy: { en: string; bn: string };
    requestedAt: string;
    decidedBy: { en: string; bn: string } | null;
    decidedAt: string | null;
    decisionNote: string;
  };
}) {
  const t = useTranslations('Inventory.decision');
  const localized = useLocalized();
  const moment = useMoment();
  return (
    <div className="text-label text-ink-secondary">
      <p>{t('askedBy', { name: localized(row.requestedBy), when: moment(row.requestedAt) })}</p>
      {row.decidedBy && row.decidedAt ? (
        <p>
          {t('decidedBy', { name: localized(row.decidedBy), when: moment(row.decidedAt) })}
          {row.decisionNote ? ` · ${row.decisionNote}` : ''}
        </p>
      ) : null}
    </div>
  );
}

export interface Moment {
  key: string;
  title: ReactNode;
  at: string;
  detail?: ReactNode;
  tone?: 'success' | 'danger';
}

/** What happened, one after the other, on a line. */
export function Timeline({ moments, label }: { moments: readonly Moment[]; label: string }) {
  const moment = useMoment();
  return (
    <ol aria-label={label} className="px-4 pb-5 md:px-6">
      {moments.map((row, index) => (
        <li key={row.key} className="relative flex gap-3 pb-4 last:pb-0">
          {index < moments.length - 1 ? (
            <span className="absolute top-4 bottom-0 left-[5px] w-0.5 bg-line" aria-hidden />
          ) : null}
          <span
            className={cn(
              'mt-1.5 size-3 shrink-0 rounded-full bg-primary',
              row.tone === 'success' && 'bg-success',
              row.tone === 'danger' && 'bg-danger',
            )}
            aria-hidden
          />
          <div className="min-w-0">
            <div className="font-semibold">{row.title}</div>
            <p className="text-label text-ink-secondary">{moment(row.at)}</p>
            {row.detail ? <div className="text-label wrap-anywhere">{row.detail}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function PaperHistory({ history }: { history: readonly ProcurementEvent[] }) {
  const t = useTranslations('Inventory.history');
  const localized = useLocalized();
  return (
    <Timeline
      label={t('title')}
      moments={history.map((event, index) => ({
        key: String(index),
        title: t(event.action),
        at: event.at,
        detail: (
          <>
            {localized(event.by)}
            {event.note ? ` · ${event.note}` : ''}
          </>
        ),
        tone:
          event.action === 'approved'
            ? 'success'
            : event.action === 'rejected' || event.action === 'cancelled'
              ? 'danger'
              : undefined,
      }))}
    />
  );
}

const stages = ['request', 'quotations', 'order', 'goods', 'invoice', 'payment'] as const;

/** Where a purchase stands, so that everybody sees what comes next. */
export function Trail({ now }: { now: (typeof stages)[number] }) {
  const t = useTranslations('Inventory.trail');
  const at = stages.indexOf(now);
  return (
    <ol aria-label={t('title')} className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-6 print:hidden">
      {stages.map((stage, index) => (
        <li
          key={stage}
          aria-current={index === at ? 'step' : undefined}
          className={cn(
            'border-t-4 border-line pt-1.5 text-label text-ink-secondary',
            index < at && 'border-success',
            index === at && 'border-primary font-semibold text-ink',
          )}
        >
          {t(stage)}
          {index < at ? <span className="sr-only"> ({t('done')})</span> : null}
        </li>
      ))}
    </ol>
  );
}

interface ListCardProps<Row> {
  title: string;
  list: ReturnType<typeof useUrlList>;
  query: UseQueryResult<{ items: Row[]; pageInfo: PageInfo }>;
  search?: string;
  filters?: readonly ListFilterDefinition[];
  empty: { icon: LucideIcon; title: string; body: string; action?: ReactNode };
  columns?: readonly Column<Row>[];
  getKey: (row: Row) => string;
  /** For records that read better as an entry of their own than as one line of a table. */
  entry?: (row: Row) => ReactNode;
  above?: ReactNode;
  tools?: ReactNode;
}

/** Search, filters, rows and pages. Every list of this area works the same way. */
export function ListCard<Row>({
  title,
  list,
  query,
  search,
  filters,
  empty,
  columns = [],
  getKey,
  entry,
  above,
  tools,
}: ListCardProps<Row>) {
  const common = useTranslations('Common');
  return (
    <Card>
      {search || filters || tools ? (
        <ListToolbar
          search={
            search ? { value: list.search, onChange: list.setSearch, label: search } : undefined
          }
          filters={filters}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        >
          {tools}
        </ListToolbar>
      ) : null}
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={empty.icon}
              title={empty.title}
              description={empty.body}
              action={empty.action}
            />
          ) : (
            <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
              {above}
              {entry ? (
                <ul className="divide-y divide-line">
                  {data.items.map((row) => (
                    <li key={getKey(row)} className="px-4 py-4 md:px-6">
                      {entry(row)}
                    </li>
                  ))}
                </ul>
              ) : (
                <DataTable caption={title} columns={columns} rows={data.items} getKey={getKey} />
              )}
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </div>
          )
        }
      </QueryView>
    </Card>
  );
}

/**
 * A form shows every line of a paper but sends only the ones somebody filled in. A refusal that
 * names the second line that was sent then has to find its place in the form again.
 */
export async function sendLines<T>(places: readonly number[], send: () => Promise<T>): Promise<T> {
  try {
    return await send();
  } catch (error) {
    const { status, code, message, fields } = toProblem(error);
    throw new ApiProblem({
      status,
      code,
      title: message,
      fields: Object.fromEntries(
        Object.entries(fields).map(([field, reason]) => [
          field.replace(/^lines\.(\d+)/, (_, at: string) => `lines.${places[Number(at)] ?? at}`),
          reason,
        ]),
      ),
    });
  }
}
