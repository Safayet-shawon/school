'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { studentsService } from '@/api/services/students';
import type {
  AchievementInput,
  AchievementKind,
  Enrollment,
  EnrollmentCorrection,
  ReferenceItem,
  StudentEnrollmentInput,
  StudentPersonal,
  StudentProfile,
} from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { StudentFields } from '@/shared/student-records/student-fields';
import { limits } from '@/shared/academic-planning/limits';
import {
  BothLanguages,
  DateField,
  NumberField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '../kit/fields';
import { FormDrawer } from '../kit/form-drawer';
import { isOpenYear, useLookup, useReferenceQuery } from '../kit/queries';
import {
  bothLanguages,
  choice,
  day,
  maybe,
  optionalText,
  shortCode,
  text,
  whole,
} from '../kit/schemas';
import { answersOf, personalSchema } from './personal-rules';
import { useStudentChange } from './queries';

interface StudentFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: StudentProfile;
}

function Reason() {
  const words = useTranslations('Admin.common');
  return (
    <TextField
      name="reason"
      label={words('reason')}
      hint={words('reasonHint')}
      required
      most={limits.reason}
    />
  );
}

/** Correcting what is written down. The old values stay in the history with the reason. */
export function CorrectStudent({ student, ...drawer }: StudentFormProps) {
  const t = useTranslations('Admission.application');
  const records = useTranslations('Records');
  const change = useStudentChange(student);
  return (
    <FormDrawer<
      StudentPersonal & { name: StudentProfile['name']; institutionalId: string; reason: string }
    >
      {...drawer}
      title={t('correctTitle')}
      description={t('correctBody')}
      schema={z.extend(personalSchema, {
        name: bothLanguages(),
        institutionalId: shortCode(),
        reason: text(limits.reason),
      })}
      values={{
        ...answersOf(student.personal),
        name: student.name,
        institutionalId: student.institutionalId,
        reason: '',
      }}
      onSubmit={async ({ name, institutionalId, reason, ...personal }) => {
        await change.mutateAsync((id, version) =>
          studentsService.correct(id, { version, reason, name, institutionalId, personal }),
        );
        toast.success(t('done_correct'));
      }}
    >
      <StudentFields rule={() => 'optional'} />
      <TextField
        name="institutionalId"
        label={records('studentId')}
        required
        className="sm:max-w-60"
      />
      <Reason />
    </FormDrawer>
  );
}

/** Sections of one class in one year, each with the shift and campus that tell them apart. */
function useSectionOptions() {
  const localized = useLocalized();
  const reference = useReferenceQuery().data;
  const nameOf = (list: 'shifts' | 'groups', id: string | null | undefined) => {
    const item = reference?.[list].find((row) => row.id === id);
    return item && localized(item.name);
  };
  return (matches: (section: ReferenceItem) => boolean, keep?: string) =>
    (reference?.sections ?? [])
      .filter((item) => matches(item) && (item.status === 'active' || item.id === keep))
      .map((item) => ({
        value: item.id,
        // The name already says the class: "Class 9, Section B".
        label: [
          localized(item.name),
          nameOf('groups', item.groupId),
          nameOf('shifts', item.shiftId),
        ]
          .filter(Boolean)
          .join(', '),
      }));
}

export function ChangeEnrollment({
  student,
  enrollment,
  ...drawer
}: StudentFormProps & { enrollment: Enrollment | null }) {
  const t = useTranslations('Students.enrollment');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const options = useSectionOptions();
  const change = useStudentChange(student);
  if (!enrollment) return null;
  const { placement } = enrollment;
  return (
    <FormDrawer<Omit<EnrollmentCorrection, 'version'>>
      {...drawer}
      title={t('changeTitle')}
      description={t('changeBody', {
        class: localized(placement.class.name),
        year: localized(placement.year.name),
      })}
      schema={z.object({ sectionId: choice(), roll: whole(1, 9999), reason: text(limits.reason) })}
      values={{ sectionId: placement.section.id, roll: enrollment.roll, reason: '' }}
      onSubmit={async (values) => {
        await change.mutateAsync((id) =>
          studentsService.correctEnrollment(id, enrollment.id, {
            ...values,
            version: enrollment.version,
          }),
        );
        toast.success(t('changed'));
      }}
    >
      <TwoColumns>
        <SelectField
          name="sectionId"
          label={records('section')}
          required
          options={options(
            (item) => item.yearId === placement.year.id && item.classId === placement.class.id,
            placement.section.id,
          )}
        />
        <NumberField name="roll" label={records('roll')} min={1} max={9999} />
      </TwoColumns>
      <Reason />
    </FormDrawer>
  );
}

