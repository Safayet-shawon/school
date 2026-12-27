'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { admissionsService } from '@/api/services/admissions';
import type { ApplicantDetails, Application, DocumentKind } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { StudentFields } from '@/shared/student-records/student-fields';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { limits } from '@/shared/academic-planning/limits';
import { ChecksField, DateField, RadioField, TextAreaField, TextField } from '../kit/fields';
import { FormDrawer } from '../kit/form-drawer';
import { useReferenceQuery } from '../kit/queries';
import { bothLanguages, day, ids, optionalText, text } from '../kit/schemas';
import { answersOf, personalSchema } from '../students/personal-rules';
import { useApplicationChange } from './queries';

interface ApplicationFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  application: Application;
}

export function AskForm({ application, ...drawer }: ApplicationFormProps) {
  const t = useTranslations('Admission.application');
  const words = useRecordWords();
  const change = useApplicationChange(application);
  return (
    <FormDrawer<{ message: string; documents: DocumentKind[] }>
      {...drawer}
      title={t('askTitle')}
      description={t('askBody')}
      schema={z.object({ message: text(limits.reason), documents: ids() })}
      values={{ message: '', documents: application.missingDocuments }}
      submitLabel={t('send')}
      onSubmit={async (values) => {
        await change.mutateAsync((id, version) =>
          admissionsService.review(id, { ...values, version, step: 'ask' }),
        );
        toast.success(t('done_ask'));
      }}
    >
      <TextAreaField
        name="message"
        label={t('message')}
        hint={t('messageHint')}
        required
        most={limits.reason}
      />
      <ChecksField
        name="documents"
        label={t('askFiles')}
        options={application.asks.documents.map(({ kind }) => ({
          value: kind,
          label: words.document(kind),
        }))}
      />
    </FormDrawer>
  );
}

export function ScheduleForm({ application, ...drawer }: ApplicationFormProps) {
  const t = useTranslations('Admission.application');
  const change = useApplicationChange(application);
  const today = useReferenceQuery().data?.today;
  return (
    <FormDrawer<{ heldOn: string; note: string }>
      {...drawer}
      title={t('scheduleTitle')}
      description={t('scheduleBody')}
      schema={z.object({ heldOn: day(), note: optionalText(limits.reason) })}
      values={{ heldOn: '', note: '' }}
      onSubmit={async (values) => {
        await change.mutateAsync((id, version) =>
          admissionsService.schedule(id, { ...values, version }),
        );
        toast.success(t('done_schedule'));
      }}
    >
      <DateField name="heldOn" label={t('heldOn')} min={today} />
      <TextAreaField name="note" label={t('note')} most={limits.reason} />
    </FormDrawer>
  );
}

interface ResultValues {
  status: 'completed' | 'absent';
  score: string;
  note: string;
}

export function ResultForm({ application, ...drawer }: ApplicationFormProps) {
  const t = useTranslations('Admission.application');
  const change = useApplicationChange(application);
  const planned = application.assessments.find((item) => item.status === 'scheduled');
  return (
    <FormDrawer<ResultValues>
      {...drawer}
      title={t('recordTitle')}
      description={t('recordBody')}
      schema={z.object({
        status: z.enum(['completed', 'absent'], { error: 'required' }),
        score: z.string().check(z.trim(), z.regex(/^(100|\d{1,2})?$/, 'score')),
        note: optionalText(limits.reason),
      })}
      values={{ status: 'completed', score: '', note: planned?.note ?? '' }}
      onSubmit={async ({ status, score, note }) => {
        if (!planned) return;
        await change.mutateAsync((id, version) =>
          admissionsService.recordAssessment(id, planned.id, {
            version,
            status,
            score: status === 'completed' && score ? Number(score) : null,
            note,
          }),
        );
        toast.success(t('done_record'));
      }}
    >
      <ResultFields />
    </FormDrawer>
  );
}

function ResultFields() {
  const t = useTranslations('Admission.application');
  const { control } = useFormContext<ResultValues>();
  const status = useWatch({ control, name: 'status' });
  return (
    <>
      <RadioField
        name="status"
        label={t('came')}
        required
        columns="grid-cols-2"
        options={(['completed', 'absent'] as const).map((value) => ({
          value,
          label: t(`came_${value}`),
        }))}
      />
      {status === 'completed' ? (
        <TextField
          name="score"
          label={t('score')}
          hint={t('scoreHint')}
          inputMode="numeric"
          className="sm:max-w-52"
        />
      ) : null}
      <TextAreaField name="note" label={t('note')} most={limits.reason} />
    </>
  );
}

export function CorrectForm({ application, ...drawer }: ApplicationFormProps) {
  const t = useTranslations('Admission.application');
  const words = useTranslations('Admin.common');
  const change = useApplicationChange(application);
  const rules = new Map(application.asks.fields.map(({ field, rule }) => [field, rule]));
  return (
    <FormDrawer<ApplicantDetails & { reason: string }>
      {...drawer}
      title={t('correctTitle')}
      description={t('correctBody')}
      schema={z.extend(personalSchema, { name: bothLanguages(), reason: text(limits.reason) })}
      values={{ ...answersOf(application.student), name: application.student.name, reason: '' }}
      onSubmit={async ({ reason, ...student }) => {
        await change.mutateAsync((id, version) =>
          admissionsService.correct(id, { version, reason, student }),
        );
        toast.success(t('done_correct'));
      }}
    >
      <StudentFields rule={(field) => rules.get(field) ?? 'hidden'} />
      <TextField
        name="reason"
        label={words('reason')}
        hint={words('reasonHint')}
        required
        most={limits.reason}
      />
    </FormDrawer>
  );
}
