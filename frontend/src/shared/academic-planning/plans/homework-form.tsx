'use client';

import { FileText, Paperclip, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { planningService } from '@/api/services/planning';
import type { Homework, HomeworkFile, LessonPlan, PlanningOptions } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { FieldError } from '@/design-system/components/field';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import {
  DateField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { choice, day, maybe, optionalText, text } from '@/shared/forms/schemas';
import { useErrorText } from '@/shared/forms/use-error-text';
import { FormDrawer } from '@/shared/records/form-drawer';
import { limits } from '../limits';
import { useChange, useLessonPlans } from '../queries';
import { CourseFields, courseIds, courseKey, findCourse, usualTeacher } from './course-fields';

const fileTypes = ['application/pdf', 'image/jpeg', 'image/png'] as const;

const shape = z.object({
  kind: z.enum(['homework', 'classwork']),
  title: text(120),
  instructions: text(limits.instructions),
  course: choice(),
  teacherId: choice(),
  chapterId: maybe(),
  lessonPlanId: maybe(),
  assignedOn: day(),
  dueOn: day(),
  files: z.array(z.custom<HomeworkFile>()),
  reason: optionalText(limits.reason),
});
type Values = z.infer<typeof shape>;

const inOrder = z.refine<Values>(
  (value) => !value.assignedOn || !value.dueOn || value.dueOn >= value.assignedOn,
  { error: 'range', path: ['dueOn'] },
);
const schema = shape.check(inOrder);
/** Families may have read it already, so a change says why. */
const amended = shape.check(
  inOrder,
  z.refine((value) => value.reason !== '', { error: 'required', path: ['reason'] }),
);

interface HomeworkFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: PlanningOptions;
  homework: Homework | null;
  /** The lesson plan it belongs to, when it is started from there. */
  plan?: LessonPlan | null;
  start: { course?: string; date?: string };
}

export function HomeworkForm({
  open,
  onOpenChange,
  options,
  homework,
  plan,
  start,
}: HomeworkFormProps) {
  const t = useTranslations('Planning.plans');
  const userId = useWorkspace().session.user.id;
  const published = homework?.status === 'published';
  const save = useChange(({ course, reason, ...values }: Values) => {
    const body = { ...values, ...courseIds(course) };
    return homework
      ? planningService.saveHomework(homework.id, { ...body, reason, version: homework.version })
      : planningService.createHomework(body);
  });
  const course = plan
    ? courseKey(plan.section.id, plan.subject.id)
    : (start.course ??
      (options.courses.length === 1
        ? courseKey(options.courses[0]!.section.id, options.courses[0]!.subject.id)
        : ''));
  const values: Values = homework
    ? {
        kind: homework.kind,
        title: homework.title,
        instructions: homework.instructions,
        course: courseKey(homework.section.id, homework.subject.id),
        teacherId: homework.teacher.id,
        chapterId: homework.chapter?.id ?? null,
        lessonPlanId: homework.lessonPlan?.id ?? null,
        assignedOn: homework.assignedOn,
        dueOn: homework.dueOn,
        files: homework.files,
        reason: '',
      }
    : {
        kind: 'homework',
        title: '',
        instructions: '',
        course,
        teacherId: plan?.teacher.id ?? usualTeacher(findCourse(options.courses, course), userId),
        chapterId: plan?.chapter?.id ?? null,
        lessonPlanId: plan?.id ?? null,
        assignedOn: plan?.date ?? start.date ?? options.today,
        dueOn: '',
        files: [],
        reason: '',
      };
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t(homework ? 'editHomework' : 'newHomework')}
      description={t(published ? 'amendBody' : 'draftBody')}
      schema={published ? amended : schema}
      values={values}
      submitLabel={homework ? undefined : t('saveDraft')}
      onSubmit={async (next) => {
        await save.mutateAsync(next);
        toast.success(t('homeworkSaved'));
      }}
    >
      <Fields options={options} homework={homework} plan={plan} userId={userId} />
      {published ? (
        <TextAreaField
          name="reason"
          label={t('amendReason')}
          hint={t('amendHint')}
          required
          most={limits.reason}
        />
      ) : null}
    </FormDrawer>
  );
}

