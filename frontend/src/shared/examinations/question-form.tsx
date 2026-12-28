'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { examinationService } from '@/api/services/examinations';
import type { ExamOptions, Question, QuestionInput } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import {
  CheckField,
  NumberField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { choice, maybe, optionalText, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { choicesOf, difficulties, questionKinds } from './question-choices';

type Values = Omit<QuestionInput, 'version' | 'submissionKey'>;

const schema = z
  .object({
    subjectId: choice(),
    classId: choice(),
    chapterId: maybe(),
    topic: text(),
    kind: z.enum(questionKinds),
    marks: z.number('number').check(z.gt(0, 'number'), z.lte(100, 'number')),
    difficulty: z.enum(difficulties),
    text: text(limits.question),
    options: z.array(z.object({ text: text(limits.option), correct: z.boolean() })),
    answer: optionalText(limits.question),
    guideline: optionalText(limits.guideline),
  })
  .check(
    z.refine((value) => value.kind !== 'mcq' || value.options.length >= 2, {
      error: 'too_few',
      path: ['kind'],
    }),
    z.refine(
      (value) =>
        value.kind !== 'mcq' || value.options.filter((option) => option.correct).length === 1,
      { error: 'one_correct', path: ['kind'] },
    ),
  );

/** One question. Changing it later adds a revision, so a printed paper keeps its own words. */
export function QuestionForm({
  open,
  onOpenChange,
  question,
  options,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  question: Question | null;
  options: ExamOptions;
}) {
  const t = useTranslations('Examinations.questions');
  const keyFor = useSubmissionKey();
  const save = useChange((values: Values) => {
    const content = { ...values, options: values.kind === 'mcq' ? values.options : [] };
    const body = { ...content, submissionKey: keyFor([question?.version, content]) };
    return question
      ? examinationService.changeQuestion(question.id, { ...body, version: question.version })
      : examinationService.addQuestion(body);
  });
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t(question ? 'editTitle' : 'add')}
      description={t(question ? 'editBody' : 'addBody')}
      schema={schema}
      values={
        question?.content ?? {
          subjectId: '',
          classId: '',
          chapterId: null,
          topic: '',
          kind: 'short',
          marks: 1,
          difficulty: 'medium',
          text: '',
          options: [],
          answer: '',
          guideline: '',
        }
      }
      onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('saved')))}
    >
      <Fields options={options} />
    </FormDrawer>
  );
}

function Fields({ options }: { options: ExamOptions }) {
  const t = useTranslations('Examinations.questions');
  const words = useTranslations('Examinations');
  const localized = useLocalized();
  const form = useFormContext<Values>();
  const { subjectId, classId, kind } = useWatch<Values>();
  const choices = choicesOf(options);
  const rows = useFieldArray({ control: form.control, name: 'options' });
  const named = (items: readonly { id: string; name: Parameters<typeof localized>[0] }[]) =>
    items.map(({ id, name }) => ({ value: id, label: localized(name) }));
  // A chapter belongs to one subject of one class, so another choice empties it.
  const reset = () => form.setValue('chapterId', null);
  return (
    <>
      <TwoColumns>
        <SelectField
          name="classId"
          label={words('class')}
          required
          options={named(choices.classes)}
          onChoose={reset}
        />
        <SelectField
          name="subjectId"
          label={words('subject')}
          required
          options={named(choices.subjects)}
          onChoose={reset}
        />
        <SelectField
          name="chapterId"
          label={t('chapter')}
          noneLabel={t('noChapter')}
          options={named(
            options.chapters.filter(
              (row) => row.subjectId === subjectId && row.classId === classId,
            ),
          )}
        />
        <TextField name="topic" label={t('topic')} required maxLength={120} />
        <SelectField
          name="kind"
          label={t('kind')}
          required
          options={questionKinds.map((value) => ({ value, label: words(`questionKind.${value}`) }))}
        />
        <SelectField
          name="difficulty"
          label={t('difficulty')}
          required
          options={difficulties.map((value) => ({ value, label: words(`difficulty.${value}`) }))}
        />
        <NumberField name="marks" label={t('marks')} inputMode="decimal" step="any" min={0} />
      </TwoColumns>
      <TextAreaField name="text" label={t('text')} required most={limits.question} />
      {kind === 'mcq' ? (
        <fieldset className="grid gap-3">
          <legend className="text-label font-semibold">{t('choices')}</legend>
          <p className="text-caption text-ink-muted">{t('choicesHint')}</p>
          {rows.fields.map((row, index) => (
            <div key={row.id} className="rounded-control border border-line p-3">
              <div className="flex items-end gap-2">
                <TextField
                  name={`options.${index}.text`}
                  label={t('choiceNumber', { number: index + 1 })}
                  required
                  className="flex-1"
                />
                <IconButton
                  type="button"
                  label={t('removeChoice', { number: index + 1 })}
                  onClick={() => rows.remove(index)}
                >
                  <Trash2 aria-hidden />
                </IconButton>
              </div>
              <CheckField name={`options.${index}.correct`} label={t('isRight')} />
            </div>
          ))}
          {rows.fields.length < 6 ? (
            <Button
              type="button"
              variant="secondary"
              className="w-fit"
              onClick={() => rows.append({ text: '', correct: false })}
            >
              <Plus aria-hidden />
              {t('addChoice')}
            </Button>
          ) : null}
        </fieldset>
      ) : null}
      <TextAreaField name="answer" label={t('answer')} most={limits.question} />
      <TextAreaField name="guideline" label={t('guideline')} most={limits.guideline} />
    </>
  );
}
