'use client';

import { BellOff, CircleCheck, CircleSlash, CircleX, RotateCcw, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { communicationsService as service } from '@/api/services/communications';
import type { DeliveryQuery } from '@/api/services/communications';
import type { CommunicationDelivery } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { deliveryKeys } from '../views';
import { HubTabs, SimulatedNote } from './parts';
import { useDeliveries } from './queries';

const looks = {
  delivered: ['success', CircleCheck],
  failed: ['danger', CircleX],
  off: ['neutral', BellOff],
  stopped: ['warning', CircleSlash],
} as const;
const statuses = ['delivered', 'failed', 'off', 'stopped'] as const;
const channels = ['sms', 'email', 'push'] as const;
const sources = ['notice', 'guardian_report'] as const;

/** Every simulated message, for notices and for the approved reports to guardians. */
export function HistoryPage() {
  const t = useTranslations('Leadership');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const list = useUrlList(deliveryKeys);
  const query = useDeliveries(list.query as DeliveryQuery);
  const columns: Column<CommunicationDelivery>[] = [
    {
      key: 'recipient',
      header: t('deliveries.recipient'),
      role: 'lead',
      cell: (row) => <span className="font-semibold">{localized(row.recipient)}</span>,
    },
    {
      key: 'title',
      header: t('deliveries.about'),
      cell: (row) => (
        <span className="wrap-anywhere">
          {localized(row.title)}
          <span className="block text-caption text-ink-muted">
            {t(`deliveries.source_${row.source}`)}
          </span>
        </span>
      ),
    },
    {
      key: 'channel',
      header: t('deliveries.channel'),
      cell: (row) => t(`hub.channel_${row.channel}`),
    },
    {
      key: 'status',
      header: t('deliveries.status'),
      cell: (row) => {
        const [tone, icon] = looks[row.status];
        return (
          <span>
            <Badge tone={tone} icon={icon}>
              {t(`deliveries.status_${row.status}`)}
            </Badge>
            {row.attempts > 1 ? (
              <span className="block text-caption text-ink-muted">
                {t('deliveries.attempts', { count: row.attempts })}
              </span>
            ) : null}
          </span>
        );
      },
    },
    { key: 'at', header: t('deliveries.at'), cell: (row) => moment(row.at) },
    {
      key: 'retry',
      header: t('deliveries.retry'),
      role: 'action',
      cell: (row) => (row.mayRetry ? <Retry rows={[row]} name={localized(row.recipient)} /> : null),
    },
  ];
  return (
    <>
      <PageHeader title={t('deliveries.title')} description={t('deliveries.intro')} />
      <HubTabs current="history" />
      <SimulatedNote />
      <Card aria-label={t('deliveries.title')}>
        <ListToolbar
          search={{
            value: list.search,
            onChange: list.setSearch,
            label: t('deliveries.search'),
          }}
          filters={[
            {
              key: 'status',
              label: t('deliveries.status'),
              all: t('deliveries.allStatuses'),
              options: statuses.map((value) => ({
                value,
                label: t(`deliveries.status_${value}`),
              })),
            },
            {
              key: 'channel',
              label: t('deliveries.channel'),
              all: t('deliveries.allChannels'),
              options: channels.map((value) => ({ value, label: t(`hub.channel_${value}`) })),
            },
            {
              key: 'source',
              label: t('deliveries.source'),
              all: t('deliveries.allSources'),
              options: sources.map((value) => ({
                value,
                label: t(`deliveries.source_${value}`),
              })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {({ items, pageInfo, totals }) => {
            const again = items.filter((row) => row.mayRetry);
            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-label">
                    {statuses.map((status) => (
                      <li key={status}>
                        {t(`deliveries.status_${status}`)}:{' '}
                        <span className="font-semibold">{format.number(totals[status])}</span>
                      </li>
                    ))}
                  </ul>
                  {again.length > 1 ? <Retry rows={again} /> : null}
                </div>
                {items.length === 0 ? (
                  <EmptyList
                    filtered={list.filtered}
                    onClear={list.clear}
                    icon={Send}
                    title={t('deliveries.none')}
                    description={t('deliveries.noneBody')}
                  />
                ) : (
                  <div
                    aria-busy={query.isPlaceholderData}
                    className="border-t border-line aria-busy:opacity-60"
                  >
                    <DataTable
                      caption={t('deliveries.title')}
                      columns={columns}
                      rows={items}
                      getKey={(row) => row.id}
                    />
                    <ListPagination pageInfo={pageInfo} onPageChange={list.setPage} />
                  </div>
                )}
              </>
            );
          }}
        </QueryView>
      </Card>
    </>
  );
}

/** Tries again. Whoever lost the right to read it in the meantime gets nothing. */
function Retry({ rows, name }: { rows: CommunicationDelivery[]; name?: string }) {
  const t = useTranslations('Leadership.deliveries');
  const refusal = useRefusal('Leadership.errors');
  const keyFor = useSubmissionKey();
  const send = useChange(() => {
    const deliveryIds = rows.map(({ id }) => id);
    const facts = rows.map(({ id, attempts }) => [id, attempts]);
    return service.retry({ submissionKey: keyFor(facts), deliveryIds });
  });
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={send.isPending}
      onClick={() =>
        send.mutate(undefined, {
          onSuccess: (result) => {
            const words = t('retried', result);
            if (result.delivered === rows.length) toast.success(words);
            else toast.info(words);
          },
          onError: (error) => toast.error(refusal(error) ?? ''),
        })
      }
    >
      <RotateCcw aria-hidden />
      {name ? t('retry') : t('retryAll', { count: rows.length })}
      {name ? <span className="sr-only">: {name}</span> : null}
    </Button>
  );
}
