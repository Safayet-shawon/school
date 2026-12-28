'use client';

import { useTranslations } from 'next-intl';
import { useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { disciplineService } from '@/api/services/discipline';
import type { AttendanceStudent, CorrectiveTask, TaskVerificationInput } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { RadioField, TextAreaField } from '@/shared/forms/fields';
import { choice, optionalText } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { useSubmissionKey } from './queries';

type Values = Pick<TaskVerificationInput, 'result' | 'note'>;

const schema = z.object({ result: choice(), note: optionalText(limits.reason) }).check(
  z.refine((value) => value.result === 'completed' || value.note !== '', {
    error: 'required',
    path: ['note'],
  }),
);

/** Yes, no, or not today. Nothing is chosen beforehand, so nobody confirms by accident. */
export function VerifyForm({
  task,
  student,
  ...drawer
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: CorrectiveTask;
  student: AttendanceStudent;
}) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const keyFor = useSubmissionKey();
  const save = useChange((body: TaskVerificationInput) => disciplineService.verify(task.id, body));
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t('verifyTitle')}
      description={localized(student.name)}
      schema={schema}
      values={{ result: '' as Values['result'], note: '' }}
      submitLabel={t('saveReview')}
      onSubmit={async (values) => {
        const body = { version: task.version, ...values };
        await save.mutateAsync({ ...body, submissionKey: keyFor(body) });
        toast.success(t('verified'));
      }}
    >
      <div className="rounded-card border border-line p-4">
        <p className="text-label text-ink-secondary">{t('instructions')}</p>
        <p className="break-words">{task.instructions}</p>
      </div>
      <RadioField
        name="result"
        label={t('verifyQuestion')}
        required
        options={[
          { value: 'completed', label: t('answerYes'), hint: t('answerYesHint') },
          { value: 'incomplete', label: t('answerNo'), hint: t('answerNoHint') },
          ...(task.deferralsLeft > 0
            ? [
                {
                  value: 'deferred',
                  label: t('answerLater'),
                  hint: t('answerLaterHint', { count: task.deferralsLeft }),
                },
              ]
            : []),
        ]}
      />
      <Note />
    </FormDrawer>
  );
}

function Note() {
  const t = useTranslations('Discipline');
  const result = useWatch<Values>({ name: 'result' });
  return (
    <TextAreaField
      name="note"
      label={t(result === 'deferred' ? 'whyLater' : 'noteOnWork')}
      required={result === 'incomplete' || result === 'deferred'}
      most={limits.reason}
    />
  );
}
