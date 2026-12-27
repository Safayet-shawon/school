'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFieldArray, useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { ApiProblem, toProblem } from '@/api/problem';
import { curriculumService } from '@/api/services/planning';
import type { AcademicReference, Curriculum, SyllabusChapter } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import {
  BothLanguages,
  DateField,
  NumberField,
  SelectField,
  TextAreaField,
  TwoColumns,
} from '@/shared/forms/fields';
import { bothLanguages, choice, day, optionalText, whole } from '@/shared/forms/schemas';
import { useErrorText } from '@/shared/forms/use-error-text';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import type { Lookup } from '@/shared/records/reference';
import { limits } from '../limits';
import { useChange } from '../queries';

const shape = z.object({
  title: bothLanguages(),
  termId: choice(),
  objectives: optionalText(limits.objectives),
  topics: z
    .array(z.object({ id: z.string(), title: bothLanguages() }))
    .check(z.maxLength(limits.topics, 'too_many_topics')),
  plannedLessons: whole(1, 100),
  targetDate: day(),
});
type Values = z.infer<typeof shape>;

interface ChapterFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reference: AcademicReference;
  lookup: Lookup;
  syllabus: Curriculum;
  /** The place of the chapter in the list, or the end of the list for a new one. */
  index: number;
}

export function ChapterForm({
  open,
  onOpenChange,
  reference,
  lookup,
  syllabus,
  index,
}: ChapterFormProps) {
  const t = useTranslations('Planning.syllabus');
  const chapter = syllabus.chapters[index];
  const terms = reference.terms.filter((term) => term.yearId === syllabus.yearId);
  const schema = shape.check(
    z.refine(
      (value) => {
        const term = terms.find((item) => item.id === value.termId);
        return (
          !term?.startsOn ||
          !term.endsOn ||
          (value.targetDate >= term.startsOn && value.targetDate <= term.endsOn)
        );
      },
      { error: 'outside_term', path: ['targetDate'] },
    ),
  );
  const save = useChange((values: Values) => {
    const next: SyllabusChapter = { id: chapter?.id ?? '', ...values };
    return curriculumService.save(syllabus.id, {
      version: syllabus.version,
      chapters: chapter
        ? syllabus.chapters.map((item, at) => (at === index ? next : item))
        : [...syllabus.chapters, next],
    });
  });
  const last = syllabus.chapters.at(-1);
  const values: Values = chapter ?? {
    title: { en: '', bn: '' },
    termId: last?.termId ?? terms[0]?.id ?? '',
    objectives: '',
    topics: [],
    plannedLessons: last?.plannedLessons ?? 10,
    targetDate: '',
  };
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t(chapter ? 'editChapter' : 'newChapter')}
      schema={schema}
      values={values}
      onSubmit={async (next) => {
        try {
          await save.mutateAsync(next);
        } catch (error) {
          // The API names the place in the whole list. This form holds one chapter of it.
          const { status, code, message, fields } = toProblem(error);
          throw new ApiProblem({
            status,
            code,
            title: message,
            fields: Object.fromEntries(
              Object.entries(fields).map(([field, reason]) => [
                field.replace(`chapters.${index}.`, ''),
                reason,
              ]),
            ),
          });
        }
        toast.success(t('chapterSaved'));
      }}
    >
      <BothLanguages name="title" label={t('chapterName')} />
      <SelectField
        name="termId"
        label={t('term')}
        required
        options={lookup.options('terms', {
          where: (term) => term.yearId === syllabus.yearId,
          keep: chapter?.termId,
        })}
      />
      <TwoColumns>
        <NumberField
          name="plannedLessons"
          label={t('plannedLessons')}
          hint={t('plannedLessonsHint')}
          min={1}
          max={100}
        />
        <TargetDate reference={reference} />
      </TwoColumns>
      <TextAreaField
        name="objectives"
        label={t('objectives')}
        hint={t('objectivesHint')}
        most={limits.objectives}
      />
      <Topics />
    </FormDrawer>
  );
}

function TargetDate({ reference }: { reference: AcademicReference }) {
  const t = useTranslations('Planning.syllabus');
  const dates = useDates();
  const termId = useFormContext<Values>().watch('termId');
  const term = reference.terms.find((item) => item.id === termId);
  return (
    <DateField
      name="targetDate"
      label={t('targetDate')}
      hint={term?.startsOn && term.endsOn ? dates.range(term.startsOn, term.endsOn) : undefined}
      min={term?.startsOn}
      max={term?.endsOn}
    />
  );
}

function Topics() {
  const t = useTranslations('Planning.syllabus');
  const format = useFormat();
  const words = useErrorText();
  const { control } = useFormContext<Values>();
  const { fields, append, remove, move } = useFieldArray({
    control,
    name: 'topics',
    keyName: 'key',
  });
  return (
    <fieldset>
      <legend className="font-semibold">{t('topics')}</legend>
      <ol className="mt-2 grid gap-3">
        {fields.map((field, index) => {
          const number = format.number(index + 1);
          return (
            <li key={field.key} className="rounded-control border border-line bg-canvas p-3">
              <div className="flex items-center justify-between">
                <span className="text-label font-semibold">{t('topicNumber', { number })}</span>
                <span className="flex">
                  <IconButton
                    label={t('moveUp', { name: t('topicNumber', { number }) })}
                    disabled={index === 0}
                    onClick={() => move(index, index - 1)}
                  >
                    <ArrowUp aria-hidden />
                  </IconButton>
                  <IconButton
                    label={t('moveDown', { name: t('topicNumber', { number }) })}
                    disabled={index === fields.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <ArrowDown aria-hidden />
                  </IconButton>
                  <IconButton
                    label={t('remove', { name: t('topicNumber', { number }) })}
                    onClick={() => remove(index)}
                  >
                    <Trash2 aria-hidden />
                  </IconButton>
                </span>
              </div>
              <BothLanguages name={`topics.${index}.title`} label={t('topicName')} />
            </li>
          );
        })}
      </ol>
      <Button
        variant="secondary"
        size="sm"
        className="mt-3"
        disabled={fields.length >= limits.topics}
        onClick={() => append({ id: '', title: { en: '', bn: '' } })}
      >
        <Plus aria-hidden />
        {t('addTopic')}
      </Button>
      {fields.length >= limits.topics ? (
        <p role="status" className="mt-2 text-caption text-ink-muted">
          {words('too_many_topics')}
        </p>
      ) : null}
    </fieldset>
  );
}
