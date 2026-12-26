'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { UserPlus, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { membersService, type MemberQuery } from '@/api/services/administration';
import { Avatar } from '@/design-system/components/avatar';
import { Button } from '@/design-system/components/button';
import { DataTable } from '@/design-system/components/data-table';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCan, useQueryKeys } from '@/platform/workspace-context';
import { allRoles } from '../access/permission-groups';
import { firstPage } from '../kit/first-view';
import { ListPanel, useList } from '../kit/list-panel';
import { PageHeader } from '../kit/page-header';
import { StatusBadge } from '../kit/status-badge';

const MemberForm = whenOpened(() => import('./member-form').then((module) => module.MemberForm));

const categories = ['leadership', 'teacher', 'staff', 'student', 'guardian'] as const;

export function PeoplePage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.people');
  const words = useTranslations('Admin.common');
  const status = useTranslations('Admin.status');
  const roles = useTranslations('Admin.roles');
  const localized = useLocalized();
  const mayManage = useCan()('members.manage');
  const keys = useQueryKeys();
  const asked = useSearchParams().get('role');
  const list = useList({ role: allRoles.find((role) => role === asked) });
  const request = firstPage(list.query) as MemberQuery;
  const query = useQuery({
    queryKey: keys.admin.members(request),
    queryFn: ({ signal }) => membersService.list(request, signal),
    placeholderData: keepPreviousData,
  });
  const [form, setForm] = useState({ open: false, key: 0 });

  return (
    <>
      <PageHeader
        title={nav('nav_people')}
        description={t('description')}
        action={
          mayManage ? (
            <Button
              onClick={() => setForm(({ key }) => ({ open: true, key: key + 1 }))}
              className="max-sm:w-full"
            >
              <UserPlus aria-hidden />
              {t('add')}
            </Button>
          ) : null
        }
      />
      <ListPanel
        title={nav('nav_people')}
        icon={UsersRound}
        empty={t('empty')}
        searchLabel={t('search')}
        list={list}
        query={query}
        filters={[
          {
            key: 'category',
            label: words('category'),
            all: words('allCategories'),
            options: categories.map((value) => ({ value, label: t(`cat_${value}`) })),
          },
          {
            key: 'role',
            label: roles('role'),
            all: t('allRoles'),
            options: allRoles.map((value) => ({ value, label: roles(`names.${value}`) })),
          },
          {
            key: 'status',
            label: words('status'),
            all: words('allStatuses'),
            options: (['active', 'invited', 'suspended'] as const).map((value) => ({
              value,
              label: status(value),
            })),
          },
        ]}
        after={
          <MemberForm
            key={form.key}
            open={form.open}
            onOpenChange={(open: boolean) => setForm((current) => ({ ...current, open }))}
            member={null}
          />
        }
      >
        {(rows) => (
          <DataTable
            caption={nav('nav_people')}
            rows={rows}
            getKey={(row) => row.id}
            columns={[
              {
                key: 'person',
                header: t('person'),
                role: 'lead',
                cell: (row) => (
                  <span className="flex items-center gap-3">
                    <Avatar name={localized(row.name)} />
                    <span>
                      <Link
                        href={`/admin/people/${row.id}`}
                        className="block font-semibold hover:text-primary hover:underline"
                      >
                        {localized(row.name)}
                      </Link>
                      <span className="block text-label text-ink-muted">{row.institutionalId}</span>
                    </span>
                  </span>
                ),
              },
              {
                key: 'work',
                header: t('work'),
                cell: (row) => (
                  <div>
                    <span className="block">{localized(row.title)}</span>
                    <span className="block text-label text-ink-muted">
                      {localized(row.department)}
                    </span>
                  </div>
                ),
              },
              {
                key: 'roles',
                header: t('roles'),
                cell: (row) =>
                  row.roles.length > 0 ? (
                    row.roles.map((role) => roles(`names.${role}`)).join(', ')
                  ) : (
                    <span className="text-ink-muted">{t('noRole')}</span>
                  ),
              },
              {
                key: 'status',
                header: words('status'),
                cell: (row) => <StatusBadge status={row.status} />,
              },
            ]}
          />
        )}
      </ListPanel>
    </>
  );
}
