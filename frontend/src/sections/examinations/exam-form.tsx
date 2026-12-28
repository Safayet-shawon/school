'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { FormProvider, get, useForm, useWatch, type Path, type Resolver } from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem, type ApiProblem } from '@/api/problem';
import { examinationService } from '@/api/services/examinations';
import type { ExamConfig, ExamDetail, ExamOptions } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Checkbox } from '@/design-system/components/choice';
import { FieldError } from '@/design-system/components/field';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { SampleRules } from '@/shared/examinations/badges';
import { useExam, useExamOptions, useExamKeys } from '@/shared/examinations/queries';
import {
  BothLanguages,
  DateField,
  NumberField,
  RadioField,
  SelectField,
  TwoColumns,
} from '@/shared/forms/fields';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import {
  bothLanguages,
  choice,
  day,
  endsAfterStart,
  ids,
  maybe,
  whole,
} from '@/shared/forms/schemas';
import { useErrorText } from '@/shared/forms/use-error-text';
import { ProblemAlert } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { subjectsAfter } from './exam-subjects';
import { SubjectEditor } from './subject-editor';

const marks = z.number('number').check(z.gt(0, 'number'), z.lte(1000, 'number'));
const component = z.object({
  id: z.string(),
  name: bothLanguages(),
  kind: z.enum(['theory', 'mcq', 'practical', 'oral', 'assignment', 'other']),
  maxMarks: marks,
  passMarks: z.nullable(z.number('number').check(z.gte(0, 'number'))),
  weight: whole(0, 100),
});
const subject = z
  .object({
    id: z.string(),
    subjectId: z.string(),
    classId: z.string(),
    sectionIds: ids(),
    optional: z.boolean(),
    weight: whole(1, 100),
    passPercent: z.nullable(whole(0, 100)),
    combine: z.enum(['marks', 'weights']),
    components: z.array(component),
  })
  .check(
    z.refine(
      (value) =>
        value.combine === 'marks' ||
        value.components.reduce((sum, part) => sum + part.weight, 0) === 100,
      { error: 'weights', path: ['components'] },
    ),
  );
const schema = z
  .object({
    name: bothLanguages(),
    typeId: choice(),
    yearId: choice(),
    termId: maybe(),
    gradingRevision: z.number(),
    templateId: choice(),
    sectionIds: ids().check(z.minLength(1, 'required')),
    startsOn: day(),
    endsOn: day(),
    marksOpenOn: day(),
    marksCloseOn: day(),
    approvalsNeeded: whole(1, 2),
    invigilatorsPerRoom: whole(1, 6),
    subjects: z.array(subject).check(z.minLength(1, 'required')),
  })
  .check(endsAfterStart());

/** Two answers are one choice on the page but another shape in the records. */
type Values = ExamConfig & { rules: string; approvals: string };
const rulesKey = (row: { revision: number; template: { id: string } }) =>
  `${row.revision}/${row.template.id}`;

function firstValues(options: ExamOptions): Values {
  const { today } = options;
  const year = options.years.find((row) => row.startsOn <= today && today <= row.endsOn);
  const policy = options.policies.find((row) => row.template.isDefault) ?? options.policies[0];
  return {
    name: { en: '', bn: '' },
    typeId: '',
    yearId: (year ?? options.years[0])?.id ?? '',
    termId: null,
    gradingRevision: policy?.revision ?? 0,
    templateId: policy?.template.id ?? '',
    rules: policy ? rulesKey(policy) : '',
    sectionIds: [],
    startsOn: '',
    endsOn: '',
    marksOpenOn: '',
    marksCloseOn: '',
    approvalsNeeded: 1,
    approvals: '1',
    invigilatorsPerRoom: 1,
    subjects: [],
  };
}

