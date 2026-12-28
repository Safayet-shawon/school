'use client';

import { useTranslations } from 'next-intl';
import { useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { curriculumService } from '@/api/services/planning';
import type { ChapterProgress, SyllabusChapter } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { ChecksField, NumberField, RadioField, TextAreaField } from '@/shared/forms/fields';
import { ids, optionalText, whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { limits } from '../limits';
import { useChange } from '../queries';

export const progressStatuses = [
  'not_started',
  'in_progress',
  'completed',
  'needs_revision',
] as const;

const schema = z.object({
  status: z.enum(progressStatuses),
  topicIds: ids(),
  lessonsTaught: whole(0, 200),
  note: optionalText(limits.reason),
});
type Values = z.infer<typeof schema>;

interface ProgressFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  curriculumId: string;
  sectionId: string;
  chapter: SyllabusChapter;
  progress: ChapterProgress;
  /** What a lesson record says already. It is only filled in, never saved by itself. */
  suggested?: Pick<Values, 'status' | 'topicIds' | 'lessonsTaught'>;
}

/** What a section has reached in one chapter. Every entry stays in its history. */
export function ProgressForm({
  open,
  onOpenChange,
  curriculumId,
  sectionId,
  chapter,
  progress,
  suggested,
}: ProgressFormProps) {
  const t = useTranslations('Planning.syllabus');
  const localized = useLocalized();
  const save = useChange((values: Values) =>
    curriculumService.saveProgress(curriculumId, {
      ...values,
      sectionId,
      chapterId: chapter.id,
      version: progress.version,
    }),
  );
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('updateProgress')}
      description={localized(chapter.title)}
      schema={schema}
      values={{
        status: suggested?.status ?? progress.status,
        // Topics that a newer version of the syllabus dropped no longer count.
        topicIds: (suggested ?? progress).topicIds.filter((id) =>
          chapter.topics.some((item) => item.id === id),
        ),
        lessonsTaught: (suggested ?? progress).lessonsTaught,
        note: '',
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('progressSaved'));
      }}
    >
      <Fields chapter={chapter} />
    </FormDrawer>
  );
}

function Fields({ chapter }: { chapter: SyllabusChapter }) {
  const t = useTranslations('Planning.syllabus');
  const status = useTranslations('Admin.status');
  const localized = useLocalized();
  const { setValue } = useFormContext<Values>();
  return (
    <>
      <RadioField
        name="status"
        label={t('status')}
        required
        options={progressStatuses.map((value) => ({ value, label: status(value) }))}
        onChoose={(value) => {
          if (value === 'completed') {
            setValue(
              'topicIds',
              chapter.topics.map((topic) => topic.id),
            );
          } else if (value === 'not_started') {
            setValue('topicIds', []);
            setValue('lessonsTaught', 0);
          }
        }}
      />
      <NumberField
        name="lessonsTaught"
        label={t('lessonsTaught')}
        hint={t('lessonCount', { count: chapter.plannedLessons })}
        min={0}
        max={200}
      />
      {chapter.topics.length > 0 ? (
        <ChecksField
          name="topicIds"
          label={t('topicsDone')}
          options={chapter.topics.map((topic) => ({
            value: topic.id,
            label: localized(topic.title),
          }))}
        />
      ) : null}
      <TextAreaField name="note" label={t('note')} most={limits.reason} />
    </>
  );
}
