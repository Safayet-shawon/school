'use client';

import { ArrowLeft, ArrowRight, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { toProblem } from '@/api/problem';
import { aiService } from '@/api/services/ai';
import type { AiOptions, AiPaperConfig, AiPaperPart, QuestionKind } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Checkbox, RadioCards } from '@/design-system/components/choice';
import { Field, FieldError } from '@/design-system/components/field';
import { Input, Textarea } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import {
  aiLimits,
  marksOfPart,
  marksRange,
  plannedMarks,
  plannedQuestions,
  planProblems,
  questionKinds,
  sameMarks,
} from '@/platform/ai/paper-plan';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { Letters } from '@/shared/forms/letters';
import { useErrorText } from '@/shared/forms/use-error-text';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { coursesWith, difficulties, languages, once, purposes } from '../choices';
import { JobPanel, OpenDraft } from '../job-panel';
import { Cost } from '../cost';
import { DemoNotice } from '../parts';
import { useAiOptions } from '../queries';
import { useJobInAddress } from '../use-job-in-address';

const steps = ['place', 'content', 'marks', 'check'] as const;
type Config = AiPaperConfig;
type Errors = Record<string, string | undefined>;
const wholeClass = '*';
const noType = '*';

const start = (language: Config['language']): Config => ({
  classId: '',
  sectionId: null,
  subjectId: '',
  chapterIds: [],
  examTypeId: null,
  purpose: 'class_test',
  examId: null,
  examSubjectId: null,
  totalMarks: 30,
  minutes: 60,
  difficulty: 'mixed',
  language,
  instructions: '',
  parts: [
    { kind: 'mcq', count: 10, marksEach: 1 },
    { kind: 'short', count: 5, marksEach: 2 },
    { kind: 'creative', count: 1, marksEach: 10 },
  ],
});

/** Plans a paper in four steps. Nothing is written before the plan is possible. */
export function PaperWizardPage() {
  const t = useTranslations('Ai.paper');
  const common = useTranslations('Common');
  const options = useAiOptions();
  const [jobId, setJobId] = useJobInAddress();
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <DemoNotice />
      <div className="max-w-4xl">
        {jobId ? (
          <JobPanel
            jobId={jobId}
            open={(job) => <OpenDraft job={job} />}
            again={
              <Button variant="secondary" onClick={() => setJobId(null)}>
                <Plus aria-hidden />
                {t('another')}
              </Button>
            }
          />
        ) : null}
        {/* The form stays below a running job, so a refused or cancelled plan is not typed again. */}
        <div hidden={jobId !== null}>
          <QueryView
            query={options}
            loading={
              <Card className="p-5">
                <SkeletonRows rows={5} label={common('loading')} />
              </Card>
            }
          >
            {(data) =>
              data.courses.some(({ forQuestions }) => forQuestions) ? (
                <Wizard options={data} onStarted={setJobId} />
              ) : (
                <StateMessage
                  icon={Sparkles}
                  title={t('noCourse')}
                  description={t('noCourseBody')}
                />
              )
            }
          </QueryView>
        </div>
      </div>
    </>
  );
}