export function NewExamPage() {
  const t = useTranslations('Examinations.setup');
  const common = useTranslations('Common');
  const query = useExamOptions();
  return (
    <>
      <BackTo href="/examinations/exams" label={t('backToList')} />
      <PageHeader title={t('newTitle')} description={t('newBody')} />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(options) =>
          options.policies.length === 0 ? (
            <SampleRules policy={null} />
          ) : (
            <ExamForm options={options} exam={null} />
          )
        }
      </QueryView>
    </>
  );
}

export function EditExamPage({ examId }: { examId: string }) {
  const t = useTranslations('Examinations.setup');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const options = useExamOptions();
  const exam = useExam(examId);
  const loading = (
    <Card>
      <SkeletonRows rows={8} label={common('loading')} />
    </Card>
  );
  return (
    <>
      <BackTo href={`/examinations/exams/${examId}`} label={t('backToExam')} />
      <QueryView page query={exam} loading={loading}>
        {(detail) => (
          <>
            <PageHeader title={t('editTitle')} description={localized(detail.summary.name)} />
            {detail.may.configure || detail.may.changeDates ? (
              <QueryView query={options} loading={loading}>
                {(data) => <ExamForm key={detail.summary.version} options={data} exam={detail} />}
              </QueryView>
            ) : (
              <Alert tone="info" title={t('closedTitle')}>
                {t('closedBody')}
              </Alert>
            )}
          </>
        )}
      </QueryView>
    </>
  );
}

function BackTo({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {label}
    </Link>
  );
}

