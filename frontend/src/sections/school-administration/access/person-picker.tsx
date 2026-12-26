'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Controller, get, useFormContext } from 'react-hook-form';
import { membersService } from '@/api/services/administration';
import { RadioCards } from '@/design-system/components/choice';
import { FieldError } from '@/design-system/components/field';
import { SearchInput } from '@/design-system/components/input';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useQueryKeys, useWorkspace } from '@/platform/workspace-context';
import { useErrorText } from '../kit/use-error-text';
import { useSettled } from '../kit/use-settled';

const most = 5;

/** Finds one person by typing. A school has far too many people for a plain list. */
export function PersonPicker() {
  const t = useTranslations('Admin.access');
  const words = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const keys = useQueryKeys();
  const own = useWorkspace().session.user.id;
  const errorText = useErrorText();
  const { control, formState } = useFormContext();
  const [search, setSearch] = useState('');
  const q = useSettled(search.trim());
  const request = { page: 1, pageSize: 20, ...(q ? { q } : {}) };
  const query = useQuery({
    queryKey: keys.admin.members(request),
    queryFn: ({ signal }) => membersService.list(request, signal),
    placeholderData: keepPreviousData,
  });
  const people = query.data?.items.filter(
    (item) =>
      item.userId !== own &&
      item.status !== 'suspended' &&
      item.category !== 'student' &&
      item.category !== 'guardian',
  );
  const error = get(formState.errors, 'memberId') as { message?: string } | undefined;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-label font-semibold">{t('person')}</legend>
      <SearchInput
        value={search}
        onValueChange={setSearch}
        label={t('findPerson')}
        placeholder={t('findPerson')}
        clearLabel={words('clearSearch')}
      />
      {people ? null : <SkeletonRows rows={3} label={common('loading')} />}
      {people?.length === 0 ? (
        <p role="status" className="py-2 text-label text-ink-muted">
          {t('nobody')}
        </p>
      ) : null}
      <Controller
        control={control}
        name="memberId"
        render={({ field }) => (
          <RadioCards
            aria-label={t('person')}
            value={field.value as string}
            onValueChange={field.onChange}
            options={(people ?? [])
              .toSorted((a, b) => Number(b.id === field.value) - Number(a.id === field.value))
              .slice(0, most)
              .map((item) => ({
                value: item.id,
                label: localized(item.name),
                hint: `${item.institutionalId} · ${localized(item.title)}`,
              }))}
          />
        )}
      />
      <FieldError message={errorText(error?.message)} />
    </fieldset>
  );
}
