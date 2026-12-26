'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { KeyRound, UserPlus, UserRoundCog } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { accessService, type AssignmentQuery } from '@/api/services/administration';
import { Button } from '@/design-system/components/button';
import { DataTable } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCanAnywhere, useQueryKeys } from '@/platform/workspace-context';
import { firstPage } from '../kit/first-view';
import { ListPanel, useList } from '../kit/list-panel';
import { PageHeader } from '../kit/page-header';
import { StatusBadge } from '../kit/status-badge';
import { useDates } from '../kit/use-dates';
import { staffRoles } from './permission-groups';
import { useAccessDialogs } from './use-access-dialogs';
import { useScopeText } from './use-access-words';

export function AccessPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.access');
  const words = useTranslations('Admin.common');
  const status = useTranslations('Admin.status');
  const roles = useTranslations('Admin.roles');
  const people = useTranslations('Admin.people');
  const localized = useLocalized();
  const dates = useDates();
  const scopeText = useScopeText();
  const mayGive = useCanAnywhere()('access.delegate');
  const keys = useQueryKeys();
  const list = useList({ status: 'active' });
  const request = firstPage(list.query) as AssignmentQuery;
  const query = useQuery({
    queryKey: keys.admin.assignments(request),
    queryFn: ({ signal }) => accessService.assignments(request, signal),
    placeholderData: keepPreviousData,
  });
  const dialogs = useAccessDialogs();

  return (
    <>
      <PageHeader
        title={nav('nav_access')}
        description={t('description')}
        action={
          mayGive ? (
            <>
              <Button variant="secondary" onClick={() => dialogs.give({ delegate: true })}>
                <UserRoundCog aria-hidden />
                {t('delegate')}
              </Button>
              <Button onClick={() => dialogs.give({ delegate: false })}>
                <UserPlus aria-hidden />
                {t('give')}
              </Button>
            </>
          ) : null
        }
      />
      <ListPanel
        title={nav('nav_access')}
        icon={KeyRound}
        empty={t('empty')}
        searchLabel={t('search')}
        list={list}
        query={query}
        filters={[
          {
            key: 'kind',
            label: t('kind'),
            all: t('kind_all'),
            options: (['role', 'delegation'] as const).map((value) => ({
              value,
              label: t(`kind_${value}`),
            })),
          },
          {
            key: 'role',
            label: roles('role'),
            all: people('allRoles'),
            options: staffRoles.map((value) => ({ value, label: roles(`names.${value}`) })),
          },
          {
            key: 'status',
            label: words('status'),
            all: words('allStatuses'),
            options: (['active', 'paused', 'expired', 'revoked'] as const).map((value) => ({
              value,
              label: status(value),
            })),
          },
        ]}
        after={dialogs.element}
      >
        {(rows) => (
          <DataTable
            caption={nav('nav_access')}
            rows={rows}
            getKey={(row) => row.id}
            columns={[
              {
                key: 'person',
                header: t('person'),
                role: 'lead',
                cell: (row) => (
                  <Link
                    href={`/admin/people/${row.memberId}`}
                    className="font-semibold hover:text-primary hover:underline"
                  >
                    {localized(row.person)}
                  </Link>
                ),
              },
              {
                key: 'role',
                header: roles('role'),
                cell: (row) => (
                  <div>
                    <span className="block">{roles(`names.${row.role}`)}</span>
                    {row.permissions ? (
                      <span className="block text-label text-ink-muted">
                        {roles('count', { count: row.permissions.length })}
                      </span>
                    ) : null}
                  </div>
                ),
              },
              { key: 'scope', header: t('scope'), cell: (row) => scopeText(row.scope) },
              {
                key: 'ends',
                header: t('ends'),
                cell: (row) =>
                  row.endsOn ? (
                    t('until', { date: dates.date(row.endsOn) })
                  ) : (
                    <span className="text-ink-muted">{t('noEnd')}</span>
                  ),
              },
              {
                key: 'status',
                header: words('status'),
                cell: (row) => <StatusBadge status={row.status} />,
              },
              {
                key: 'actions',
                header: words('actions'),
                role: 'action',
                align: 'end',
                cell: (row) => (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={t('detailsFor', { name: localized(row.person) })}
                    onClick={() => dialogs.show(row)}
                    className="max-md:w-full"
                  >
                    {t('details')}
                  </Button>
                ),
              },
            ]}
          />
        )}
      </ListPanel>
    </>
  );
}
