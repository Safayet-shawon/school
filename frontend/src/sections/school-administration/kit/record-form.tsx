'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { DefaultValues } from 'react-hook-form';
import type { RecordInput, RecordKey, RecordRow } from '@/api/services/records';
import { toast } from '@/design-system/components/toast';
import { FormDrawer } from './form-drawer';
import { useSaveRecord } from './queries';
import type { FormSchema } from './schemas';

interface RecordFormShellProps<K extends RecordKey> {
  resource: K;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: RecordRow<K> | null;
  title: string;
  description?: string;
  schema: FormSchema;
  /** What a new record starts with. An existing record starts with its own values. */
  blank: DefaultValues<RecordInput<K>>;
  nameOf: (row: RecordRow<K>) => string;
  children: ReactNode;
}

/** The form of one record: the same drawer, saving and messages for every kind. */
export function RecordFormShell<K extends RecordKey>({
  resource,
  record,
  blank,
  nameOf,
  schema,
  children,
  ...drawer
}: RecordFormShellProps<K>) {
  const t = useTranslations('Admin.common');
  const save = useSaveRecord(resource);
  const own = record as Record<string, unknown> | null;
  const values = own
    ? Object.fromEntries(Object.keys(blank).map((key) => [key, own[key] ?? null]))
    : blank;
  return (
    <FormDrawer
      {...drawer}
      schema={schema}
      values={values as Record<string, unknown>}
      submitLabel={record ? t('saveChanges') : t('add')}
      onSubmit={async (input) => {
        const saved = await save.mutateAsync({ record, input: input as RecordInput<K> });
        toast.success(t('savedNamed', { name: nameOf(saved) }));
      }}
    >
      {children}
    </FormDrawer>
  );
}
