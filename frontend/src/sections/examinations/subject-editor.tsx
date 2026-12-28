'use client';

import { CopyCheck, Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { ExamOptions, ExamSubjectInput } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Checkbox } from '@/design-system/components/choice';
import { Field } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import {
  coursesFor,
  nameOfPart,
  newPart,
  partKinds,
  subjectOf,
  withPartsOf,
} from './exam-subjects';

export type SubjectErrors = (path: string) => string | undefined;

/** The subjects of every class with their parts and marks. One is opened at a time to change it. */
export function SubjectEditor({
  options,
  yearId,
  sectionIds,
  subjects,
  weighted,
  onChange,
  errorAt,
}: {
  options: ExamOptions;
  yearId: string;
  sectionIds: readonly string[];
  subjects: ExamSubjectInput[];
  /** Whether the chosen rules count some subjects more than others. */
  weighted: boolean;
  onChange: (subjects: ExamSubjectInput[]) => void;
  errorAt: SubjectErrors;
}) {
  const t = useTranslations('Examinations.setup');
  const localized = useLocalized();
  const format = useFormat();
  const [openId, setOpenId] = useState<string | null>(null);
  const courses = coursesFor(options, yearId, sectionIds);
  const classes = options.classes.filter(({ id }) =>
    courses.some(({ course }) => course.classId === id),
  );
  if (classes.length === 0) return <p className="text-ink-secondary">{t('chooseSectionsFirst')}</p>;
  return (
    <div className="grid gap-6">
      {classes.map((group) => (
        <section key={group.id}>
          <h3 className="mb-1 font-semibold">{localized(group.name)}</h3>
          <ul className="divide-y divide-line border-y border-line">
            {courses
              .filter(({ course }) => course.classId === group.id)
              .map(({ course, sectionIds: own }) => {
                const index = subjects.findIndex(
                  (row) => row.classId === group.id && row.subjectId === course.subject.id,
                );
                const subject = subjects[index];
                const name = localized(course.subject.name);
                const key = `${group.id}_${course.subject.id}`;
                const failed = subject && errorAt(`subjects.${index}`) !== undefined;
                const open = openId === key || failed;
                return (
                  <li key={key} className="py-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-4">
                      <Checkbox
                        label={name}
                        checked={Boolean(subject)}
                        onCheckedChange={(checked) =>
                          onChange(
                            checked
                              ? [...subjects, subjectOf(course, own)]
                              : subjects.filter((row) => row !== subject),
                          )
                        }
                      />
                      {subject ? (
                        <span className="flex flex-wrap items-center gap-x-3 pl-8 text-label text-ink-secondary sm:pl-0">
                          {subject.components
                            .map(
                              (part) =>
                                `${localized(part.name)} ${format.number(part.maxMarks || 0)}`,
                            )
                            .join(' + ')}
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-expanded={open}
                            onClick={() => setOpenId(openId === key ? null : key)}
                          >
                            {t(open ? 'closeParts' : 'changeParts')}
                            <span className="sr-only">: {name}</span>
                          </Button>
                        </span>
                      ) : null}
                    </div>
                    {subject && open ? (
                      <Parts
                        subject={subject}
                        name={name}
                        weighted={weighted}
                        errorAt={(path) => errorAt(`subjects.${index}.${path}`)}
                        onChange={(next) =>
                          onChange(subjects.map((row) => (row === subject ? next : row)))
                        }
                        onCopy={() =>
                          onChange(
                            subjects.map((row) =>
                              row.classId === group.id && row !== subject
                                ? withPartsOf(subject, row)
                                : row,
                            ),
                          )
                        }
                      />
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}

const numberOf = (value: string) => (value.trim() === '' ? NaN : Number(value));
const maybeNumber = (value: string) => (value.trim() === '' ? null : Number(value));
const shown = (value: number | null) => (value === null || Number.isNaN(value) ? '' : value);

function Parts({
  subject,
  name,
  weighted,
  errorAt,
  onChange,
  onCopy,
}: {
  subject: ExamSubjectInput;
  name: string;
  weighted: boolean;
  errorAt: SubjectErrors;
  onChange: (subject: ExamSubjectInput) => void;
  onCopy: () => void;
}) {
  const t = useTranslations('Examinations.setup');
  const common = useTranslations('Common');
  const byWeight = subject.combine === 'weights';
  const setPart = (at: number, change: Partial<ExamSubjectInput['components'][number]>) =>
    onChange({
      ...subject,
      components: subject.components.map((part, index) =>
        index === at ? { ...part, ...change } : part,
      ),
    });
  return (
    <div className="mb-3 grid gap-4 rounded-card bg-canvas p-3 md:p-4">
      {subject.components.map((part, index) => {
        const at = `components.${index}`;
        return (
          <fieldset key={part.id} className="grid gap-3 border-b border-line pb-4">
            <legend className="sr-only">{t('partOf', { number: index + 1, subject: name })}</legend>
            <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(10rem,2fr)_1fr_1fr_1fr_auto]">
              <Field label={t('partKind')}>
                <Select
                  value={part.kind}
                  onValueChange={(value) => {
                    const kind = value as typeof part.kind;
                    setPart(index, { kind, name: nameOfPart(kind) });
                  }}
                  options={partKinds.map((value) => ({ value, label: t(`kind.${value}`) }))}
                />
              </Field>
              <Field label={t('maxMarks')} required error={errorAt(`${at}.maxMarks`)}>
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={shown(part.maxMarks)}
                  onChange={(event) => setPart(index, { maxMarks: numberOf(event.target.value) })}
                />
              </Field>
              <Field
                label={t('passMarks')}
                optionalText={common('optional')}
                error={errorAt(`${at}.passMarks`)}
              >
                <Input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={shown(part.passMarks)}
                  onChange={(event) =>
                    setPart(index, { passMarks: maybeNumber(event.target.value) })
                  }
                />
              </Field>
              {byWeight ? (
                <Field label={t('share')} required error={errorAt(`${at}.weight`)}>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={shown(part.weight)}
                    onChange={(event) => setPart(index, { weight: numberOf(event.target.value) })}
                  />
                </Field>
              ) : null}
              {subject.components.length > 1 ? (
                <IconButton
                  label={t('removePart', { number: index + 1, subject: name })}
                  className="lg:mt-7"
                  onClick={() =>
                    onChange({
                      ...subject,
                      components: subject.components.filter((row) => row !== part),
                    })
                  }
                >
                  <Trash2 aria-hidden />
                </IconButton>
              ) : null}
            </div>
            {part.kind === 'other' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {(['en', 'bn'] as const).map((language) => (
                  <Field
                    key={language}
                    label={`${t('partName')} (${common(language === 'en' ? 'inEnglish' : 'inBangla')})`}
                    required
                    error={errorAt(`${at}.name.${language}`)}
                  >
                    <Input
                      lang={language}
                      value={part.name[language]}
                      onChange={(event) =>
                        setPart(index, { name: { ...part.name, [language]: event.target.value } })
                      }
                    />
                  </Field>
                ))}
              </div>
            ) : null}
          </fieldset>
        );
      })}
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label={t('combine')} error={errorAt('components')}>
          <Select
            value={subject.combine}
            onValueChange={(value) =>
              onChange({ ...subject, combine: value as ExamSubjectInput['combine'] })
            }
            options={(['marks', 'weights'] as const).map((value) => ({
              value,
              label: t(`combineBy.${value}`),
            }))}
          />
        </Field>
        <Field
          label={t('passPercent')}
          optionalText={common('optional')}
          hint={t('passPercentHint')}
          error={errorAt('passPercent')}
        >
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            value={shown(subject.passPercent)}
            onChange={(event) =>
              onChange({ ...subject, passPercent: maybeNumber(event.target.value) })
            }
          />
        </Field>
        {weighted ? (
          <Field label={t('subjectWeight')} required error={errorAt('weight')}>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              value={shown(subject.weight)}
              onChange={(event) => onChange({ ...subject, weight: numberOf(event.target.value) })}
            />
          </Field>
        ) : null}
      </div>
      <Checkbox
        label={t('optionalSubject')}
        hint={t('optionalSubjectHint')}
        checked={subject.optional}
        onCheckedChange={(checked) => onChange({ ...subject, optional: checked === true })}
      />
      <div className="flex flex-wrap gap-2">
        {subject.components.length < 8 ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              onChange({
                ...subject,
                components: [...subject.components, newPart(subject, 'mcq', 30)],
              })
            }
          >
            <Plus aria-hidden />
            {t('addPart')}
          </Button>
        ) : null}
        <Button variant="secondary" size="sm" onClick={onCopy}>
          <CopyCheck aria-hidden />
          {t('copyParts')}
        </Button>
      </div>
    </div>
  );
}