function Step({
  number,
  title,
  hint,
  children,
}: {
  number: number;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  const format = useFormat();
  return (
    <Card className="p-4 md:p-6">
      <h2 className="flex items-center gap-3 text-heading font-semibold">
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-label text-primary tabular-nums"
        >
          {format.number(number)}
        </span>
        {title}
      </h2>
      <p className="mt-1 mb-5 max-w-2xl text-label text-ink-secondary">{hint}</p>
      <div className="grid gap-5">{children}</div>
    </Card>
  );
}

/**
 * Setting up an examination, in the order people think about it. Once the schedule is published,
 * others rely on it. Then only names, the days for marks and the number of invigilators change.
 */
function ExamForm({ options, exam }: { options: ExamOptions; exam: ExamDetail | null }) {
  const t = useTranslations('Examinations.setup');
  const keys = useExamKeys();
  const localized = useLocalized();
  const format = useFormat();
  const router = useRouter();
  const words = useErrorText('Examinations.errors');
  const keyFor = useSubmissionKey();
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const locked = exam !== null && !exam.may.configure;
  const form = useForm<Values>({
    resolver: zodResolver(schema) as unknown as Resolver<Values>,
    defaultValues: exam
      ? {
          ...exam.config,
          rules: `${exam.config.gradingRevision}/${exam.config.templateId}`,
          approvals: String(exam.config.approvalsNeeded),
        }
      : firstValues(options),
  });
  const { isDirty, isSubmitting, isSubmitSuccessful, errors } = form.formState;
  const values = useWatch({ control: form.control }) as Values;
  const policy = options.policies.find((row) => rulesKey(row) === values.rules) ?? exam?.policy;
  const save = useChange(
    (config: ExamConfig) => {
      const body = { ...config, submissionKey: keyFor([exam?.summary.version, config]) };
      return exam
        ? examinationService.change(exam.summary.id, { ...body, version: exam.summary.version })
        : examinationService.create(body);
    },
    ({ summary }) => keys.exam(summary.id),
  );
  const named = (rows: readonly { id: string; name: Parameters<typeof localized>[0] }[]) =>
    rows.map(({ id, name }) => ({ value: id, label: localized(name) }));
  // Finds the first message at or below a place, so that a closed row opens when it is wrong.
  const errorAt = (path: string): string | undefined => {
    const found = get(errors, path) as Record<string, unknown> | undefined;
    if (!found) return undefined;
    return typeof found.message === 'string'
      ? words(found.message)
      : path.split('.').length === 2
        ? ''
        : undefined;
  };
  const setSections = (sectionIds: string[]) => {
    const classesBefore = new Set(values.subjects.map((row) => row.classId));
    form.setValue('sectionIds', sectionIds, { shouldDirty: true, shouldValidate: true });
    form.setValue(
      'subjects',
      subjectsAfter(options, values.yearId, sectionIds, values.subjects, classesBefore),
      { shouldDirty: true },
    );
  };

  const submit = form.handleSubmit(async (checked) => {
    setProblem(null);
    try {
      const saved = await save.mutateAsync(checked);
      toast.success(t(exam ? 'changed' : 'created'));
      router.push(`/examinations/exams/${saved.summary.id}${exam ? '' : '?tab=schedule'}`);
    } catch (error) {
      const found = toProblem(error);
      setProblem(found);
      for (const [field, code] of Object.entries(found.fields)) {
        form.setError(field as Path<Values>, { type: 'server', message: code });
      }
      throw error;
    }
  });

  return (
    <FormProvider {...form}>
      <form
        noValidate
        onSubmit={(event) => {
          // The refusal is on the page already. It only had to keep the form from counting as sent.
          submit(event).catch(() => undefined);
        }}
        className="grid gap-4"
      >
        {problem ? (
          <ProblemAlert problem={problem} onReload={() => window.location.reload()} />
        ) : null}
        {locked ? (
          <Alert tone="info" title={t('lockedTitle')}>
            {t('lockedBody')}
          </Alert>
        ) : null}
        <Step number={1} title={t('step1')} hint={t('step1Body')}>
          <BothLanguages name="name" label={t('name')} hint={t('nameHint')} />
          {locked ? null : (
            <TwoColumns>
              <SelectField
                name="typeId"
                label={t('type')}
                required
                options={named(
                  options.types.filter((row) => row.active || row.id === exam?.config.typeId),
                )}
              />
              <SelectField
                name="yearId"
                label={t('year')}
                required
                options={named(options.years)}
                onChoose={() => {
                  // Sections and terms belong to one year.
                  form.setValue('termId', null);
                  form.setValue('sectionIds', []);
                  form.setValue('subjects', []);
                }}
              />
              <SelectField
                name="termId"
                label={t('term')}
                noneLabel={t('noTerm')}
                options={named(options.terms.filter((row) => row.yearId === values.yearId))}
              />
              <span className="max-sm:hidden" />
              <DateField name="startsOn" label={t('startsOn')} />
              <DateField name="endsOn" label={t('endsOn')} />
            </TwoColumns>
          )}
        </Step>
        {locked ? null : (
          <>
            <Step number={2} title={t('step2')} hint={t('step2Body')}>
              <SectionPicker
                options={options}
                yearId={values.yearId}
                chosen={values.sectionIds}
                onChange={setSections}
              />
              <FieldError message={words((errors.sectionIds as { message?: string })?.message)} />
            </Step>
            <Step number={3} title={t('step3')} hint={t('step3Body')}>
              <SubjectEditor
                options={options}
                yearId={values.yearId}
                sectionIds={values.sectionIds}
                subjects={values.subjects}
                weighted={policy?.rules.gpaMethod === 'weighted'}
                onChange={(subjects) =>
                  form.setValue('subjects', subjects, {
                    shouldDirty: true,
                    shouldValidate: form.formState.isSubmitted,
                  })
                }
                errorAt={errorAt}
              />
              <FieldError
                message={words(
                  (errors.subjects as { message?: string; root?: { message?: string } })?.message ??
                    (errors.subjects as { root?: { message?: string } })?.root?.message,
                )}
              />
            </Step>
            <Step number={4} title={t('step4')} hint={t('step4Body')}>
              <SelectField
                name="rules"
                label={t('rules')}
                required
                options={options.policies.map((row) => ({
                  value: rulesKey(row),
                  label: t('rulesChoice', {
                    scale: localized(row.template.name),
                    number: format.number(row.revision),
                  }),
                }))}
                onChoose={(value) => {
                  const next = options.policies.find((row) => rulesKey(row) === value);
                  if (!next) return;
                  form.setValue('gradingRevision', next.revision, { shouldDirty: true });
                  form.setValue('templateId', next.template.id, { shouldDirty: true });
                }}
              />
              <FieldError
                message={words(errors.gradingRevision?.message ?? errors.templateId?.message)}
              />
              {policy ? (
                <>
                  <SampleRules policy={policy} />
                  <p className="text-label text-ink-secondary">
                    {policy.template.bands
                      .map(
                        (band) =>
                          `${band.grade} ${format.number(band.from)}–${format.number(band.to)}`,
                      )
                      .join(' · ')}
                  </p>
                </>
              ) : null}
            </Step>
          </>
        )}
        <Step number={locked ? 2 : 5} title={t('step5')} hint={t('step5Body')}>
          <TwoColumns>
            <DateField name="marksOpenOn" label={t('marksOpenOn')} hint={t('marksOpenHint')} />
            <DateField name="marksCloseOn" label={t('marksCloseOn')} />
            {locked ? null : (
              <RadioField
                name="approvals"
                label={t('approvals')}
                required
                options={['1', '2'].map((value) => ({
                  value,
                  label: t(`approvalsBy.${value as '1' | '2'}`),
                }))}
                onChoose={(value) =>
                  form.setValue('approvalsNeeded', Number(value), { shouldDirty: true })
                }
              />
            )}
            <NumberField
              name="invigilatorsPerRoom"
              label={t('invigilators')}
              hint={t('invigilatorsHint')}
              min={1}
              max={6}
            />
          </TwoColumns>
        </Step>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {Object.keys(errors).length > 0 ? (
            <p className="text-label text-danger">{t('lookAbove')}</p>
          ) : null}
          <Button type="submit" size="lg" loading={isSubmitting} className="max-sm:w-full">
            {t(exam ? 'save' : 'saveAndSchedule')}
          </Button>
        </div>
        <LeaveGuard
          active={isDirty && !isSubmitting && !isSubmitSuccessful}
          onLeave={() => undefined}
        />
      </form>
    </FormProvider>
  );
}

/** Whole classes with one tick, or single sections of them. */
function SectionPicker({
  options,
  yearId,
  chosen,
  onChange,
}: {
  options: ExamOptions;
  yearId: string;
  chosen: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const t = useTranslations('Examinations.setup');
  const localized = useLocalized();
  const own = options.sections.filter((row) => row.yearId === yearId);
  const classes = options.classes.filter((row) => own.some(({ classId }) => classId === row.id));
  const shifts = new Map(options.shifts.map((row) => [row.id, localized(row.name)]));
  const set = (ids: readonly string[], on: boolean) =>
    onChange(on ? [...new Set([...chosen, ...ids])] : chosen.filter((id) => !ids.includes(id)));
  return (
    <ul className="divide-y divide-line border-y border-line">
      {classes.map((row) => {
        const sections = own.filter(({ classId }) => classId === row.id);
        const ids = sections.map(({ id }) => id);
        const count = ids.filter((id) => chosen.includes(id)).length;
        const name = localized(row.name);
        return (
          <li key={row.id} className="grid gap-x-6 py-2 md:grid-cols-[14rem_minmax(0,1fr)]">
            <Checkbox
              label={<span className="font-semibold">{t('wholeClass', { name })}</span>}
              checked={count === 0 ? false : count === ids.length ? true : 'indeterminate'}
              onCheckedChange={() => set(ids, count < ids.length)}
            />
            <div className="grid gap-x-4 pl-8 sm:grid-cols-2 md:pl-0 xl:grid-cols-3">
              {sections.map((section) => (
                <Checkbox
                  key={section.id}
                  label={localized(section.name)}
                  hint={`${shifts.get(section.shiftId) ?? ''} · ${t('studentsCount', {
                    count: section.students,
                  })}`}
                  checked={chosen.includes(section.id)}
                  onCheckedChange={(checked) => set([section.id], checked === true)}
                />
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