function Wizard({ options, onStarted }: { options: AiOptions; onStarted: (id: string) => void }) {
  const t = useTranslations('Ai.paper');
  const common = useTranslations('Common');
  const locale = useLocale();
  const format = useFormat();
  const refusal = useRefusal('Ai.errors');
  const keyFor = useSubmissionKey();
  const [step, setStep] = useState(0);
  const [config, setConfig] = useState<Config>(() => start(locale === 'bn' ? 'bn' : 'en'));
  const [errors, setErrors] = useState<Errors>({});
  // The same plan pressed twice is one paper. Asked for again afterwards, it is another.
  const [round, setRound] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const courses = options.courses.filter(({ forQuestions }) => forQuestions);
  const course = coursesWith(courses, {
    classId: config.classId || '-',
    subjectId: config.subjectId || '-',
  })[0];

  // A new step begins at its heading, for the eyes as well as for a screen reader.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  const begin = useChange((value: Config) =>
    aiService.startPaper({ ...value, submissionKey: keyFor([round, value]) }),
  );
  const set = (change: Partial<Config>) => {
    setConfig((now) => ({ ...now, ...change }));
    setErrors({});
    begin.reset();
  };
  const go = (to: number) => {
    moved.current = true;
    setStep(to);
  };

  const missing = (at: number): Errors => {
    if (at === 0) {
      return {
        ...(config.classId ? {} : { classId: 'choose' }),
        ...(config.subjectId ? {} : { subjectId: 'choose' }),
        ...(config.purpose === 'examination' && !config.examSubjectId ? { examId: 'choose' } : {}),
      };
    }
    if (at === 1) return config.chapterIds.length > 0 ? {} : { chapterIds: 'choose' };
    const whole = (value: number, low: number, high: number) =>
      Number.isInteger(value) && value >= low && value <= high;
    return {
      ...planProblems(config, course?.practical ?? false),
      ...(config.parts.length > 0 ? {} : { parts: 'choose' }),
      ...(whole(config.minutes, 5, 300) ? {} : { minutes: 'number' }),
      ...Object.fromEntries(
        config.parts.flatMap(({ count }, index) =>
          whole(count, 1, aiLimits.partCount) ? [] : [[`parts.${index}.count`, 'number']],
        ),
      ),
    };
  };
  const next = () => {
    const found = missing(step);
    setErrors(found);
    if (Object.keys(found).length === 0) go(step + 1);
  };
  const generate = () =>
    begin.mutate(config, {
      onSuccess: ({ id }) => {
        setRound((now) => now + 1);
        onStarted(id);
      },
      onError: (error) => {
        const { fields } = toProblem(error);
        const [first] = Object.keys(fields);
        setErrors(fields);
        // Back to the step that has to change. What is wrong stands beside its field there.
        if (first && /^(parts|totalMarks|minutes)/.test(first)) go(2);
        else if (first === 'chapterIds') go(1);
        else if (first && /^(classId|sectionId|subjectId|exam)/.test(first)) go(0);
      },
    });

  return (
    <Card>
      <ol className="flex flex-wrap gap-x-5 gap-y-1 border-b border-line px-4 py-3 md:px-6">
        {steps.map((name, index) => (
          <li
            key={name}
            aria-current={index === step ? 'step' : undefined}
            className="flex items-center gap-1.5 text-label text-ink-muted aria-[current=step]:font-semibold aria-[current=step]:text-primary"
          >
            <span className="tabular-nums">{format.number(index + 1)}.</span>
            {t(`step.${name}`)}
          </li>
        ))}
      </ol>
      <form
        noValidate
        className="grid gap-5 px-4 py-5 md:px-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (step < 3) next();
          else generate();
        }}
      >
        <h2 ref={heading} tabIndex={-1} className="text-heading font-semibold outline-none">
          {t(`stepTitle.${steps[step]!}`)}
        </h2>
        {begin.error ? <Alert live tone="danger" title={refusal(begin.error) ?? ''} /> : null}
        {step === 0 ? (
          <Place options={options} config={config} set={set} errors={errors} />
        ) : step === 1 ? (
          <Content chapters={course?.chapters ?? []} config={config} set={set} errors={errors} />
        ) : step === 2 ? (
          <Marks practical={course?.practical ?? false} config={config} set={set} errors={errors} />
        ) : (
          <Check options={options} config={config} />
        )}
        <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-4">
          {step > 0 ? (
            <Button type="button" variant="secondary" onClick={() => go(step - 1)}>
              <ArrowLeft aria-hidden />
              {common('previous')}
            </Button>
          ) : (
            <span />
          )}
          {step < 3 ? (
            <Button type="submit">
              {common('next')}
              <ArrowRight aria-hidden />
            </Button>
          ) : (
            <Button type="submit" loading={begin.isPending}>
              <Sparkles aria-hidden />
              {t('generate')}
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}

interface StepProps {
  config: Config;
  set: (change: Partial<Config>) => void;
  errors: Errors;
}

function Place({ options, config, set, errors }: StepProps & { options: AiOptions }) {
  const t = useTranslations('Ai.paper');
  const words = useErrorText('Ai.errors');
  const localized = useLocalized();
  const courses = options.courses.filter(({ forQuestions }) => forQuestions);
  const inClass = coursesWith(courses, { classId: config.classId || '-' });
  const sections = once(
    coursesWith(inClass, { subjectId: config.subjectId || '-' }).map(({ section }) => section),
  );
  const exams = options.exams.flatMap((exam) =>
    exam.subjects
      .filter((row) => row.classId === config.classId && row.subjectId === config.subjectId)
      .map((row) => ({ exam, row })),
  );
  const named = (rows: ReturnType<typeof once>) =>
    rows.map(({ id, name }) => ({ value: id, label: localized(name) }));
  const noExam = { examId: null, examSubjectId: null };
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field label={t('class')} required error={words(errors.classId)}>
        <Select
          options={named(once(courses.map((row) => row.class)))}
          value={config.classId}
          onValueChange={(classId) => {
            const subjects = once(coursesWith(courses, { classId }).map(({ subject }) => subject));
            const keep = subjects.some(({ id }) => id === config.subjectId);
            set({
              classId,
              subjectId: keep ? config.subjectId : subjects.length === 1 ? subjects[0]!.id : '',
              sectionId: null,
              chapterIds: [],
              ...noExam,
            });
          }}
        />
      </Field>
      <Field label={t('subject')} required error={words(errors.subjectId)}>
        <Select
          options={named(once(inClass.map(({ subject }) => subject)))}
          value={config.subjectId}
          disabled={!config.classId}
          onValueChange={(subjectId) =>
            set({ subjectId, sectionId: null, chapterIds: [], ...noExam })
          }
        />
      </Field>
      <Field label={t('section')} error={words(errors.sectionId)}>
        <Select
          options={[{ value: wholeClass, label: t('wholeClass') }, ...named(sections)]}
          value={config.sectionId ?? wholeClass}
          disabled={!config.subjectId}
          onValueChange={(value) => set({ sectionId: value === wholeClass ? null : value })}
        />
      </Field>
      <Field label={t('examType')} error={words(errors.examTypeId)}>
        <Select
          options={[{ value: noType, label: t('noExamType') }, ...named(options.examTypes)]}
          value={config.examTypeId ?? noType}
          onValueChange={(value) => set({ examTypeId: value === noType ? null : value })}
        />
      </Field>
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 text-label font-semibold">{t('purpose')}</legend>
        <RadioCards
          aria-label={t('purpose')}
          value={config.purpose}
          onValueChange={(purpose) =>
            set({
              purpose: purpose as Config['purpose'],
              ...(purpose === 'examination' ? {} : noExam),
            })
          }
          options={purposes.map((value) => ({
            value,
            label: t(`purposes.${value}`),
            hint: t(`purposeHint.${value}`),
          }))}
          className="sm:grid-cols-2"
        />
      </fieldset>
      {config.purpose === 'examination' ? (
        exams.length === 0 ? (
          <Alert tone="info" title={t('noExam')} className="sm:col-span-2">
            {t('noExamBody')}
          </Alert>
        ) : (
          <Field
            label={t('exam')}
            hint={t('examHint')}
            required
            error={words(errors.examId ?? errors.examSubjectId)}
            className="sm:col-span-2"
          >
            <Select
              options={exams.map(({ exam, row }) => ({
                value: row.id,
                label: localized(exam.name),
              }))}
              value={config.examSubjectId ?? ''}
              onValueChange={(id) => {
                const found = exams.find(({ row }) => row.id === id)!;
                set({
                  examId: found.exam.id,
                  examSubjectId: id,
                  ...(found.row.marks > 0
                    ? { totalMarks: Math.min(aiLimits.totalMarks, found.row.marks) }
                    : {}),
                  ...(found.row.minutes ? { minutes: found.row.minutes } : {}),
                });
              }}
            />
          </Field>
        )
      ) : null}
    </div>
  );
}

