'use client';

import { useTranslations } from 'next-intl';
import { get, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import type { AcademicReference, SubjectMapping, SubjectMappingInput } from '@/api/types';
import { Field, FieldError } from '@/design-system/components/field';
import { Select } from '@/design-system/components/select';
import { ChecksField, SelectField, TwoColumns } from '../kit/fields';
import type { Lookup } from '../kit/queries';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { choice, ids } from '../kit/schemas';
import { useErrorText } from '../kit/use-error-text';
import { WithReference } from '../kit/with-reference';
import { sectionsFor } from './subject-rules';

const schema = z.object({
  yearId: choice(),
  subjectId: choice(),
  classId: choice(),
  requirement: z.enum(['compulsory', 'optional']),
  groupIds: ids(),
  sectionIds: ids(),
  teachers: z.array(z.object({ sectionId: z.string(), teacherId: z.string() })),
});

export function MappingForm({ filters, ...props }: RecordFormProps<'mappings'>) {
  const t = useTranslations('Admin.mappings');
  return (
    <WithReference>
      {(reference, lookup) => (
        <RecordFormShell
          {...props}
          resource="mappings"
          title={t(props.record ? 'edit' : 'add')}
          schema={schema}
          blank={{
            yearId: filters.yearId ?? reference.activeYearId ?? '',
            subjectId: '',
            classId: filters.classId ?? '',
            requirement: 'compulsory',
            groupIds: [],
            sectionIds: [],
            teachers: [],
          }}
          nameOf={(row) => `${lookup.name(row.subjectId)}, ${lookup.name(row.classId)}`}
        >
          <Fields record={props.record} reference={reference} lookup={lookup} />
        </RecordFormShell>
      )}
    </WithReference>
  );
}

function Fields({
  record,
  reference,
  lookup,
}: {
  record: SubjectMapping | null;
  reference: AcademicReference;
  lookup: Lookup;
}) {
  const t = useTranslations('Admin');
  const { control, setValue } = useFormContext<SubjectMappingInput>();
  const [yearId, classId, groupIds] = useWatch({
    control,
    name: ['yearId', 'classId', 'groupIds'],
  });
  const groups = reference.classes.find((item) => item.id === classId)?.groupIds ?? [];
  const offered = sectionsFor(reference, { yearId, classId, groupIds, sectionIds: [] });
  const startAgain = () => {
    setValue('groupIds', []);
    setValue('sectionIds', []);
    setValue('teachers', []);
  };
  return (
    <>
      <TwoColumns>
        <SelectField
          name="yearId"
          label={t('common.year')}
          required
          options={lookup.options('years', { keep: record?.yearId })}
          onChoose={startAgain}
        />
        <SelectField
          name="classId"
          label={t('classes.name')}
          required
          options={lookup.options('classes', { keep: record?.classId })}
          onChoose={startAgain}
        />
        <SelectField
          name="subjectId"
          label={t('subjects.name')}
          required
          options={lookup.options('subjects', { keep: record?.subjectId })}
        />
        <SelectField
          name="requirement"
          label={t('mappings.requirement')}
          required
          options={(['compulsory', 'optional'] as const).map((value) => ({
            value,
            label: t(`mappings.${value}`),
          }))}
        />
      </TwoColumns>
      {groups.length > 0 ? (
        <ChecksField
          name="groupIds"
          label={t('mappings.groups')}
          hint={t('mappings.groupsHint')}
          options={lookup.options('groups', { where: (item) => groups.includes(item.id) })}
        />
      ) : null}
      {offered.length > 1 ? (
        <ChecksField
          name="sectionIds"
          label={t('mappings.sections')}
          hint={t('mappings.sectionsHint')}
          options={offered.map((item) => ({ value: item.id, label: lookup.name(item.id) }))}
        />
      ) : null}
      <Teachers reference={reference} lookup={lookup} record={record} />
    </>
  );
}

const nobody = '—';

function Teachers({
  reference,
  lookup,
  record,
}: {
  reference: AcademicReference;
  lookup: Lookup;
  record: SubjectMapping | null;
}) {
  const t = useTranslations('Admin.mappings');
  const words = useErrorText();
  const { control, setValue, formState } = useFormContext<SubjectMappingInput>();
  const plan = useWatch({ control }) as SubjectMappingInput;
  const sections = sectionsFor(reference, plan);
  const error = get(formState.errors, 'teachers') as { message?: string } | undefined;
  const choose = (sectionId: string, teacherId: string) => {
    // Sections that are no longer part of the plan lose their teacher with it.
    const others = plan.teachers.filter(
      (item) =>
        item.sectionId !== sectionId && sections.some((section) => section.id === item.sectionId),
    );
    setValue('teachers', teacherId === nobody ? others : [...others, { sectionId, teacherId }], {
      shouldDirty: true,
    });
  };
  return (
    <fieldset className="border-t border-line pt-5">
      <legend className="float-left w-full text-lead font-semibold">{t('teachers')}</legend>
      <p className="clear-both text-label text-ink-secondary">
        {plan.classId
          ? sections.length > 0
            ? t('teachersHint')
            : t('noSections')
          : t('chooseClass')}
      </p>
      <FieldError message={words(error?.message)} />
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {sections.map((section) => {
          const teacherId = plan.teachers.find((item) => item.sectionId === section.id)?.teacherId;
          const before = record?.teachers.find((item) => item.sectionId === section.id)?.teacherId;
          return (
            <Field key={section.id} label={lookup.name(section.id)}>
              <Select
                value={teacherId ?? nobody}
                onValueChange={(value) => choose(section.id, value)}
                options={[
                  { value: nobody, label: t('noTeacher') },
                  ...lookup.options('teachers', { keep: before }),
                ]}
              />
            </Field>
          );
        })}
      </div>
    </fieldset>
  );
}
