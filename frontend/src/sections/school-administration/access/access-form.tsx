'use client';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import { accessService } from '@/api/services/administration';
import type { AcademicReference, Permission, RoleId, Scope } from '@/api/types';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { narrowPermissions, neverDelegated, scopeKindsOf } from '@/platform/access/scopes';
import { useCanAnywhere, useQueryKeys } from '@/platform/workspace-context';
import { ChecksField, DateField, SelectField, TextAreaField, TwoColumns } from '../kit/fields';
import { FormDrawer } from '../kit/form-drawer';
import { useRefreshAdmin, type Lookup } from '../kit/queries';
import { useSettled } from '../kit/use-settled';
import { WithReference } from '../kit/with-reference';
import { accessSchema, requestOf, type AccessValues } from './access-values';
import { permissionGroupNames, permissionGroups, staffRoles } from './permission-groups';
import { PersonPicker } from './person-picker';
import { usePermissionName, useScopeText } from './use-access-words';

interface AccessFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Delegating starts with chosen permissions and an end date. Otherwise a role is given. */
  delegate: boolean;
  /** Already known when the form opens from an account. */
  person?: { id: string; name: string };
}

const monthLater = (today: string) => {
  const day = new Date(`${today}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 30);
  return day.toISOString().slice(0, 10);
};

export function AccessForm({ open, onOpenChange, delegate, person }: AccessFormProps) {
  const t = useTranslations('Admin.access');
  const localized = useLocalized();
  const refresh = useRefreshAdmin();
  const grant = useMutation({ mutationFn: accessService.grant, onSuccess: refresh });
  if (!open && !grant.isPending) return null;
  return (
    <WithReference>
      {(reference, lookup) => (
        <FormDrawer<AccessValues>
          open={open}
          onOpenChange={onOpenChange}
          title={t(delegate ? 'delegateTitle' : 'give')}
          description={t('formBody')}
          schema={accessSchema}
          submitLabel={t('submit')}
          values={{
            memberId: person?.id ?? '',
            role: delegate ? 'delegated_admin' : 'class_teacher',
            kind: delegate ? 'institution' : 'sections',
            campusId: '',
            shift: '',
            yearId: '',
            classIds: [],
            sectionIds: [],
            subjectId: '',
            permissions: [],
            endsOn: monthLater(reference.today),
            reason: '',
          }}
          onSubmit={async (values) => {
            const saved = await grant.mutateAsync(requestOf(values));
            toast.success(t('given', { name: localized(saved.person) }));
          }}
        >
          <Fields reference={reference} lookup={lookup} delegate={delegate} person={person} />
        </FormDrawer>
      )}
    </WithReference>
  );
}

interface FieldsProps extends Pick<AccessFormProps, 'delegate' | 'person'> {
  reference: AcademicReference;
  lookup: Lookup;
}

function Fields({ reference, lookup, delegate, person }: FieldsProps) {
  const t = useTranslations('Admin.access');
  const names = useTranslations('Admin.roles.names');
  const words = useTranslations('Admin.roles');
  const permissionName = usePermissionName();
  const holds = useCanAnywhere();
  const { control, setValue, getValues } = useFormContext<AccessValues>();
  const role = useWatch({ control, name: 'role' });
  const kind = useWatch({ control, name: 'kind' });
  const kinds = scopeKindsOf(role);
  const partial = kind !== 'institution';
  const offered = (permission: Permission) =>
    holds(permission) &&
    // Every account reads notices already.
    permission !== 'notices.view' &&
    !neverDelegated.includes(permission) &&
    (!partial || narrowPermissions.includes(permission));

  return (
    <>
      {person ? (
        <p>
          <span className="block text-label text-ink-secondary">{t('person')}</span>
          <span className="text-lead font-semibold">{person.name}</span>
        </p>
      ) : (
        <PersonPicker />
      )}
      <TwoColumns>
        {delegate ? null : (
          <SelectField
            name="role"
            label={words('role')}
            required
            options={staffRoles
              .filter((id) => id !== 'delegated_admin')
              .map((id) => ({ value: id, label: names(id), detail: words(`about_${id}`) }))}
            onChoose={(next) => setValue('kind', scopeKindsOf(next as RoleId)[0]!)}
          />
        )}
        {kinds.length > 1 ? (
          <SelectField
            name="kind"
            label={t('scopeKind')}
            required
            options={kinds.map((value) => ({ value, label: t(`scope_${value}`) }))}
            onChoose={(next) => {
              if (next === 'institution') return;
              setValue(
                'permissions',
                getValues('permissions').filter((item) => narrowPermissions.includes(item)),
              );
            }}
          />
        ) : null}
        <OnePlace kind={kind} lookup={lookup} />
      </TwoColumns>
      {kind === 'classes' ? (
        <ChecksField name="classIds" label={t('classes')} options={lookup.options('classes')} />
      ) : null}
      {kind === 'sections' || kind === 'subject' ? (
        <ChecksField
          name="sectionIds"
          label={t('sections')}
          options={lookup.options('sections', {
            where: (item) => item.yearId === reference.activeYearId,
          })}
        />
      ) : null}
      {delegate ? (
        <>
          <section aria-label={t('permissions')} className="grid gap-4">
            <div>
              <h3 className="text-lead font-semibold">{t('permissions')}</h3>
              {partial ? <p className="text-label text-ink-muted">{t('partHint')}</p> : null}
            </div>
            <PermissionChecks offered={offered} label={permissionName} />
          </section>
          <DateField
            name="endsOn"
            label={t('endsOn')}
            min={reference.today}
            className="sm:max-w-xs"
          />
        </>
      ) : null}
      <TextAreaField name="reason" label={t('grantReason')} />
      <Preview />
    </>
  );
}

function OnePlace({ kind, lookup }: { kind: Scope['kind']; lookup: Lookup }) {
  const t = useTranslations('Admin.access');
  const words = useTranslations('Admin.common');
  if (kind === 'campus') {
    return (
      <SelectField
        name="campusId"
        label={t('campus')}
        required
        options={lookup.options('campuses')}
      />
    );
  }
  if (kind === 'shift') {
    return (
      <SelectField name="shift" label={t('shift')} required options={lookup.options('shifts')} />
    );
  }
  if (kind === 'year') {
    return (
      <SelectField name="yearId" label={words('year')} required options={lookup.options('years')} />
    );
  }
  if (kind === 'subject') {
    return (
      <SelectField
        name="subjectId"
        label={t('subject')}
        required
        options={lookup.options('subjects')}
      />
    );
  }
  return null;
}

function PermissionChecks({
  offered,
  label,
}: {
  offered: (permission: Permission) => boolean;
  label: (permission: Permission) => string;
}) {
  const t = useTranslations('Admin.roles');
  const groups = permissionGroupNames
    .map((group) => ({ group, items: permissionGroups[group].filter(offered) }))
    .filter(({ items }) => items.length > 0);
  return groups.map(({ group, items }, index) => (
    <ChecksField
      key={group}
      name="permissions"
      label={t(`group_${group}`)}
      // One message for the whole set is enough.
      quiet={index < groups.length - 1}
      options={items.map((value) => ({ value, label: label(value) }))}
    />
  ));
}

/** The API's own answer to "what would this do", before anything is given. */
function Preview() {
  const t = useTranslations('Admin.access');
  const permissionName = usePermissionName();
  const scopeText = useScopeText();
  const keys = useQueryKeys();
  const values = useWatch<AccessValues>() as AccessValues;
  const request = useSettled(JSON.stringify(requestOf({ ...values, reason: '' })));
  const query = useQuery({
    queryKey: [...keys.admin.all, 'access-preview', request],
    queryFn: () =>
      accessService.preview(JSON.parse(request) as Parameters<typeof accessService.preview>[0]),
    // The request follows the form a moment later, so it is the one that has to be complete.
    enabled: Boolean((JSON.parse(request) as { memberId: string }).memberId),
    placeholderData: keepPreviousData,
  });
  const result = values.memberId ? query.data : undefined;
  return (
    <section
      aria-label={t('preview')}
      aria-live="polite"
      className="grid gap-3 rounded-card bg-canvas p-4"
    >
      <h3 className="text-lead font-semibold">{t('preview')}</h3>
      {result ? null : <p className="text-label text-ink-muted">{t('previewEmpty')}</p>}
      {result && result.refusals.length > 0 ? (
        <Alert tone="warning" title={t('refused')}>
          <ul className="grid gap-1">
            {result.refusals.map(({ code, permission }) => (
              <li key={`${code}-${permission}`} className="flex gap-2">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {permission ? `${permissionName(permission)}: ` : ''}
                  {t(`refusal_${code}`)}
                </span>
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}
      {result && !result.workspaceEnabled ? <Alert tone="info" title={t('workspaceOff')} /> : null}
      {result && result.refusals.length === 0 ? (
        <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {result.grants.map((grant) => (
            <li key={`${grant.permission}-${JSON.stringify(grant.scope)}`} className="text-label">
              <span className="block font-medium">{permissionName(grant.permission)}</span>
              <span className="block text-ink-muted">{scopeText(grant.scope)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
