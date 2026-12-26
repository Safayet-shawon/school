'use client';

import { useTranslations } from 'next-intl';
import type { AcademicReference, Permission, Scope } from '@/api/types';
import { useFormat } from '@/i18n/use-format';
import { useLookup, useReferenceQuery } from '../kit/queries';

const unknown = {} as AcademicReference;
const shown = 3;

type PermissionKey = Permission extends infer P
  ? P extends `${infer Area}.${infer Verb}`
    ? `perm_${Area}_${Verb}`
    : never
  : never;

/** The name of a permission, in the reader's language. */
export function usePermissionName() {
  const t = useTranslations('Admin.roles');
  return (permission: Permission) => t(`perm_${permission.replace('.', '_')}` as PermissionKey);
}

/** Says where a role applies: "Whole school", "Morning", "Class 6; Class 7". */
export function useScopeText() {
  const t = useTranslations('Admin.access');
  const format = useFormat();
  const lookup = useLookup(useReferenceQuery().data ?? unknown);
  const names = (ids: readonly string[]) => {
    const found = ids.map((id) => lookup.name(id) || t('hidden'));
    return found.length > shown
      ? t('andMore', {
          names: found.slice(0, shown - 1).join('; '),
          count: format.number(found.length - shown + 1),
        })
      : found.join('; ');
  };
  return (scope: Scope): string => {
    switch (scope.kind) {
      case 'institution':
        return t('scope_institution');
      case 'campus':
        return names([scope.campusId]);
      case 'shift':
        return names([scope.shift]);
      case 'year':
        return names([scope.yearId]);
      case 'classes':
        return names(scope.classIds);
      case 'sections':
        return names(scope.sectionIds);
      case 'subject':
        return `${names([scope.subjectId])}: ${names(scope.sectionIds)}`;
    }
  };
}
