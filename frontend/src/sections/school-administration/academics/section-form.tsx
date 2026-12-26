'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import type { AcademicReference, Section, SectionInput } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useDigits, useFormat } from '@/i18n/use-format';
import { BothLanguages, NumberField, SelectField, TextField, TwoColumns } from '../kit/fields';
import type { Lookup } from '../kit/queries';
import { RecordFormShell } from '../kit/record-form';
import type { RecordFormProps } from '../kit/records-panel';
import { bothLanguages, choice, maybe, shortCode, whole } from '../kit/schemas';
import { WithReference } from '../kit/with-reference';

const schema = z.object({
  yearId: choice(),
  classId: choice(),
  groupId: maybe(),
  shiftId: choice(),
  campusId: choice(),
  name: bothLanguages(),
  code: shortCode(),
  capacity: whole(1, 500),
  roomId: maybe(),
  classTeacherId: maybe(),
});

export function SectionForm({ filters, ...props }: RecordFormProps<'sections'>) {
  const t = useTranslations('Admin.sections');
  const localized = useLocalized();
  return (
    <WithReference>
      {(reference, lookup) => {
        const campuses = lookup.options('campuses');
        const shifts = lookup.options('shifts');
        return (
          <RecordFormShell
            {...props}
            resource="sections"
            title={t(props.record ? 'edit' : 'add')}
            schema={schema}
            blank={{
              yearId: filters.yearId ?? reference.activeYearId ?? '',
              classId: filters.classId ?? '',
              groupId: null,
              shiftId: filters.shiftId ?? (shifts.length === 1 ? shifts[0]!.value : ''),
              campusId: campuses.length === 1 ? campuses[0]!.value : '',
              name: { en: '', bn: '' },
              code: '',
              capacity: reference.defaultSectionCapacity,
              roomId: null,
              classTeacherId: null,
            }}
            nameOf={(row) => localized(row.name)}
          >
            <Fields record={props.record} reference={reference} lookup={lookup} />
          </RecordFormShell>
        );
      }}
    </WithReference>
  );
}

function Fields({
  record,
  reference,
  lookup,
}: {
  record: Section | null;
  reference: AcademicReference;
  lookup: Lookup;
}) {
  const t = useTranslations('Admin');
  const format = useFormat();
  const digits = useDigits();
  const { control, setValue } = useFormContext<SectionInput>();
  const [classId, campusId] = useWatch({ control, name: ['classId', 'campusId'] });
  const groupsOf = (id: string | null) =>
    reference.classes.find((item) => item.id === id)?.groupIds ?? [];
  const groups = groupsOf(classId);
  return (
    <>
      <TwoColumns>
        <SelectField
          name="yearId"
          label={t('common.year')}
          required
          options={lookup.options('years', { keep: record?.yearId })}
        />
        <SelectField
          name="classId"
          label={t('classes.name')}
          required
          options={lookup.options('classes', { keep: record?.classId })}
          onChoose={() => setValue('groupId', null)}
        />
      </TwoColumns>
      <BothLanguages name="name" label={t('sections.name')} hint={t('sections.nameHint')} />
      <TwoColumns>
        <TextField
          name="code"
          label={t('sections.code')}
          hint={t('common.codeHint', { example: 'A' })}
          required
        />
        <NumberField name="capacity" label={t('common.capacity')} min={1} max={500} />
        <SelectField
          name="shiftId"
          label={t('sections.shift')}
          required
          options={lookup.options('shifts', { keep: record?.shiftId })}
        />
        {groups.length > 0 ? (
          <SelectField
            name="groupId"
            label={t('sections.group')}
            noneLabel={t('common.none')}
            options={lookup.options('groups', {
              keep: record?.groupId,
              where: (item) => groups.includes(item.id),
            })}
          />
        ) : null}
        <SelectField
          name="campusId"
          label={t('sections.campus')}
          required
          options={lookup.options('campuses', { keep: record?.campusId })}
          onChoose={() => setValue('roomId', null)}
        />
        <SelectField
          name="roomId"
          label={t('sections.room')}
          hint={t('sections.roomHint')}
          noneLabel={t('common.notSet')}
          options={reference.rooms
            .filter(
              (room) =>
                room.id === record?.roomId ||
                (room.status === 'active' && (!campusId || room.campusId === campusId)),
            )
            .map((room) => ({
              value: room.id,
              label: digits(lookup.name(room.id)),
              detail: t('common.seats', { count: format.number(room.capacity ?? 0) }),
            }))}
        />
      </TwoColumns>
      <SelectField
        name="classTeacherId"
        label={t('sections.teacher')}
        noneLabel={t('common.notSet')}
        options={lookup.options('teachers', { keep: record?.classTeacherId })}
      />
    </>
  );
}
