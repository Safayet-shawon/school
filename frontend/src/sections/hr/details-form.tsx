'use client';

import { useTranslations } from 'next-intl';
import { useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { staffService as service } from '@/api/services/staff';
import type { Employee, EmployeeContacts, EmployeeInput, LocalizedText } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import {
  BothLanguages,
  DateField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { bothLanguages, choice, day, optionalText } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { useStaffKeys } from '@/shared/staff/queries';

interface Values {
  title: LocalizedText;
  department: LocalizedText;
  employmentType: EmployeeInput['employmentType'] | '';
  employmentStatus: EmployeeInput['employmentStatus'];
  joinedOn: string;
  endedOn: string;
  contacts: EmployeeContacts;
  reason: string;
}

const schema = z
  .object({
    title: bothLanguages(),
    department: bothLanguages(),
    employmentType: choice(),
    employmentStatus: z.enum(['active', 'on_notice', 'ended']),
    joinedOn: day(),
    endedOn: z.string(),
    contacts: z.object({
      phone: optionalText(30),
      email: optionalText(120),
      address: optionalText(300),
      emergencyName: optionalText(120),
      emergencyPhone: optionalText(30),
    }),
    reason: optionalText(500),
  })
  .check(
    z.refine((row) => row.employmentStatus !== 'ended' || row.endedOn !== '', {
      error: 'required',
      path: ['endedOn'],
    }),
  );

/** Title and department are those of the account, so timetables and lists follow at once. */
export function DetailsForm({
  employee,
  open,
  onOpenChange,
}: {
  employee: Employee;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Hr.employee');
  const keyFor = useSubmissionKey();
  const keys = useStaffKeys();
  const save = useChange(
    (body: EmployeeInput) => service.changeEmployee(employee.id, body),
    keys.employee(employee.id),
  );
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('editTitle')}
      description={t('editBody')}
      schema={schema}
      values={{
        title: employee.title,
        department: employee.department,
        employmentType: employee.employmentType ?? '',
        employmentStatus: employee.employmentStatus ?? 'active',
        joinedOn: employee.joinedOn ?? '',
        endedOn: employee.endedOn ?? '',
        contacts: employee.contacts,
        reason: '',
      }}
      onSubmit={(values) => {
        const facts = {
          ...values,
          version: employee.version,
          employmentType: values.employmentType as EmployeeInput['employmentType'],
          endedOn: values.employmentStatus === 'active' ? null : values.endedOn || null,
        };
        return save
          .mutateAsync({ ...facts, submissionKey: keyFor(facts) })
          .then(() => toast.success(t('saved')));
      }}
    >
      <Fields />
    </FormDrawer>
  );
}

function Fields() {
  const t = useTranslations('Hr.employee');
  const type = useTranslations('Hr.employmentType');
  const state = useTranslations('Hr.employment');
  const status = useWatch<Values, 'employmentStatus'>({ name: 'employmentStatus' });
  return (
    <>
      <BothLanguages name="title" label={t('position')} />
      <BothLanguages name="department" label={t('department')} />
      <TwoColumns>
        <SelectField
          name="employmentType"
          label={t('type')}
          required
          options={(['permanent', 'probation', 'contract', 'part_time'] as const).map((value) => ({
            value,
            label: type(value),
          }))}
        />
        <DateField name="joinedOn" label={t('joined')} />
        <SelectField
          name="employmentStatus"
          label={t('status')}
          required
          hint={status === 'ended' ? t('endedHint') : undefined}
          options={(['active', 'on_notice', 'ended'] as const).map((value) => ({
            value,
            label: state(value),
          }))}
        />
        {status === 'active' ? null : (
          <DateField name="endedOn" label={t(status === 'ended' ? 'ended' : 'lastDay')} />
        )}
      </TwoColumns>
      <fieldset className="grid gap-5">
        <legend className="mb-3 font-semibold">{t('contacts')}</legend>
        <TwoColumns>
          <TextField name="contacts.phone" label={t('phone')} inputMode="tel" />
          <TextField name="contacts.email" label={t('email')} inputMode="email" />
          <TextField name="contacts.emergencyName" label={t('emergencyName')} />
          <TextField name="contacts.emergencyPhone" label={t('emergencyPhone')} inputMode="tel" />
        </TwoColumns>
        <TextField name="contacts.address" label={t('address')} />
      </fieldset>
      <TextAreaField name="reason" label={t('reason')} hint={t('reasonHint')} most={500} />
    </>
  );
}
