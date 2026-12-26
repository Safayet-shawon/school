'use client';

import { useTranslations } from 'next-intl';
import type { LocalizedText, Permission } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { allPermissions } from '../access/permission-groups';
import { usePermissionName } from '../access/use-access-words';
import { useDates } from '../kit/use-dates';

/** History keeps values as they were saved. Codes among them are put into words here. */
export function useChangeWords() {
  const t = useTranslations('Admin.activity');
  const status = useTranslations('Admin.status');
  const permissionName = usePermissionName();
  const localized = useLocalized();
  const dates = useDates();
  const word = (field: string, part: string) => {
    if (allPermissions.includes(part as Permission)) return permissionName(part as Permission);
    if (field === 'status' && status.has(part as 'active')) return status(part as 'active');
    if (/^\d{4}-\d{2}-\d{2}$/.test(part)) return dates.date(part);
    const key = `v_${part}` as 'v_true';
    return /^[a-z_]+$/.test(part) && t.has(key) ? t(key) : part;
  };
  return {
    field: (name: string) => {
      const key = `f_${name}` as 'f_name';
      return t.has(key) ? t(key) : name;
    },
    value: (field: string, text: LocalizedText | null) =>
      text === null
        ? null
        : localized(text)
            .split('; ')
            .map((part) => word(field, part))
            .join('; '),
  };
}
