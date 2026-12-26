'use client';

import { useMutation } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { accessService } from '@/api/services/administration';
import type { Permission, RoleDefinition } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { neverDelegated } from '@/platform/access/scopes';
import { useCan } from '@/platform/workspace-context';
import { ChecksField, TextAreaField } from '../kit/fields';
import { FormDrawer } from '../kit/form-drawer';
import { useRefreshAdmin } from '../kit/queries';
import { ids, text } from '../kit/schemas';
import { permissionGroupNames, permissionGroups } from './permission-groups';
import { usePermissionName } from './use-access-words';

interface Values {
  permissions: Permission[];
  reason: string;
}

const schema = z.object({ permissions: ids(), reason: text(300) });

interface RoleFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: RoleDefinition;
}

/** Changes what a role means at this school. Nobody can add what they do not hold. */
export function RoleForm({ role, ...drawer }: RoleFormProps) {
  const t = useTranslations('Admin.roles');
  const words = useTranslations('Admin');
  const refresh = useRefreshAdmin();
  const save = useMutation({
    mutationFn: (values: Values) =>
      accessService.saveRole(role.id, { ...values, version: role.version }),
    onSuccess: refresh,
  });
  const name = t(`names.${role.id}`);
  return (
    <FormDrawer<Values>
      {...drawer}
      title={name}
      description={t('editBody')}
      schema={schema}
      values={{ permissions: role.permissions, reason: '' }}
      submitLabel={words('common.saveChanges')}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(words('common.savedNamed', { name }));
      }}
    >
      <Checks role={role} />
      <TextAreaField name="reason" label={words('common.reason')} required />
    </FormDrawer>
  );
}

function Checks({ role }: { role: RoleDefinition }) {
  const t = useTranslations('Admin.roles');
  const permissionName = usePermissionName();
  const holds = useCan();
  const { setValue } = useFormContext<Values>();
  const option = (value: Permission) => {
    const kept = role.permissions.includes(value);
    const hint =
      value === 'notices.view'
        ? t('always')
        : kept
          ? undefined
          : neverDelegated.includes(value)
            ? t('neverGiven')
            : holds(value)
              ? undefined
              : t('notYours');
    return { value, label: permissionName(value), hint, disabled: Boolean(hint) };
  };
  return (
    <>
      {permissionGroupNames.map((group, index) => (
        <ChecksField
          key={group}
          name="permissions"
          label={t(`group_${group}`)}
          quiet={index < permissionGroupNames.length - 1}
          options={permissionGroups[group].map(option)}
        />
      ))}
      <Button
        variant="ghost"
        className="justify-self-start"
        onClick={() => setValue('permissions', role.defaultPermissions, { shouldDirty: true })}
      >
        <RotateCcw aria-hidden />
        {t('useDefault')}
      </Button>
    </>
  );
}
