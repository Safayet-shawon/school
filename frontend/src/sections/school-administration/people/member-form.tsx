'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { membersService } from '@/api/services/administration';
import type { MemberDetail, MemberInput } from '@/api/types';
import { RadioCards } from '@/design-system/components/choice';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRouter } from '@/i18n/navigation';
import { useQueryKeys } from '@/platform/workspace-context';
import { BothLanguages, SelectField, TextField, TwoColumns } from '../kit/fields';
import { FormDrawer } from '../kit/form-drawer';
import { useRefreshAdmin } from '../kit/queries';
import { bothLanguages, choice, maybe, optionalBoth, shortCode } from '../kit/schemas';

type Values = Omit<MemberInput, 'existingUserId'> & { existingUserId: string | null };

const schema = z
  .object({
    existingUserId: maybe(),
    name: optionalBoth(),
    institutionalId: shortCode(),
    category: choice(),
    title: bothLanguages(),
    department: optionalBoth(),
    start: choice(),
  })
  .check((context) => {
    const { existingUserId, name } = context.value;
    if (existingUserId) return;
    for (const language of ['en', 'bn'] as const) {
      if (name[language]) continue;
      context.issues.push({
        code: 'custom',
        input: name[language],
        path: ['name', language],
        message: 'required',
      });
    }
  });

interface MemberFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberDetail | null;
}

export function MemberForm({ member, ...drawer }: MemberFormProps) {
  const t = useTranslations('Admin.people');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const router = useRouter();
  const refresh = useRefreshAdmin();
  const save = useMutation({
    mutationFn: ({ start, existingUserId, ...values }: Values) =>
      member
        ? membersService.update(member.id, { ...values, version: member.version })
        : membersService.create({
            ...values,
            start,
            ...(existingUserId ? { existingUserId } : {}),
          }),
    onSuccess: refresh,
  });
  const blank = { en: '', bn: '' };
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t(member ? 'edit' : 'add')}
      description={member ? localized(member.name) : t('accessNext')}
      schema={schema}
      values={{
        existingUserId: null,
        name: member?.name ?? blank,
        institutionalId: member?.institutionalId ?? '',
        category: member?.category ?? 'teacher',
        title: member?.title ?? blank,
        department: member?.department ?? blank,
        start: 'invited',
      }}
      onSubmit={async (values) => {
        const saved = await save.mutateAsync(values);
        toast.success(words('savedNamed', { name: localized(saved.name) }));
        if (!member) router.push(`/admin/people/${saved.id}`);
      }}
    >
      <Fields member={member} />
    </FormDrawer>
  );
}

function Fields({ member }: { member: MemberDetail | null }) {
  const t = useTranslations('Admin.people');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const keys = useQueryKeys();
  const { control } = useFormContext<Values>();
  const existing = useWatch({ control, name: 'existingUserId' });
  const linkable = useQuery({
    queryKey: keys.admin.linkable,
    queryFn: ({ signal }) => membersService.linkable(undefined, signal),
    enabled: !member,
  });
  // A student or guardian keeps that category. Nobody becomes one here.
  const fixed = member?.category === 'student' || member?.category === 'guardian';
  const categories = fixed ? [member.category] : (['teacher', 'leadership', 'staff'] as const);
  return (
    <>
      {linkable.data?.length ? (
        <SelectField
          name="existingUserId"
          label={t('from')}
          hint={t('fromHint')}
          noneLabel={t('newPerson')}
          options={linkable.data.map((person) => ({
            value: person.userId,
            label: localized(person.name),
            detail: person.institutions.map((item) => localized(item)).join(', '),
          }))}
        />
      ) : null}
      {existing ? null : <BothLanguages name="name" label={words('name')} />}
      <TwoColumns>
        <TextField
          name="institutionalId"
          label={t('institutionalId')}
          hint={t('idHint')}
          required
        />
        <SelectField
          name="category"
          label={words('category')}
          required
          options={categories.map((value) => ({ value, label: t(`cat_${value}`) }))}
        />
      </TwoColumns>
      <BothLanguages name="title" label={t('jobTitle')} />
      <BothLanguages name="department" label={t('department')} required={false} />
      {member ? null : (
        <fieldset>
          <legend className="mb-1.5 text-label font-semibold">{t('start')}</legend>
          <Controller
            control={control}
            name="start"
            render={({ field }) => (
              <RadioCards
                aria-label={t('start')}
                value={field.value}
                onValueChange={field.onChange}
                className="sm:grid-cols-2"
                options={(['invited', 'active'] as const).map((value) => ({
                  value,
                  label: t(`start_${value}`),
                }))}
              />
            )}
          />
          <p className="mt-1.5 text-caption text-ink-muted">{t('startHint')}</p>
        </fieldset>
      )}
    </>
  );
}
