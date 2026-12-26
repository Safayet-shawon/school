'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Controller, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import type {
  AcademicReference,
  AdmissionCycle,
  AdmissionCycleInput,
  AdmissionOffer,
  ApplicationField,
  DocumentKind,
  FieldRule,
  RoleId,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Field, FieldError } from '@/design-system/components/field';
import { Textarea } from '@/design-system/components/input';
import { Alert } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRouter } from '@/i18n/navigation';
import { FormCard, SettingsForm } from '../institution/settings-form';
import {
  BothLanguages,
  CheckField,
  ChecksField,
  DateField,
  SelectField,
  TwoColumns,
} from '../kit/fields';
import { isOpenYear, type Lookup } from '../kit/queries';
import { bothLanguages, choice, day, ids, maybe, text } from '../kit/schemas';
import { useErrorText } from '../kit/use-error-text';
import { useSaveCycle } from './queries';

const rules = ['required', 'optional', 'hidden'] as const satisfies readonly FieldRule[];
const fields = [
  'gender',
  'blood_group',
  'religion',
  'nationality',
  'previous_institution',
  'address',
  'student_phone',
  'guardian_email',
  'guardian_occupation',
] as const satisfies readonly ApplicationField[];
const kinds = [
  'birth_registration',
  'student_photo',
  'previous_result',
  'guardian_identity',
  'address_proof',
  'other',
] as const satisfies readonly DocumentKind[];
const deciding = [
  'school_admin',
  'principal',
  'assistant_head',
  'delegated_admin',
] as const satisfies readonly RoleId[];

type CycleValues = Omit<AdmissionCycleInput, 'fields' | 'documents'> & {
  fields: Record<ApplicationField, FieldRule>;
  documents: Record<DocumentKind, FieldRule>;
};

const chosen = () => ids().check(z.minLength(1, 'nothing_chosen'));
const schema = z
  .object({
    name: bothLanguages(),
    yearId: choice(),
    sessionId: maybe(),
    opensOn: day(),
    closesOn: day(),
    offers: z
      .array(
        z.object({
          classId: choice(),
          groupIds: ids(),
          shiftIds: chosen(),
          campusIds: chosen(),
          sectionIds: ids(),
        }),
      )
      .check(z.minLength(1, 'nothing_chosen')),
    fields: z.record(z.string(), z.enum(rules)),
    documents: z.record(z.string(), z.enum(rules)),
    instructions: z.object({ en: text(2000), bn: text(2000) }),
    assessment: z.boolean(),
    waitlist: z.boolean(),
    decisionRoles: chosen(),
  })
  .check(
    z.refine((value) => !value.opensOn || !value.closesOn || value.closesOn >= value.opensOn, {
      error: 'range',
      path: ['closesOn'],
    }),
  );

const valuesOf = (cycle: AdmissionCycle | null, reference: AcademicReference): CycleValues => ({
  name: cycle?.name ?? { en: '', bn: '' },
  yearId: cycle?.yearId ?? reference.years.find((item) => item.status === 'upcoming')?.id ?? '',
  sessionId: cycle?.sessionId ?? null,
  opensOn: cycle?.opensOn ?? '',
  closesOn: cycle?.closesOn ?? '',
  offers: cycle?.offers ?? [],
  fields: Object.fromEntries(
    fields.map((field) => [
      field,
      cycle?.fields.find((item) => item.field === field)?.rule ??
        (field === 'gender' ? 'required' : 'hidden'),
    ]),
  ) as CycleValues['fields'],
  documents: Object.fromEntries(
    kinds.map((kind) => {
      const own = cycle?.documents.find((item) => item.kind === kind);
      const usual = !cycle && (kind === 'birth_registration' || kind === 'student_photo');
      return [kind, own ? (own.required ? 'required' : 'optional') : usual ? 'required' : 'hidden'];
    }),
  ) as CycleValues['documents'],
  instructions: cycle?.instructions ?? { en: '', bn: '' },
  assessment: cycle?.assessment ?? false,
  waitlist: cycle?.waitlist ?? true,
  decisionRoles: cycle?.decisionRoles ?? ['school_admin', 'principal'],
});

/** The sections one line of the list leads to. Seats are never typed in, only counted. */
const matching = (reference: AcademicReference, yearId: string, offer: AdmissionOffer) =>
  reference.sections.filter(
    (item) =>
      item.status === 'active' &&
      item.yearId === yearId &&
      item.classId === offer.classId &&
      (offer.groupIds.length > 0
        ? Boolean(item.groupId && offer.groupIds.includes(item.groupId))
        : !item.groupId) &&
      offer.shiftIds.includes(item.shiftId ?? '') &&
      offer.campusIds.includes(item.campusId ?? ''),
  );