interface NewValues extends Omit<StudentEnrollmentInput, 'version'> {
  yearId: string;
  classId: string;
}

export function NewEnrollment({ student, ...drawer }: StudentFormProps) {
  const t = useTranslations('Students.enrollment');
  const change = useStudentChange(student);
  const reference = useReferenceQuery().data;
  if (!reference) return null;
  return (
    <FormDrawer<NewValues>
      {...drawer}
      title={t('newTitle')}
      description={t('newBody')}
      schema={z.object({
        yearId: choice(),
        classId: choice(),
        sectionId: choice(),
        sessionId: maybe(),
        roll: whole(1, 9999),
        reason: text(limits.reason),
      })}
      values={{
        yearId: reference.activeYearId ?? '',
        classId: '',
        sectionId: '',
        sessionId: null,
        roll: 1,
        reason: '',
      }}
      onSubmit={async ({ yearId: _, classId: __, ...values }) => {
        await change.mutateAsync((id, version) =>
          studentsService.enroll(id, { ...values, version }),
        );
        toast.success(t('added'));
      }}
    >
      <NewFields />
      <Reason />
    </FormDrawer>
  );
}

function NewFields() {
  const t = useTranslations('Students.enrollment');
  const records = useTranslations('Records');
  const reference = useReferenceQuery().data!;
  const lookup = useLookup(reference);
  const options = useSectionOptions();
  const { control, setValue } = useFormContext<NewValues>();
  const [yearId, classId] = useWatch({ control, name: ['yearId', 'classId'] });
  const sessionsOf = (year: string, level: string) =>
    reference.sessions.filter(
      (item) => item.yearId === year && item.status === 'active' && item.classIds?.includes(level),
    );
  const sessions = sessionsOf(yearId, classId);
  // A section belongs to a year and a class, so choosing another one starts it again.
  const start = (year: string, level: string) => {
    setValue('sectionId', '');
    setValue('sessionId', sessionsOf(year, level)[0]?.id ?? null);
  };
  return (
    <>
      <TwoColumns>
        <SelectField
          name="yearId"
          label={records('year')}
          required
          options={lookup.options('years', { where: isOpenYear })}
          onChoose={(value) => start(value ?? '', classId)}
        />
        <SelectField
          name="classId"
          label={records('class')}
          required
          options={lookup.options('classes')}
          onChoose={(value) => start(yearId, value ?? '')}
        />
        <SelectField
          name="sectionId"
          label={records('section')}
          hint={classId ? undefined : t('chooseSection')}
          required
          disabled={!classId}
          options={options((item) => item.yearId === yearId && item.classId === classId)}
        />
        <NumberField name="roll" label={records('roll')} min={1} max={9999} />
      </TwoColumns>
      {sessions.length > 0 ? (
        <SelectField
          name="sessionId"
          label={records('session')}
          required
          options={sessions.map((item) => ({ value: item.id, label: lookup.name(item.id) }))}
        />
      ) : null}
    </>
  );
}

const achievementKinds: readonly AchievementKind[] = [
  'academic',
  'sports',
  'culture',
  'service',
  'other',
];

export function AddAchievement({ student, ...drawer }: StudentFormProps) {
  const t = useTranslations('Students.achievements');
  const change = useStudentChange(student);
  const today = useReferenceQuery().data?.today;
  return (
    <FormDrawer<AchievementInput>
      {...drawer}
      title={t('addTitle')}
      description={t('addBody')}
      schema={z.object({
        title: bothLanguages(),
        kind: z.enum(achievementKinds, { error: 'required' }),
        awardedOn: day(),
        note: optionalText(limits.reason),
      })}
      values={{ title: { en: '', bn: '' }, kind: 'academic', awardedOn: '', note: '' }}
      onSubmit={async (values) => {
        await change.mutateAsync((id) => studentsService.addAchievement(id, values));
        toast.success(t('added'));
      }}
    >
      <BothLanguages name="title" label={t('name')} />
      <TwoColumns>
        <SelectField
          name="kind"
          label={t('kind')}
          required
          options={achievementKinds.map((value) => ({ value, label: t(`kind_${value}`) }))}
        />
        <DateField name="awardedOn" label={t('awardedOn')} max={today} />
      </TwoColumns>
      <TextAreaField name="note" label={t('note')} most={limits.reason} />
    </FormDrawer>
  );
}