function Fields({
  options,
  homework,
  plan,
  userId,
}: Pick<HomeworkFormProps, 'options' | 'homework' | 'plan'> & { userId: string }) {
  const t = useTranslations('Planning.plans');
  const { watch, setValue } = useFormContext<Values>();
  const { sectionId, subjectId } = courseIds(watch('course'));
  const plans = useLessonPlans({ sectionId, subjectId, page: 1, pageSize: 50 });
  const own = homework?.lessonPlan ?? plan;
  const choices = sectionId
    ? (plans.data?.items ?? [])
        .filter((item) => item.section.id === sectionId && item.subject.id === subjectId)
        .map((item) => ({ value: item.id, label: item.title }))
    : [];
  if (own && watch('lessonPlanId') === own.id && !choices.some((item) => item.value === own.id)) {
    choices.unshift({ value: own.id, label: own.title });
  }
  return (
    <>
      <RadioField
        name="kind"
        label={t('kind')}
        required
        options={[
          { value: 'homework', label: t('homework') },
          { value: 'classwork', label: t('classwork') },
        ]}
      />
      <CourseFields
        courses={options.courses}
        userId={userId}
        before={homework ?? plan}
        onCourse={() => setValue('lessonPlanId', null)}
      />
      <SelectField
        name="lessonPlanId"
        label={t('forPlan')}
        noneLabel={t('noPlan')}
        options={choices}
      />
      <TextField name="title" label={t('homeworkTitle')} required />
      <TextAreaField
        name="instructions"
        label={t('instructions')}
        required
        most={limits.instructions}
      />
      <TwoColumns>
        <DateField name="assignedOn" label={t('assignedOn')} />
        <DateField name="dueOn" label={t('dueOn')} />
      </TwoColumns>
      <Files />
    </>
  );
}

/** Only the name, type and size are kept. Storing files belongs to the future back end. */
function Files() {
  const t = useTranslations('Planning.plans');
  const words = useErrorText();
  const format = useFormat();
  const input = useRef<HTMLInputElement>(null);
  const [refused, setRefused] = useState<readonly string[]>([]);
  const { watch, setValue, formState } = useFormContext<Values>();
  const files = watch('files');
  const add = (chosen: FileList | null) => {
    const next = [...files];
    const left: string[] = [];
    for (const { name, type, size } of chosen ?? []) {
      const contentType = fileTypes.find((item) => item === type);
      const fits =
        size > 0 &&
        size <= limits.fileBytes &&
        name.length <= limits.name &&
        next.length < limits.files;
      if (contentType && fits) next.push({ name, contentType, size });
      else left.push(name);
    }
    // Whatever was not added is named, so nobody believes it is there.
    setRefused(left);
    setValue('files', next, { shouldDirty: true });
    if (input.current) input.current.value = '';
  };
  return (
    <fieldset>
      <legend className="text-label font-semibold">{t('files')}</legend>
      <p className="text-caption text-ink-muted">{t('filesHint')}</p>
      {files.length > 0 ? (
        <ul className="mt-2 divide-y divide-line rounded-control border border-line">
          {files.map((file, index) => (
            <li key={`${file.name} ${index}`} className="flex items-center gap-3 py-1 pr-1 pl-3">
              <FileText className="size-4 shrink-0 text-ink-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <span className="text-caption text-ink-muted">
                {t('kilobytes', { size: format.number(Math.max(1, Math.round(file.size / 1024))) })}
              </span>
              <IconButton
                label={t('removeFile', { name: file.name })}
                onClick={() =>
                  setValue(
                    'files',
                    files.filter((_, at) => at !== index),
                    { shouldDirty: true },
                  )
                }
              >
                <X aria-hidden />
              </IconButton>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        ref={input}
        type="file"
        multiple
        accept={fileTypes.join()}
        aria-label={t('files')}
        tabIndex={-1}
        className="sr-only"
        onChange={(event) => add(event.target.files)}
      />
      <Button
        variant="secondary"
        size="sm"
        className="mt-2"
        disabled={files.length >= limits.files}
        onClick={() => input.current?.click()}
      >
        <Paperclip aria-hidden />
        {t('addFile')}
      </Button>
      <FieldError
        message={
          refused.length > 0
            ? t('filesRefused', { names: refused.join(', ') })
            : words(formState.errors.files?.message as string)
        }
      />
    </fieldset>
  );
}
