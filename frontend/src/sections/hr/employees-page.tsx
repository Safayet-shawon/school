'use client';

import { UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { EmployeeSummary } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useDates } from '@/shared/forms/use-dates';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { EmploymentBadge } from '@/shared/staff/badges';
import { PersonLine } from '@/shared/staff/parts';
import { useEmployees } from '@/shared/staff/queries';
import { employeeKeys, employeeQueryOf } from '@/shared/staff/query';
import { ExportButton } from './export-button';
import { useDepartments } from './use-departments';

/** Everybody who works at the school, from the accounts that already exist. Never a salary. */
export function EmployeesPage() {
  const t = useTranslations('Hr.employees');
  const type = useTranslations('Hr.employmentType');
  const state = useTranslations('Hr.employment');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const list = useUrlList(employeeKeys);
  const query = useEmployees(employeeQueryOf(list.query));
  const departments = useDepartments(query.data?.departments);
  const columns: Column<EmployeeSummary>[] = [
    {
      key: 'person',
      header: t('person'),
      role: 'lead',
      cell: (row) => <PersonLine person={row} href={`/hr/employees/${row.id}`} />,
    },
    {
      key: 'department',
      header: t('department'),
      cell: (row) => localized(row.department) || '—',
    },
    {
      key: 'type',
      header: t('type'),
      cell: (row) => (row.employmentType ? type(row.employmentType) : '—'),
    },
    {
      key: 'joined',
      header: t('joined'),
      cell: (row) => (row.joinedOn ? dates.date(row.joinedOn) : '—'),
    },
    {
      key: 'status',
      header: admin('status'),
      cell: (row) =>
        row.complete && row.employmentStatus ? (
          <EmploymentBadge status={row.employmentStatus} />
        ) : (
          <Badge tone="warning">{t('detailsMissing')}</Badge>
        ),
    },
  ];
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={<ExportButton report="employees" query={list.query} />}
      />
      <Card>
        <ListToolbar
          search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
          filters={[
            {
              key: 'category',
              label: t('category'),
              all: t('allCategories'),
              options: (['leadership', 'teacher', 'staff'] as const).map((value) => ({
                value,
                label: t(`category_${value}`),
              })),
            },
            departments,
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: (['active', 'on_notice', 'ended'] as const).map((value) => ({
                value,
                label: state(value),
              })),
            },
            {
              key: 'type',
              label: t('type'),
              all: t('allTypes'),
              later: true,
              options: (['permanent', 'probation', 'contract', 'part_time'] as const).map(
                (value) => ({ value, label: type(value) }),
              ),
            },
            {
              key: 'complete',
              label: t('complete'),
              all: t('allComplete'),
              later: true,
              options: (['yes', 'no'] as const).map((value) => ({
                value,
                label: t(`complete_${value}`),
              })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={8} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={UsersRound}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <>
                <DataTable
                  caption={t('title')}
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
    </>
  );
}
