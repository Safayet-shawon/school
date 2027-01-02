'use client';

import { Pencil } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { platformService as service } from '@/api/services/platform';
import type { PlatformOperator, PlatformPermission } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { platformPermissions } from '@/platform/saas/access';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { CheckField, ChecksField, RadioField, TextAreaField } from '@/shared/forms/fields';
import { choice, ids } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { choicesOf } from './choices';
import { LoadingCard, permissionKey } from './parts';
import { useOperators, usePlatformOptions } from './queries';
import { reasonText } from './schemas';

/** Who works for Zerosoft26 here, and what each of them may do. */
export function OperatorsPage() {
  const t = useTranslations('Platform.operators');
  const query = useOperators();
  const [editing, setEditing] = useState<PlatformOperator | null>(null);
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <Alert tone="info" className="mb-5" title={t('boundary')}>
        {t('boundaryBody')}
      </Alert>
      <QueryView query={query} loading={<LoadingCard />}>
        {({ items }) => (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            {items.map((row) => (
              <OperatorCard key={row.id} row={row} onEdit={() => setEditing(row)} />
            ))}
          </div>
        )}
      </QueryView>
      {editing ? <OperatorForm operator={editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function OperatorCard({ row, onEdit }: { row: PlatformOperator; onEdit: () => void }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const name = localized(row.name);
  return (
    <Card aria-label={name}>
      <CardHeader
        title={name}
        description={`${localized(row.title)} · ${row.staffId}`}
        action={
          row.locked === null ? (
            <Button variant="secondary" onClick={onEdit}>
              <Pencil aria-hidden />
              {t('common.change')}
              <span className="sr-only">: {name}</span>
            </Button>
          ) : null
        }
      />
      <div className="grid gap-3 px-4 pb-5 md:px-6">
        <p className="flex flex-wrap gap-2">
          <Badge tone={row.active ? 'success' : 'neutral'}>
            {row.active ? t('operators.active') : t('operators.inactive')}
          </Badge>
          <Badge tone="info">
            {row.tenants
              ? t('operators.some', { count: row.tenants.length })
              : t('operators.every')}
          </Badge>
        </p>
        {row.tenants ? (
          <p className="text-label text-ink-secondary">
            {row.tenants.map((tenant) => localized(tenant.name)).join(', ')}
          </p>
        ) : null}
        <ul className="grid list-disc gap-1 pl-5 text-label">
          {row.permissions.map((permission) => (
            <li key={permission}>{t(`permission.${permissionKey(permission)}`)}</li>
          ))}
        </ul>
        {row.locked ? (
          <p className="text-label text-ink-secondary">{t(`operators.locked.${row.locked}`)}</p>
        ) : null}
      </div>
    </Card>
  );
}

interface OperatorValues {
  permissions: PlatformPermission[];
  reach: 'every' | 'some';
  tenantIds: string[];
  active: boolean;
  reason: string;
}

const schema = z
  .object({
    permissions: ids(),
    reach: choice(),
    tenantIds: ids(),
    active: z.boolean(),
    reason: reasonText(),
  })
  .check(
    z.refine((value) => value.reach === 'every' || value.tenantIds.length > 0, {
      error: 'required',
      path: ['tenantIds'],
    }),
  );

function OperatorForm({ operator, onClose }: { operator: PlatformOperator; onClose: () => void }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const keyFor = useSubmissionKey();
  const save = useChange(({ reach, tenantIds, ...values }: OperatorValues) => {
    const body = { ...values, tenantIds: reach === 'every' ? null : tenantIds };
    return service.changeOperator(operator.id, {
      ...body,
      version: operator.version,
      submissionKey: keyFor([operator.version, body]),
    });
  });
  return (
    <FormDrawer<OperatorValues>
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={localized(operator.name)}
      description={t('operators.formBody')}
      schema={schema}
      values={{
        permissions: operator.permissions,
        reach: operator.tenants ? 'some' : 'every',
        tenantIds: operator.tenants?.map(({ id }) => id) ?? [],
        active: operator.active,
        reason: '',
      }}
      onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('common.saved')))}
    >
      <ChecksField
        name="permissions"
        label={t('operators.permissions')}
        options={platformPermissions.map((value) => ({
          value,
          label: t(`permission.${permissionKey(value)}`),
        }))}
      />
      <RadioField
        name="reach"
        label={t('operators.reach')}
        required
        columns="sm:grid-cols-2"
        options={choicesOf(['every', 'some'] as const, (value) =>
          value === 'every' ? t('operators.every') : t('operators.chosen'),
        )}
      />
      <TenantChecks />
      <CheckField name="active" label={t('operators.active')} hint={t('operators.activeHint')} />
      <TextAreaField name="reason" label={t('common.reason')} required most={500} />
    </FormDrawer>
  );
}

function TenantChecks() {
  const t = useTranslations('Platform.operators');
  const named = useNamed();
  const tenants = usePlatformOptions().data?.tenants;
  const reach = useWatch<OperatorValues, 'reach'>({ name: 'reach' });
  return reach === 'some' ? (
    <ChecksField name="tenantIds" label={t('chosen')} options={named(tenants)} />
  ) : null;
}
