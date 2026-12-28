'use client';

import { BellRing, CircleCheck, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { financeService as service } from '@/api/services/finance';
import type { DuesRow, Reminder } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Checkbox } from '@/design-system/components/choice';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyStep, StudentLine } from '@/shared/finance/parts';
import { useDues, useFinanceOptions, useReminders } from '@/shared/finance/queries';
import { duesKeys, duesQueryOf, reminderQueryOf } from '@/shared/finance/query';
import { useMoney } from '@/shared/finance/use-money';
import { useScopeFilters } from '@/shared/finance/use-scope-filters';
import { useDates } from '@/shared/forms/use-dates';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { ExportButton } from './export-button';
import { TotalsLine } from './totals-line';

export function DuesPage() {
  const t = useTranslations('Finance.dues');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'dues', label: t('dues'), content: <DuesList /> },
          { value: 'reminders', label: t('reminders'), content: <ReminderList /> },
        ]}
      />
    </>
  );
}

function DuesList() {
  const t = useTranslations('Finance.dues');
  const words = useTranslations('Finance');
  const common = useTranslations('Common');
  const format = useFormat();
  const dates = useDates();
  const moment = useMoment();
  const money = useMoney();
  const can = useCan();
  const refusal = useRefusal('Finance.errors');
  const keyFor = useSubmissionKey();
  const list = useUrlList(duesKeys);
  const query = useDues(duesQueryOf(list.query));
  const scope = useScopeFilters(useFinanceOptions().data, list.values);
  const [chosen, setChosen] = useState<string[]>([]);
  const queue = useChange((studentIds: string[]) =>
    service.queueReminders({ studentIds, submissionKey: keyFor([studentIds, 'queue']) }),
  );
  const remind = can('finance.bill');
  const columns: Column<DuesRow>[] = [
    {
      key: 'student',
      header: words('common.student'),
      role: 'lead',
      cell: (row) => (
        <StudentLine student={row.student} href={`/finance/students/${row.student.id}`} />
      ),
    },
    {
      key: 'invoices',
      header: t('invoices'),
      align: 'end',
      cell: (row) => format.number(row.invoices),
    },
    { key: 'since', header: t('since'), cell: (row) => dates.date(row.oldestDueOn) },
    { key: 'due', header: t('due'), align: 'end', cell: (row) => money(row.dueMinor) },
    {
      key: 'overdue',
      header: t('overdue'),
      align: 'end',
      cell: (row) =>
        row.overdueMinor > 0 ? (
          <span className="font-semibold text-danger">{money(row.overdueMinor)}</span>
        ) : (
          money(0)
        ),
    },
    {
      key: 'reminder',
      header: t('lastReminder'),
      cell: (row) =>
        row.queued ? (
          <Badge tone="warning">{t('queued')}</Badge>
        ) : row.lastReminderAt ? (
          moment(row.lastReminderAt)
        ) : row.guardians === 0 ? (
          t('noGuardian')
        ) : (
          t('never')
        ),
    },
    ...(remind
      ? [
          {
            key: 'choose',
            header: t('choose'),
            role: 'action' as const,
            cell: (row: DuesRow) => (
              <Checkbox
                label={
                  <>
                    <span className="md:sr-only">{t('remind')}</span>
                    <span className="sr-only">: {row.student.institutionalId}</span>
                  </>
                }
                disabled={row.queued || row.guardians === 0}
                checked={chosen.includes(row.student.id)}
                onCheckedChange={(checked) =>
                  setChosen((now) =>
                    checked === true
                      ? [...now, row.student.id]
                      : now.filter((id) => id !== row.student.id),
                  )
                }
              />
            ),
          },
        ]
      : []),
  ];
  return (
    <Card>
      <ListToolbar
        search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
        filters={[
          {
            key: 'overdue',
            label: t('which'),
            all: t('allDues'),
            options: [{ value: 'true', label: t('onlyOverdue') }],
          },
          ...scope,
        ]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      >
        <ExportButton report="dues" query={list.query} />
        {remind ? (
          <Button
            disabled={chosen.length === 0}
            loading={queue.isPending}
            onClick={() =>
              queue.mutate(chosen, {
                onSuccess: ({ count }) => {
                  setChosen([]);
                  toast.success(t('queuedDone', { count }));
                },
                onError: (error) => toast.error(refusal(error) ?? ''),
              })
            }
          >
            <BellRing aria-hidden />
            {t('queue', { count: chosen.length })}
          </Button>
        ) : null}
      </ListToolbar>
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={CircleCheck}
              title={t('none')}
              description={t('noneBody')}
            />
          ) : (
            <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
              <TotalsLine
                items={[
                  [t('students'), format.number(data.totals.students)],
                  [t('due'), money(data.totals.dueMinor)],
                  [t('ages.current'), money(data.totals.ages.currentMinor)],
                  [t('ages.upTo30'), money(data.totals.ages.upTo30Minor)],
                  [t('ages.upTo60'), money(data.totals.ages.upTo60Minor)],
                  [t('ages.older'), money(data.totals.ages.olderMinor)],
                ]}
              />
              <DataTable
                caption={t('dues')}
                columns={columns}
                rows={data.items}
                getKey={(row) => row.student.id}
              />
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </div>
          )
        }
      </QueryView>
    </Card>
  );
}

function ReminderList() {
  const t = useTranslations('Finance.dues');
  const words = useTranslations('Finance');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const format = useFormat();
  const moment = useMoment();
  const money = useMoney();
  const can = useCan();
  const list = useUrlList(['status']);
  const query = useReminders(reminderQueryOf(list.query));
  const waiting =
    useReminders({ page: 1, pageSize: 1, status: 'queued' }).data?.pageInfo.total ?? 0;
  const columns: Column<Reminder>[] = [
    {
      key: 'student',
      header: words('common.student'),
      role: 'lead',
      cell: (row) => <StudentLine student={row.student} />,
    },
    { key: 'due', header: t('due'), align: 'end', cell: (row) => money(row.dueMinor) },
    {
      key: 'guardians',
      header: t('guardians'),
      align: 'end',
      cell: (row) => format.number(row.guardians),
    },
    {
      key: 'when',
      header: t('when'),
      cell: (row) => moment(row.sentAt ?? row.queuedAt),
    },
    {
      key: 'status',
      header: admin('status'),
      cell: (row) => (
        <Badge tone={row.status === 'sent' ? 'success' : 'warning'}>
          {t(row.status === 'sent' ? 'sent' : 'queued')}
        </Badge>
      ),
    },
  ];
  return (
    <Card>
      <ListToolbar
        filters={[
          {
            key: 'status',
            label: admin('status'),
            all: admin('allStatuses'),
            options: [
              { value: 'queued', label: t('queued') },
              { value: 'sent', label: t('sent') },
            ],
          },
        ]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      >
        {can('finance.bill') && waiting > 0 ? (
          <MoneyStep
            label={t('sendAll', { count: waiting })}
            icon={<Send aria-hidden />}
            title={t('sendTitle', { count: waiting })}
            description={t('sendBody')}
            facts={['dispatch', waiting]}
            send={(_, submissionKey) => service.sendReminders(submissionKey)}
            done={t('sentDone')}
          />
        ) : null}
      </ListToolbar>
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={BellRing}
              title={t('noReminders')}
              description={t('noRemindersBody')}
            />
          ) : (
            <>
              <DataTable
                caption={t('reminders')}
                columns={columns}
                rows={data.items}
                getKey={(row) => row.id}
              />
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </>
          )
        }
      </QueryView>
    </Card>
  );
}
