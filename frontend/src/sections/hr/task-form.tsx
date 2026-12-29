'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { staffService as service } from '@/api/services/staff';
import type { LocalizedText, StaffRef, StaffTaskInput } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import {
  BothLanguages,
  DateField,
  RadioField,
  SelectField,
  TextAreaField,
  TwoColumns,
} from '@/shared/forms/fields';
import { bothLanguages, choice, day, optionalText } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { useEmployees } from '@/shared/staff/queries';

interface Values {
  employeeId: string;
  kind: 'duty' | 'task';
  title: LocalizedText;
  details: string;
  from: string;
  until: string;
}
const schema = z.object({
  employeeId: choice(),
  kind: z.enum(['duty', 'task']),
  title: bothLanguages(),
  details: optionalText(500),
  from: day(),
  until: z.string(),
});

/** Gives somebody a lasting duty or a single task. Without a person it asks for one first. */
export function TaskForm({
  employee,
  today,
  open,
  onOpenChange,
}: {
  employee?: StaffRef;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Hr.tasks');
  const keyFor = useSubmissionKey();
  const save = useChange((body: StaffTaskInput) => service.assign(body));
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('assign')}
      description={t('assignBody')}
      schema={schema}
      submitLabel={t('assign')}
      values={{
        employeeId: employee?.id ?? '',
        kind: 'task',
        title: { en: '', bn: '' },
        details: '',
        from: today,
        until: '',
      }}
      onSubmit={(values) => {
        const facts = { ...values, until: values.until || null };
        return save
          .mutateAsync({ ...facts, submissionKey: keyFor(facts) })
          .then(() => toast.success(t('assigned')));
      }}
    >
      {employee ? null : <PersonField />}
      <RadioField
        name="kind"
        label={t('kind')}
        required
        columns="sm:grid-cols-2"
        options={(['task', 'duty'] as const).map((value) => ({
          value,
          label: t(value),
          hint: t(`${value}Hint`),
        }))}
      />
      <BothLanguages name="title" label={t('name')} />
      <TextAreaField name="details" label={t('details')} most={500} />
      <TwoColumns>
        <DateField name="from" label={t('from')} />
        <DateField name="until" label={t('until')} hint={t('untilHint')} required={false} />
      </TwoColumns>
    </FormDrawer>
  );
}

/** A school of this size has fewer people than one page of the API holds. */
export function PersonField({ byCode }: { byCode?: boolean }) {
  const t = useTranslations('Hr.tasks');
  const localized = useLocalized();
  const people = useEmployees({ page: 1, pageSize: 100 }).data?.items ?? [];
  return (
    <SelectField
      name={byCode ? 'employeeRef' : 'employeeId'}
      label={t('person')}
      required
      options={people
        .filter(({ employmentStatus }) => employmentStatus !== 'ended')
        .map((row) => ({
          value: byCode ? row.employeeId : row.id,
          label: `${localized(row.name)}, ${row.employeeId}`,
        }))}
    />
  );
}