function Content({
  chapters,
  config,
  set,
  errors,
}: StepProps & { chapters: AiOptions['courses'][number]['chapters'] }) {
  const t = useTranslations('Ai.paper');
  const words = useErrorText('Ai.errors');
  const localized = useLocalized();
  const toggle = (id: string, on: boolean) =>
    set({
      // In the order of the syllabus, whatever was pressed first.
      chapterIds: chapters
        .map((chapter) => chapter.id)
        .filter((item) => (item === id ? on : config.chapterIds.includes(item))),
    });
  return (
    <>
      <fieldset>
        <legend className="text-label font-semibold">{t('chapters')}</legend>
        <p className="mb-2 text-label text-ink-secondary">{t('chaptersHint')}</p>
        {chapters.length === 0 ? (
          <Alert tone="warning" title={t('noSyllabus')}>
            {t('noSyllabusBody')}
          </Alert>
        ) : (
          <div className="grid gap-x-5 sm:grid-cols-2">
            {chapters.map((chapter) => (
              <Checkbox
                key={chapter.id}
                label={localized(chapter.title)}
                hint={chapter.topics.map(({ title }) => localized(title)).join(', ')}
                checked={config.chapterIds.includes(chapter.id)}
                onCheckedChange={(on) => toggle(chapter.id, on === true)}
              />
            ))}
          </div>
        )}
        <FieldError message={words(errors.chapterIds)} />
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-label font-semibold">{t('difficulty')}</legend>
        <RadioCards
          aria-label={t('difficulty')}
          value={config.difficulty}
          onValueChange={(value) => set({ difficulty: value as Config['difficulty'] })}
          options={difficulties.map((value) => ({ value, label: t(`difficulties.${value}`) }))}
          className="grid-cols-2 sm:grid-cols-4"
        />
      </fieldset>
      <div>
        <p className="mb-2 text-label font-semibold">{t('language')}</p>
        <Segmented
          label={t('language')}
          value={config.language}
          onValueChange={(language) => set({ language })}
          options={languages.map((value) => ({ value, label: t(`languages.${value}`) }))}
        />
      </div>
    </>
  );
}

