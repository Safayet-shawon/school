'use client';

import { useQuery } from '@tanstack/react-query';
import { Check, Lock, PencilLine } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { accessService } from '@/api/services/administration';
import type { RoleDefinition } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { Link } from '@/i18n/navigation';
import { useCan, useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { PageHeader } from '../kit/page-header';
import { PageTabs } from '../kit/page-tabs';
import { allRoles, permissionGroupNames, permissionGroups } from './permission-groups';
import { usePermissionName } from './use-access-words';

const RoleForm = whenOpened(() => import('./role-form').then((module) => module.RoleForm));

export function RolesPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.roles');
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.admin.roles,
    queryFn: ({ signal }) => accessService.roles(signal),
  });
  return (
    <>
      <PageHeader title={nav('nav_roles')} description={t('description')} />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(found) => {
          const roles = allRoles.flatMap((id) => found.find((role) => role.id === id) ?? []);
          return (
            <PageTabs
              label={nav('nav_roles')}
              tabs={[
                { value: 'directory', label: t('directory'), content: <Directory roles={roles} /> },
                { value: 'compare', label: t('matrix'), content: <Matrix roles={roles} /> },
              ]}
            />
          );
        }}
      </QueryView>
    </>
  );
}

const isChanged = (role: RoleDefinition) =>
  role.permissions.toSorted().join() !== role.defaultPermissions.toSorted().join();

function Directory({ roles }: { roles: RoleDefinition[] }) {
  const t = useTranslations('Admin.roles');
  const words = useTranslations('Admin.common');
  const places = useTranslations('WorkspaceNames');
  const mayEdit = useCan()('access.delegate');
  const [form, setForm] = useState<{ open: boolean; key: number; role: RoleDefinition | null }>({
    open: false,
    key: 0,
    role: null,
  });
  return (
    <Card>
      <DataTable
        caption={t('directory')}
        rows={roles}
        getKey={(role) => role.id}
        columns={[
          {
            key: 'name',
            header: t('role'),
            role: 'lead',
            cell: (role) => (
              <>
                <span className="flex flex-wrap items-center gap-2 font-semibold">
                  {t(`names.${role.id}`)}
                  {isChanged(role) ? <Badge tone="info">{t('changed')}</Badge> : null}
                </span>
                <span className="block text-label text-ink-muted">{t(`about_${role.id}`)}</span>
              </>
            ),
          },
          { key: 'place', header: t('workspace'), cell: (role) => places(role.workspace) },
          {
            key: 'holders',
            header: t('people'),
            cell: (role) =>
              role.holders > 0 ? (
                <Link
                  href={`/admin/people?role=${role.id}`}
                  className="font-medium text-primary hover:underline"
                >
                  {t('holders', { count: role.holders })}
                </Link>
              ) : (
                <span className="text-ink-muted">{t('holders', { count: 0 })}</span>
              ),
          },
          {
            key: 'count',
            header: t('permissions'),
            cell: (role) =>
              role.id === 'delegated_admin'
                ? t('chosenEach')
                : t('count', { count: role.permissions.length }),
          },
          {
            key: 'actions',
            header: words('actions'),
            role: 'action',
            align: 'end',
            cell: (role) =>
              role.editable && mayEdit ? (
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={words('editNamed', { name: t(`names.${role.id}`) })}
                  onClick={() => setForm(({ key }) => ({ open: true, key: key + 1, role }))}
                  className="max-md:w-full"
                >
                  <PencilLine aria-hidden />
                  {t('edit')}
                </Button>
              ) : role.editable ? null : (
                <span
                  title={t('fixedHint')}
                  className="inline-flex items-center gap-1.5 text-label text-ink-muted"
                >
                  <Lock className="size-4" aria-hidden />
                  {t('fixed')}
                </span>
              ),
          },
        ]}
      />
      {form.role ? (
        <RoleForm
          key={form.key}
          open={form.open}
          onOpenChange={(open: boolean) => setForm((current) => ({ ...current, open }))}
          role={form.role}
        />
      ) : null}
    </Card>
  );
}

/** Every role beside every permission, for the question "who can do this?". */
function Matrix({ roles }: { roles: RoleDefinition[] }) {
  const t = useTranslations('Admin.roles');
  const permissionName = usePermissionName();
  const shown = roles.filter((role) => role.id !== 'delegated_admin');
  return (
    <Card>
      <CardHeader title={t('matrixHint')} />
      <div
        role="region"
        aria-label={t('matrixHint')}
        tabIndex={0}
        className="relative overflow-x-auto border-t border-line"
      >
        <table className="w-full border-separate border-spacing-0 text-left">
          <caption className="sr-only">{t('matrixHint')}</caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-1 min-w-44 border-b border-line bg-surface px-4 py-3 text-caption text-ink-secondary md:min-w-60 md:px-6"
              >
                {t('permissions')}
              </th>
              {shown.map((role) => (
                <th
                  key={role.id}
                  scope="col"
                  className="min-w-24 border-b border-line px-2 py-3 text-center align-bottom text-caption font-semibold"
                >
                  {t(`names.${role.id}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {permissionGroupNames.map((group) => (
              <Fragment key={group}>
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={shown.length + 1}
                    className="border-b border-line bg-canvas py-2 text-label font-semibold"
                  >
                    <span className="sticky left-0 px-4 md:px-6">{t(`group_${group}`)}</span>
                  </th>
                </tr>
                {permissionGroups[group].map((permission) => (
                  <tr key={permission} className="group">
                    <th
                      scope="row"
                      className="sticky left-0 z-1 border-b border-line bg-surface px-4 py-2.5 text-label font-medium group-hover:bg-canvas md:px-6"
                    >
                      {permissionName(permission)}
                    </th>
                    {shown.map((role) => {
                      const has = role.permissions.includes(permission);
                      return (
                        <td
                          key={role.id}
                          className="border-b border-line px-2 py-2.5 text-center group-hover:bg-canvas"
                        >
                          {has ? (
                            <Check
                              className="mx-auto size-4.5 text-success"
                              strokeWidth={2.5}
                              aria-hidden
                            />
                          ) : (
                            <span aria-hidden className="text-ink-muted">
                              –
                            </span>
                          )}
                          <span className="sr-only">{t(has ? 'has' : 'hasNot')}</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
