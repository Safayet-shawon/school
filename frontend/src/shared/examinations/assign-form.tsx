'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { examinationService } from '@/api/services/examinations';
import type { MarksRegister } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useExamKeys } from './queries';
import { SelectField, TextAreaField } from '@/shared/forms/fields';
import { choice, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';

const schema = z.object({ teacherId: choice(), reason: text(limits.reason) });

/** Hands a register to a teacher who may enter marks for this subject and section. */
export function AssignForm({
  register: { summary, teachers },
  open,
  onOpenChange,
}: {
  register: MarksRegister;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Examinations.marks');
  const keys = useExamKeys();
  const localized = useLocalized();
  const keyFor = useSubmissionKey();
  const assign = useChange(
    (values: z.infer<typeof schema>) =>
      examinationService.assignTeacher(summary.id, {
        ...values,
        version: summary.version,
        submissionKey: keyFor([summary.version, values]),
      }),
    keys.register(summary.id),
  );
  return (
    <FormDrawer<z.infer<typeof schema>>
      open={open}
      onOpenChange={onOpenChange}
      title={t(summary.teacher ? 'changeTeacher' : 'assignTeacher')}
      description={t('assignBody')}
      schema={schema}
      values={{ teacherId: '', reason: '' }}
      onSubmit={(values) => assign.mutateAsync(values).then(() => toast.success(t('assigned')))}
    >
      <SelectField
        name="teacherId"
        label={t('teacher')}
        required
        options={teachers
          .filter((teacher) => teacher.id !== summary.teacher?.id)
          .map((teacher) => ({ value: teacher.id, label: localized(teacher.name) }))}
      />
      <TextAreaField name="reason" label={t('why')} required most={limits.reason} />
    </FormDrawer>
  );
}
