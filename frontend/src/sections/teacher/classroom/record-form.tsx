'use client';

import { useTranslations } from 'next-intl';
import { useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { teachingService } from '@/api/services/teaching';
import type { Classroom, SyllabusTopic } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { limits } from '@/shared/academic-planning/limits';
import { useChange, useSyllabus } from '@/shared/academic-planning/queries';
import { CheckField, ChecksField, SelectField, TextAreaField } from '@/shared/forms/fields';
import { ids, maybe, optionalText } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';

const schema = z
  .object({
    chapterId: maybe(),
    topicIds: ids(),
    taught: optionalText(limits.taught),
    notes: optionalText(limits.lessonNotes),
    completed: z.boolean(),
  })
  .check(
    z.refine((value) => !value.completed || value.taught.trim() !== '', {
      error: 'required',
      path: ['taught'],
    }),
  );
type Values = z.infer<typeof schema>;

interface ChapterChoice {
  id: string;
  title: { en: string; bn: string };
  topics: readonly SyllabusTopic[];
}

interface RecordFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classroom: Classroom;
  /** Whether the lesson has just been finished for the first time. */
  onSaved: (first: boolean) => void;
}

/** What was taught. The syllabus is not touched by it: the teacher updates that on purpose. */
export function RecordForm({ open, onOpenChange, classroom, onSaved }: RecordFormProps) {
  const t = useTranslations('Teaching.classroom');
  const { lesson, record, plan, syllabus } = classroom;
  const localized = useLocalized();
  const save = useChange((values: Values) =>
    teachingService.saveRecord(lesson.id, { ...values, version: record?.version ?? 0 }),
  );
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t(record ? 'editRecord' : 'addRecord')}
      description={`${localized(lesson.subject.name)}, ${localized(lesson.section.name)}`}
      schema={schema}
      values={
        record
          ? {
              chapterId: record.chapter?.id ?? null,
              topicIds: record.topics.map((topic) => topic.id),
              taught: record.taught,
              notes: record.notes,
              completed: record.completed,
            }
          : {
              // The plan says what was meant to be taught. The teacher confirms or changes it.
              chapterId: plan?.chapter?.id ?? syllabus?.current?.chapter.id ?? null,
              topicIds: [],
              taught: '',
              notes: '',
              completed: false,
            }
      }
      onSubmit={async (values) => {
        const { record: saved } = await save.mutateAsync(values);
        toast.success(t(saved?.completed ? 'recordCompleted' : 'recordSaved'));
        const first = Boolean(saved?.completed && saved.chapter && !record?.completed);
        // After the drawer has closed by itself, so that the next one is not closed with it.
        setTimeout(() => onSaved(first), 0);
      }}
    >
      {syllabus ? (
        <WithChapters curriculumId={syllabus.curriculumId} classroom={classroom} />
      ) : (
        <Fields chapters={[]} />
      )}
    </FormDrawer>
  );
}

function WithChapters({
  curriculumId,
  classroom: { syllabus, record, plan },
}: {
  curriculumId: string;
  classroom: Classroom;
}) {
  const all = useSyllabus(curriculumId).data?.chapters;
  // Until the whole syllabus has come, the chapters the page already knows can be chosen.
  const known: ChapterChoice[] = [syllabus?.current, syllabus?.next].flatMap((item) =>
    item ? [{ ...item.chapter, topics: [...item.taught, ...item.left] }] : [],
  );
  const chapters: ChapterChoice[] = [...(all ?? known)];
  for (const item of [record, plan]) {
    const chapter = item?.chapter;
    if (chapter && !chapters.some(({ id }) => id === chapter.id)) {
      chapters.push({ ...chapter, topics: item.topics });
    }
  }
  return <Fields chapters={chapters} />;
}

function Fields({ chapters }: { chapters: readonly ChapterChoice[] }) {
  const t = useTranslations('Teaching.classroom');
  const plans = useTranslations('Planning.plans');
  const localized = useLocalized();
  const { watch, setValue } = useFormContext<Values>();
  const chapter = chapters.find((item) => item.id === watch('chapterId'));
  return (
    <>
      {chapters.length > 0 ? (
        <SelectField
          name="chapterId"
          label={plans('chapter')}
          noneLabel={plans('noChapter')}
          options={chapters.map((item) => ({ value: item.id, label: localized(item.title) }))}
          onChoose={() => setValue('topicIds', [])}
        />
      ) : null}
      {chapter && chapter.topics.length > 0 ? (
        <ChecksField
          name="topicIds"
          label={t('coveredTopics')}
          options={chapter.topics.map((topic) => ({
            value: topic.id,
            label: localized(topic.title),
          }))}
        />
      ) : null}
      <TextAreaField
        name="taught"
        label={t('taught')}
        hint={t('taughtHint')}
        most={limits.taught}
        required={watch('completed')}
      />
      <TextAreaField
        name="notes"
        label={t('notes')}
        hint={t('notesHint')}
        most={limits.lessonNotes}
      />
      <CheckField name="completed" label={t('markCompleted')} hint={t('markCompletedHint')} />
    </>
  );
}