export function CycleForm({
  cycle,
  reference,
  lookup,
}: {
  cycle: AdmissionCycle | null;
  reference: AcademicReference;
  lookup: Lookup;
}) {
  const t = useTranslations('Admission.settings');
  const records = useTranslations('Records');
  const roles = useTranslations('Admin.roles');
  const localized = useLocalized();
  const router = useRouter();
  const save = useSaveCycle();
  const year = reference.years.find((item) => item.id === cycle?.yearId);
  const locked = Boolean(year && !isOpenYear(year));

  return (
    <SettingsForm<CycleValues>
      schema={schema}
      permission="admissions.configure"
      locked={locked}
      createLabel={cycle ? undefined : t('create')}
      values={valuesOf(cycle, reference)}
      onSubmit={async (values) => {
        const saved = await save.mutateAsync({
          cycle,
          input: {
            ...values,
            offers: values.offers.map((offer) => {
              const found = matching(reference, values.yearId, offer).map((item) => item.id);
              return { ...offer, sectionIds: offer.sectionIds.filter((id) => found.includes(id)) };
            }),
            fields: fields.map((field) => ({ field, rule: values.fields[field] })),
            documents: kinds
              .filter((kind) => values.documents[kind] !== 'hidden')
              .map((kind) => ({ kind, required: values.documents[kind] === 'required' })),
          },
        });
        if (!cycle) {
          toast.success(t('created', { name: localized(saved.name) }));
          router.replace(`/admin/admission/settings/${saved.id}`);
        }
      }}
    >
      {locked ? <Alert tone="info" title={t('closedYear')} /> : null}
      <FormCard title={t('basics')}>
        <BothLanguages name="name" label={t('name')} />
        <Period reference={reference} lookup={lookup} />
        <TwoColumns>
          <DateField name="opensOn" label={t('opensOn')} />
          <DateField name="closesOn" label={t('closesOn')} />
        </TwoColumns>
      </FormCard>
      <FormCard title={t('offers')} description={t('offersBody')}>
        <Offers reference={reference} lookup={lookup} />
      </FormCard>
      <FormCard title={t('form')} description={t('formBody')}>
        <RuleRows
          name="fields"
          rows={fields.map((value) => ({ value, label: records(`fieldName_${value}`) }))}
          words={{
            required: t('rule_required'),
            optional: t('rule_optional'),
            hidden: t('rule_hidden'),
          }}
        />
      </FormCard>
      <FormCard title={t('documents')} description={t('documentsBody')}>
        <RuleRows
          name="documents"
          rows={kinds.map((value) => ({ value, label: records(`doc_${value}`) }))}
          words={{
            required: t('doc_required'),
            optional: t('doc_optional'),
            hidden: t('doc_hidden'),
          }}
        />
      </FormCard>
      <FormCard title={t('instructions')} description={t('instructionsBody')}>
        <Instructions />
      </FormCard>
      <FormCard title={t('process')}>
        <div>
          <CheckField name="assessment" label={t('assessment')} hint={t('assessmentHint')} />
          <CheckField name="waitlist" label={t('waitlist')} hint={t('waitlistHint')} />
        </div>
        <ChecksField
          name="decisionRoles"
          label={t('decisionRoles')}
          hint={t('decisionRolesHint')}
          options={deciding.map((value) => ({ value, label: roles(`names.${value}`) }))}
        />
      </FormCard>
    </SettingsForm>
  );
}

function Period({ reference, lookup }: { reference: AcademicReference; lookup: Lookup }) {
  const t = useTranslations('Admission.settings');
  const words = useTranslations('Admin.common');
  const { control, setValue, getValues } = useFormContext<CycleValues>();
  const yearId = useWatch({ control, name: 'yearId' });
  const sessions = lookup.options('sessions', { where: (item) => item.yearId === yearId });
  return (
    <TwoColumns>
      <SelectField
        name="yearId"
        label={words('year')}
        required
        options={lookup.options('years', { keep: yearId })}
        onChoose={() => {
          setValue('sessionId', null);
          // Sections belong to one year, so hand-picked ones cannot come along.
          setValue(
            'offers',
            getValues('offers').map((offer) => ({ ...offer, sectionIds: [] })),
          );
        }}
      />
      {reference.sessions.some((item) => item.yearId === yearId) ? (
        <SelectField
          name="sessionId"
          label={t('session')}
          noneLabel={t('anySession')}
          options={sessions}
        />
      ) : null}
    </TwoColumns>
  );
}

function Offers({ reference, lookup }: { reference: AcademicReference; lookup: Lookup }) {
  const t = useTranslations('Admission.settings');
  const words = useErrorText();
  const { control, formState } = useFormContext<CycleValues>();
  const list = useFieldArray({ control, name: 'offers' });
  const used = useWatch({ control, name: 'offers' }).map((offer) => offer.classId);
  const free = lookup.options('classes', { where: (item) => !used.includes(item.id) });
  const problem = formState.errors.offers;
  return (
    <>
      {list.fields.map((field, index) => (
        <Offer
          key={field.id}
          index={index}
          reference={reference}
          lookup={lookup}
          onRemove={() => list.remove(index)}
        />
      ))}
      <FieldError message={words(problem?.message ?? problem?.root?.message)} />
      {free.length > 0 ? (
        <Button
          variant="secondary"
          className="justify-self-start max-sm:w-full"
          onClick={() =>
            list.append({
              classId: '',
              groupIds: [],
              shiftIds: lookup.options('shifts').map((item) => item.value),
              campusIds: lookup.options('campuses').map((item) => item.value),
              sectionIds: [],
            })
          }
        >
          <Plus aria-hidden />
          {t('addClass')}
        </Button>
      ) : null}
    </>
  );
}