function Marks({ practical, config, set, errors }: StepProps & { practical: boolean }) {
  const t = useTranslations('Ai.paper');
  const kinds = useTranslations('Ai.kind');
  const words = useErrorText('Ai.errors');
  const format = useFormat();
  const planned = plannedMarks(config.parts);
  const used = new Set(config.parts.map(({ kind }) => kind));
  const free = questionKinds.filter(
    (kind) => !used.has(kind) && (practical || kind !== 'practical'),
  );
  const change = (index: number, part: Partial<AiPaperPart>) =>
    set({ parts: config.parts.map((row, at) => (at === index ? { ...row, ...part } : row)) });
  const agrees = sameMarks(planned, Number.isFinite(config.totalMarks) ? config.totalMarks : 0);
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('totalMarks')} required error={words(errors.totalMarks)}>
          <Input
            type="number"
            inputMode="decimal"
            step="any"
            min={1}
            max={aiLimits.totalMarks}
            value={Number.isFinite(config.totalMarks) ? config.totalMarks : ''}
            onChange={(event) => set({ totalMarks: event.target.valueAsNumber })}
          />
        </Field>
        <Field label={t('minutes')} required error={words(errors.minutes)}>
          <Input
            type="number"
            inputMode="numeric"
            min={5}
            max={300}
            value={Number.isFinite(config.minutes) ? config.minutes : ''}
            onChange={(event) => set({ minutes: event.target.valueAsNumber })}
          />
        </Field>
      </div>
      <fieldset>
        <legend className="text-label font-semibold">{t('parts')}</legend>
        <p className="mb-3 text-label text-ink-secondary">{t('partsHint')}</p>
        <ul className="grid gap-4">
          {config.parts.map((part, index) => {
            const [low, high] = marksRange(part.kind);
            const number = format.number(index + 1);
            return (
              <li
                key={index}
                className="grid grid-cols-2 gap-3 border-b border-line pb-4 sm:grid-cols-[minmax(0,1fr)_7rem_7rem_4.5rem_auto] sm:items-start"
              >
                <Field
                  label={t('partKind', { number })}
                  error={words(errors[`parts.${index}.kind`])}
                  className="col-span-2 sm:col-span-1"
                >
                  <Select
                    options={questionKinds
                      .filter(
                        (kind) =>
                          kind === part.kind || free.includes(kind as (typeof free)[number]),
                      )
                      .map((value) => ({ value, label: kinds(value) }))}
                    value={part.kind}
                    onValueChange={(kind) => change(index, { kind: kind as QuestionKind })}
                  />
                </Field>
                <Field label={t('count')} error={words(errors[`parts.${index}.count`])}>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={aiLimits.partCount}
                    value={Number.isFinite(part.count) ? part.count : ''}
                    onChange={(event) => change(index, { count: event.target.valueAsNumber })}
                  />
                </Field>
                <Field
                  label={t('marksEach')}
                  hint={t('range', { low: format.number(low), high: format.number(high) })}
                  error={words(errors[`parts.${index}.marksEach`])}
                >
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min={low}
                    max={high}
                    value={Number.isFinite(part.marksEach) ? part.marksEach : ''}
                    onChange={(event) => change(index, { marksEach: event.target.valueAsNumber })}
                  />
                </Field>
                <p className="text-label sm:pt-7 sm:text-right">
                  <span className="block text-ink-secondary">{t('partMarks')}</span>
                  <span className="font-semibold tabular-nums">
                    {format.number(marksOfPart(part))}
                  </span>
                </p>
                <div className="flex items-center justify-end sm:pt-7">
                  <IconButton
                    label={t('removePart', { number })}
                    disabled={config.parts.length === 1}
                    onClick={() => set({ parts: config.parts.filter((_, at) => at !== index) })}
                  >
                    <Trash2 aria-hidden />
                  </IconButton>
                </div>
              </li>
            );
          })}
        </ul>
        <FieldError message={words(errors.parts)} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="secondary"
            disabled={free.length === 0}
            onClick={() => {
              const kind = free[0]!;
              set({
                parts: [
                  ...config.parts,
                  { kind, count: 1, marksEach: Math.max(1, marksRange(kind)[0]) },
                ],
              });
            }}
          >
            <Plus aria-hidden />
            {t('addPart')}
          </Button>
          <p role="status" className={agrees ? 'font-semibold' : 'font-semibold text-warning'}>
            {t('planned', {
              marks: format.number(planned),
              total: format.number(Number.isFinite(config.totalMarks) ? config.totalMarks : 0),
              count: plannedQuestions(config.parts),
            })}
          </p>
        </div>
      </fieldset>
      <Field
        label={t('instructions')}
        hint={t('instructionsHint')}
        count={<Letters text={config.instructions} most={limits.guideline} />}
        error={words(errors.instructions)}
      >
        <Textarea
          rows={3}
          value={config.instructions}
          onChange={(event) => set({ instructions: event.target.value })}
        />
      </Field>
    </>
  );
}

