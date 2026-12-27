'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { guardiansService, studentsService } from '@/api/services/students';
import type {
  AccountStart,
  GuardianLink,
  GuardianLinkInput,
  Relationship,
  RevocationBasis,
  VerificationDecision,
  VerificationMethod,
} from '@/api/types';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { relationships, useRecordWords } from '@/shared/student-records/use-record-words';
import { limits } from '@/shared/academic-planning/limits';
import {
  BothLanguages,
  CheckField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '../kit/fields';
import { FormDrawer } from '../kit/form-drawer';
import { useRefreshAdmin } from '../kit/queries';
import { bothLanguages, optionalText, text } from '../kit/schemas';

interface Drawer {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Asks for a link. It opens nothing until someone authorised has verified it. */
export function AddGuardian({ studentId, ...drawer }: Drawer & { studentId: string }) {
  const t = useTranslations('Students.guardians');
  const records = useTranslations('Records');
  const words = useRecordWords();
  const refresh = useRefreshAdmin();
  return (
    <FormDrawer<GuardianLinkInput>
      {...drawer}
      title={t('addTitle')}
      description={t('addBody')}
      schema={z.object({
        name: bothLanguages(),
        relationship: z.enum(relationships, { error: 'required' }),
        phone: text(30),
        email: optionalText(),
        primary: z.boolean(),
      })}
      values={{
        name: { en: '', bn: '' },
        relationship: '' as Relationship,
        phone: '',
        email: '',
        primary: false,
      }}
      onSubmit={async (values) => {
        await studentsService.addGuardian(studentId, values);
        toast.success(t('added'));
        void refresh();
      }}
    >
      <BothLanguages name="name" label={records('name')} />
      <TwoColumns>
        <SelectField
          name="relationship"
          label={records('relationship')}
          required
          options={words.relationships}
        />
        <TextField name="phone" label={records('phone')} type="tel" inputMode="tel" required />
      </TwoColumns>
      <TextField name="email" label={records('email')} type="email" />
      <CheckField name="primary" label={t('primary')} />
    </FormDrawer>
  );
}

const methods: readonly VerificationMethod[] = ['seen_in_person', 'school_record', 'court_order'];

interface VerifyValues {
  decision: VerificationDecision;
  method: VerificationMethod;
  existing: 'yes' | 'no';
  institutionalId: string;
  start: AccountStart;
  note: string;
}

/**
 * The decision that opens a student's record to a guardian. It always says how
 * the person was recognised, and it uses an account that exists only by its ID.
 */
export function VerifyGuardian({ link, ...drawer }: Drawer & { link: GuardianLink | null }) {
  const t = useTranslations('Students.guardians');
  const words = useRecordWords();
  const localized = useLocalized();
  const refresh = useRefreshAdmin();
  if (!link) return null;
  const name = localized(link.name);
  return (
    <FormDrawer<VerifyValues>
      {...drawer}
      title={t('verifyTitle', { name })}
      description={t('verifyBody', {
        relationship: words.relationship(link.relationship),
        student: localized(link.student.name),
      })}
      submitLabel={t('confirm')}
      schema={z
        .object({
          decision: z.enum(['verified', 'rejected'], { error: 'required' }),
          method: z.string(),
          existing: z.enum(['yes', 'no']),
          institutionalId: optionalText(20),
          start: z.enum(['active', 'invited']),
          note: optionalText(limits.reason),
        })
        .check(
          z.refine((value) => value.decision === 'rejected' || value.method !== '', {
            error: 'required',
            path: ['method'],
          }),
          z.refine((value) => value.decision === 'rejected' || value.institutionalId !== '', {
            error: 'required',
            path: ['institutionalId'],
          }),
          z.refine(
            (value) =>
              value.note !== '' ||
              (value.decision === 'verified' && value.method !== 'court_order'),
            { error: 'required', path: ['note'] },
          ),
        )}
      values={{
        decision: '' as VerificationDecision,
        method: '' as VerificationMethod,
        existing: 'no',
        institutionalId: '',
        start: 'active',
        note: '',
      }}
      onSubmit={async ({ existing, ...values }) => {
        await guardiansService.verify(link.id, {
          ...values,
          existing: existing === 'yes',
          version: link.version,
        });
        toast.success(t(`done_${values.decision}`, { name }));
        void refresh();
      }}
    >
      <Alert tone="info" title={t('simulated')} />
      <VerifyFields />
    </FormDrawer>
  );
}

function VerifyFields() {
  const t = useTranslations('Students.guardians');
  const { control, setValue, clearErrors } = useFormContext<VerifyValues>();
  const [decision, existing] = useWatch({ control, name: ['decision', 'existing'] });
  return (
    <>
      <RadioField
        name="decision"
        label={t('decision')}
        required
        columns="sm:grid-cols-2"
        options={(['verified', 'rejected'] as const).map((value) => ({
          value,
          label: t(`decision_${value}`),
          hint: t(`decision_${value}Hint`),
        }))}
        onChoose={() => clearErrors()}
      />
      {decision === 'verified' ? (
        <>
          <RadioField
            name="method"
            label={t('method')}
            required
            options={methods.map((value) => ({ value, label: t(`method_${value}`) }))}
          />
          <RadioField
            name="existing"
            label={t('existing')}
            required
            columns="sm:grid-cols-2"
            options={(['no', 'yes'] as const).map((value) => ({
              value,
              label: t(`existing_${value}`),
              hint: t(`existing_${value}Hint`),
            }))}
            onChoose={() => {
              setValue('institutionalId', '');
              clearErrors('institutionalId');
            }}
          />
          <TextField
            name="institutionalId"
            label={t(existing === 'yes' ? 'existingId' : 'newId')}
            hint={t(existing === 'yes' ? 'existingIdHint' : 'newIdHint')}
            required
            className="sm:max-w-80"
          />
          {existing === 'no' ? (
            <RadioField
              name="start"
              label={t('start')}
              required
              columns="sm:grid-cols-2"
              options={(['active', 'invited'] as const).map((value) => ({
                value,
                label: t(`start_${value}`),
              }))}
            />
          ) : null}
        </>
      ) : null}
      {decision ? (
        <TextAreaField name="note" label={t('note')} hint={t('noteHint')} most={limits.reason} />
      ) : null}
    </>
  );
}

const bases: readonly RevocationBasis[] = [
  'family_request',
  'court_order',
  'wrong_person',
  'other',
];

/** Ends what a guardian may see, from the next thing they open. */
export function RevokeGuardian({ link, ...drawer }: Drawer & { link: GuardianLink | null }) {
  const t = useTranslations('Students.guardians');
  const localized = useLocalized();
  const refresh = useRefreshAdmin();
  if (!link) return null;
  const name = localized(link.name);
  return (
    <FormDrawer<{ basis: RevocationBasis; reason: string }>
      {...drawer}
      title={t('revokeTitle', { name })}
      description={t('revokeBody', { name, student: localized(link.student.name) })}
      submitLabel={t('revoke')}
      schema={z.object({
        basis: z.enum(bases, { error: 'required' }),
        reason: text(limits.reason),
      })}
      values={{ basis: '' as RevocationBasis, reason: '' }}
      onSubmit={async (values) => {
        await guardiansService.revoke(link.id, { ...values, version: link.version });
        toast.success(t('done_revoked', { name }));
        void refresh();
      }}
    >
      <RadioField
        name="basis"
        label={t('basis')}
        required
        options={bases.map((value) => ({ value, label: t(`basis_${value}`) }))}
      />
      <TextAreaField name="reason" label={t('explain')} required most={limits.reason} />
    </FormDrawer>
  );
}