function Offer({
  index,
  reference,
  lookup,
  onRemove,
}: {
  index: number;
  reference: AcademicReference;
  lookup: Lookup;
  onRemove: () => void;
}) {
  const t = useTranslations('Admission.settings');
  const records = useTranslations('Records');
  const { control, setValue } = useFormContext<CycleValues>();
  const [offers, yearId, sessionId] = useWatch({
    control,
    name: ['offers', 'yearId', 'sessionId'],
  });
  const offer = offers[index];
  if (!offer) return null;
  const groupsOf = (id: string | null) =>
    reference.classes.find((item) => item.id === id)?.groupIds ?? [];
  const session = reference.sessions.find((item) => item.id === sessionId);
  const taken = offers.filter((_, other) => other !== index).map((item) => item.classId);
  const groups = groupsOf(offer.classId);
  const campuses = lookup.options('campuses');
  const every = matching(reference, yearId, offer);
  const used =
    offer.sectionIds.length > 0
      ? every.filter((item) => offer.sectionIds.includes(item.id))
      : every;
  const seats = used.reduce((total, item) => total + (item.capacity ?? 0), 0);
  const at = `offers.${index}` as const;
  const name = lookup.name(offer.classId);
  return (
    <section
      aria-label={name || t('thisClass')}
      className="grid gap-4 rounded-card border border-line-strong p-4"
    >
      <div className="flex items-end gap-2">
        <SelectField
          name={`${at}.classId`}
          label={records('class')}
          required
          className="min-w-0 flex-1 sm:max-w-xs"
          options={lookup.options('classes', {
            keep: offer.classId,
            where: (item) =>
              !taken.includes(item.id) && (!session || (session.classIds ?? []).includes(item.id)),
          })}
          onChoose={(classId) => {
            setValue(`${at}.groupIds`, groupsOf(classId));
            setValue(`${at}.sectionIds`, []);
          }}
        />
        <IconButton
          label={t('removeClass', { name: name || t('thisClass') })}
          onClick={onRemove}
          className="ml-auto"
        >
          <Trash2 aria-hidden />
        </IconButton>
      </div>
      <TwoColumns>
        {groups.length > 0 ? (
          <ChecksField
            name={`${at}.groupIds`}
            label={t('groups')}
            options={lookup.options('groups', { where: (item) => groups.includes(item.id) })}
          />
        ) : null}
        <ChecksField
          name={`${at}.shiftIds`}
          label={t('shifts')}
          options={lookup.options('shifts')}
        />
        {campuses.length > 1 ? (
          <ChecksField name={`${at}.campusIds`} label={t('campuses')} options={campuses} />
        ) : null}
      </TwoColumns>
      {offer.classId && every.length > 1 ? (
        <ChecksField
          name={`${at}.sectionIds`}
          label={t('sections')}
          hint={t('sectionsHint')}
          options={every.map((item) => ({ value: item.id, label: lookup.name(item.id) }))}
        />
      ) : null}
      {offer.classId ? (
        <p role="status">
          <Badge tone={used.length > 0 ? 'info' : 'warning'}>
            {used.length > 0 ? t('found', { sections: used.length, seats }) : t('foundNone')}
          </Badge>
        </p>
      ) : null}
    </section>
  );
}

/** One line for each thing a family can be asked, with the same three answers. */
function RuleRows({
  name,
  rows,
  words,
}: {
  name: 'fields' | 'documents';
  rows: readonly { value: string; label: string }[];
  words: Record<FieldRule, string>;
}) {
  const { control } = useFormContext<CycleValues>();
  return (
    <ul className="-my-2 divide-y divide-line">
      {rows.map((row) => (
        <li
          key={row.value}
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2.5"
        >
          <span className="font-medium">{row.label}</span>
          <Controller
            control={control}
            name={`${name}.${row.value}` as 'fields.gender'}
            render={({ field }) => (
              <Segmented
                label={row.label}
                value={field.value}
                onValueChange={field.onChange}
                options={rules.map((value) => ({ value, label: words[value] }))}
                className="max-sm:flex max-sm:w-full max-sm:*:flex-1 max-sm:*:px-1"
              />
            )}
          />
        </li>
      ))}
    </ul>
  );
}

function Instructions() {
  const common = useTranslations('Common');
  const words = useErrorText();
  const { register, formState } = useFormContext<CycleValues>();
  const errors = formState.errors.instructions;
  return (
    <TwoColumns>
      {(['en', 'bn'] as const).map((language) => (
        <Field
          key={language}
          label={common(language === 'en' ? 'inEnglish' : 'inBangla')}
          error={words(errors?.[language]?.message ?? errors?.message)}
          required
        >
          <Textarea rows={5} lang={language} {...register(`instructions.${language}`)} />
        </Field>
      ))}
    </TwoColumns>
  );
}