function Check({ options, config }: { options: AiOptions; config: Config }) {
  const t = useTranslations('Ai.paper');
  const kinds = useTranslations('Ai.kind');
  const localized = useLocalized();
  const format = useFormat();
  const [course] = coursesWith(
    options.courses,
    config.sectionId === null
      ? { classId: config.classId, subjectId: config.subjectId }
      : { sectionId: config.sectionId, subjectId: config.subjectId },
  );
  const exam = options.exams.find(({ id }) => id === config.examId);
  const type = options.examTypes.find(({ id }) => id === config.examTypeId);
  const facts: readonly (readonly [string, string])[] = [
    [
      t('class'),
      course ? localized(config.sectionId ? course.section.name : course.class.name) : '',
    ],
    [t('subject'), course ? localized(course.subject.name) : ''],
    [t('purpose'), t(`purposes.${config.purpose}`)],
    ...(type ? [[t('examType'), localized(type.name)] as const] : []),
    ...(exam ? [[t('exam'), localized(exam.name)] as const] : []),
    [
      t('chapters'),
      (course?.chapters ?? [])
        .filter(({ id }) => config.chapterIds.includes(id))
        .map(({ title }) => localized(title))
        .join(', '),
    ],
    [t('difficulty'), t(`difficulties.${config.difficulty}`)],
    [t('language'), t(`languages.${config.language}`)],
    [t('totalMarks'), format.number(config.totalMarks)],
    [t('minutes'), format.number(config.minutes)],
    [
      t('parts'),
      config.parts
        .map(({ kind, count, marksEach }) =>
          t('partLine', {
            kind: kinds(kind),
            count: format.number(count),
            marks: format.number(marksEach),
          }),
        )
        .join('; '),
    ],
  ];
  return (
    <>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-label text-ink-secondary">{name}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <Cost of="questionPaper">{t('checkBody')}</Cost>
    </>
  );
}
