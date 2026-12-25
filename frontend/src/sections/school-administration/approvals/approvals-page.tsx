'use client';

import { CircleCheck, CircleX, Clock, InboxIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormat } from '@/i18n/use-format';
import { useState } from 'react';
import type { Approval, ApprovalStatus } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { Pagination } from '@/design-system/components/pagination';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/design-system/components/tabs';
import { Text } from '@/design-system/components/typography';
import { useLocalized } from '@/i18n/localized';
import { QueryView } from '@/shared/shell/query-view';
import { DecisionButtons, useDecisions } from './decision-buttons';
import { useApprovals } from './queries';

const statuses = ['pending', 'approved', 'declined'] as const satisfies readonly ApprovalStatus[];
const PAGE_SIZE = 6;

export function ApprovalsPage() {
  const t = useTranslations('Approvals');
  const [status, setStatus] = useState<ApprovalStatus>('pending');
  const [page, setPage] = useState(1);
  return (
    <>
      <Text as="h1" variant="title">
        {t('title')}
      </Text>
      <Text tone="secondary">{t('description')}</Text>
      <Tabs
        value={status}
        onValueChange={(value) => {
          setStatus(value as ApprovalStatus);
          setPage(1);
        }}
        className="mt-5"
      >
        <TabsList aria-label={t('statusTabs')}>
          {statuses.map((value) => (
            <TabsTrigger key={value} value={value}>
              {t(value)}
            </TabsTrigger>
          ))}
        </TabsList>
        {statuses.map((value) => (
          <TabsContent key={value} value={value} className="mt-5 outline-none">
            <ApprovalList status={value} page={page} onPageChange={setPage} />
          </TabsContent>
        ))}
      </Tabs>
    </>
  );
}

interface ApprovalListProps {
  status: ApprovalStatus;
  page: number;
  onPageChange: (page: number) => void;
}

function ApprovalList({ status, page, onPageChange }: ApprovalListProps) {
  const t = useTranslations('Approvals');
  const common = useTranslations('Common');
  const format = useFormat();
  const localized = useLocalized();
  const query = useApprovals({ status, page, pageSize: PAGE_SIZE });
  const { approve, decline, dialog } = useDecisions();

  const columns: Column<Approval>[] = [
    {
      key: 'request',
      header: t('request'),
      role: 'lead',
      className: 'md:w-[38%]',
      cell: (approval) => (
        <>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
            {localized(approval.title)}
            {approval.dueToday ? <Badge tone="warning">{t('dueToday')}</Badge> : null}
          </p>
          <p className="text-label text-ink-secondary">{localized(approval.detail)}</p>
          {approval.reason ? (
            <p className="text-label text-ink-muted">
              {t('reason')}: {approval.reason}
            </p>
          ) : null}
        </>
      ),
    },
    {
      key: 'kind',
      header: t('kind'),
      className: 'md:max-xl:hidden',
      cell: (approval) => t(`kind_${approval.kind}`),
    },
    { key: 'by', header: t('requestedBy'), cell: (approval) => localized(approval.requestedBy) },
    {
      key: 'at',
      header: t('requestedAt'),
      className: 'md:max-lg:hidden whitespace-nowrap',
      cell: (approval) => format.dateTime(new Date(approval.requestedAt), 'dayMonth'),
    },
    {
      key: 'decision',
      header: t('decision'),
      role: status === 'pending' ? 'action' : undefined,
      className: 'md:w-0',
      cell: (approval) =>
        status === 'pending' ? (
          <DecisionButtons approval={approval} onApprove={approve} onDecline={decline} />
        ) : (
          <StatusBadge status={status} />
        ),
    },
  ];

  return (
    <Card aria-label={t(status)}>
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(data) => (
          <>
            {data.items.length === 0 ? (
              <StateMessage
                icon={InboxIcon}
                title={status === 'pending' ? t('emptyPending') : t('emptyOther')}
                description={status === 'pending' ? t('emptyPendingBody') : undefined}
              />
            ) : (
              <DataTable
                caption={t('tableCaption')}
                columns={columns}
                rows={data.items}
                getKey={(approval) => approval.id}
              />
            )}
            <Pagination
              page={data.pageInfo.page}
              pageSize={data.pageInfo.pageSize}
              total={data.pageInfo.total}
              onPageChange={onPageChange}
              summary={(from, to, total) =>
                common('pageSummary', {
                  from: format.number(from),
                  to: format.number(to),
                  total: format.number(total),
                })
              }
              labels={{
                nav: common('pagination'),
                previous: common('previous'),
                next: common('next'),
              }}
              className="border-t border-line px-4 py-3 md:px-6"
            />
          </>
        )}
      </QueryView>
      {dialog}
    </Card>
  );
}

function StatusBadge({ status }: { status: ApprovalStatus }) {
  const t = useTranslations('Approvals');
  const { tone, icon } = {
    pending: { tone: 'info', icon: Clock },
    approved: { tone: 'success', icon: CircleCheck },
    declined: { tone: 'danger', icon: CircleX },
  }[status] as { tone: 'info' | 'success' | 'danger'; icon: typeof Clock };
  return (
    <Badge tone={tone} icon={icon}>
      {t(status)}
    </Badge>
  );
}
