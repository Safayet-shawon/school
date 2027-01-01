'use client';

import { BookOpen, Plus, Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { aiService } from '@/api/services/ai';
import type { AiLessonConfig, AiOptions } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Checkbox } from '@/design-system/components/choice';
import { Field, FieldError } from '@/design-system/components/field';
import { DateInput, Input, Textarea } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { aiLimits } from '@/platform/ai/paper-plan';
import { useWorkspace } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { Letters } from '@/shared/forms/letters';
import { useErrorText } from '@/shared/forms/use-error-text';
import { PageHeader } from '@/shared/records/page-header';
import { addDays } from '@/shared/school-time';
import { QueryView } from '@/shared/shell/query-view';
import { coursesWith, languages, once } from '../choices';
import { Cost } from '../cost';
import { JobPanel, OpenDraft } from '../job-panel';
import { DemoNotice } from '../parts';
import { useAiOptions } from '../queries';
import { useJobInAddress } from '../use-job-in-address';

const approaches = ['discussion', 'inquiry', 'group_work', 'demonstration', 'practice'] as const;
const assessments = ['oral_questions', 'exit_ticket', 'short_quiz', 'observation'] as const;
const homeworks = ['none', 'practice', 'reading', 'project'] as const;

export function LessonFormPage() {
  const t = useTranslations('Ai.lesson');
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
              data.courses.some(({ forLessons }) => forLessons) ? (
                <LessonForm options={data} onStarted={setJobId} />
              ) : (
                <StateMessage
                  icon={BookOpen}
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

function LessonForm({
  options,
  onStarted,
}: {
  options: AiOptions;
  onStarted: (id: string) => void;
}) {
  const t = useTranslations('Ai.lesson');
  const ai = useTranslations('Ai.paper');
  const locale = useLocale();
  const localized = useLocalized();
  const words = useErrorText('Ai.errors');
  const refusal = useRefusal('Ai.errors');
  const keyFor = useSubmissionKey();
  const { session } = useWorkspace();
  const courses = options.courses.filter(({ forLessons }) => forLessons);
  const [config, setConfig] = useState<AiLessonConfig>({
    sectionId: '',
    subjectId: '',
    teacherId: '',
    chapterId: '',
    topicIds: [],
    date: addDays(options.today, 1),
    minutes: 45,
    language: locale === 'bn' ? 'bn' : 'en',
    objectives: '',
    approach: 'discussion',
    materials: '',
    assessment: 'oral_questions',
    homework: 'practice',
  });
  // The same plan pressed twice is one draft. Asked for again afterwards, it is another.
  const [round, setRound] = useState(0);
  const [missing, setMissing] = useState<Record<string, string>>({});
  const begin = useChange((value: AiLessonConfig) =>
    aiService.startLesson({ ...value, submissionKey: keyFor([round, value]) }),
  );
  const set = (change: Partial<AiLessonConfig>) => {
    setConfig((now) => ({ ...now, ...change }));
    setMissing({});
    begin.reset();
  };
  const fields = begin.error ? toProblem(begin.error).fields : missing;
  const inSection = coursesWith(courses, { sectionId: config.sectionId || '-' });
  const course = inSection.find(({ subject }) => subject.id === config.subjectId);
  const chapter = course?.chapters.find(({ id }) => id === config.chapterId);
  const choices = (rows: readonly { id: string; name: { en: string; bn: string } }[]) =>
    rows.map(({ id, name }) => ({ value: id, label: localized(name) }));
  /** The person asking when they teach it, and otherwise whoever does. */
  const teacherOf = (found: typeof course) =>
    (found?.teachers.find(({ id }) => id === session.user.id) ?? found?.teachers[0])?.id ?? '';
  const long = (name: 'objectives' | 'materials') => (
    <Field
      label={t(name)}
      hint={t(`${name}Hint`)}
      count={<Letters text={config[name]} most={aiLimits.lessonText} />}
      error={words(fields[name])}
      className="sm:col-span-2"
    >
      <Textarea
        rows={2}
        value={config[name]}
        onChange={(event) => set({ [name]: event.target.value })}
      />
    </Field>
  );
  return (
    <Card>
      <form
        noValidate
        className="grid gap-5 p-4 md:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const empty = (['sectionId', 'subjectId', 'teacherId', 'chapterId', 'date'] as const)
            .filter((name) => !config[name])
            .map((name) => [name, 'choose']);
          if (config.topicIds.length === 0) empty.push(['topicIds', 'choose']);
          if (!Number.isInteger(config.minutes)) empty.push(['minutes', 'number']);
          if (empty.length > 0) setMissing(Object.fromEntries(empty));
          else
            begin.mutate(config, {
              onSuccess: ({ id }) => {
                setRound((now) => now + 1);
                onStarted(id);
              },
            });
        }}
      >
        {begin.error ? <Alert live tone="danger" title={refusal(begin.error) ?? ''} /> : null}
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('section')} required error={words(fields.sectionId)}>
            <Select
              options={choices(once(courses.map(({ section }) => section)))}
              value={config.sectionId}
              onValueChange={(sectionId) => {
                const own = coursesWith(courses, { sectionId });
                const only = own.length === 1 ? own[0] : undefined;
                set({
                  sectionId,
                  subjectId: only?.subject.id ?? '',
                  teacherId: teacherOf(only),
                  chapterId: '',
                  topicIds: [],
                });
              }}
            />
          </Field>
          <Field label={t('subject')} required error={words(fields.subjectId)}>
            <Select
              options={choices(once(inSection.map(({ subject }) => subject)))}
              value={config.subjectId}
              disabled={!config.sectionId}
              onValueChange={(subjectId) =>
                set({
                  subjectId,
                  teacherId: teacherOf(inSection.find(({ subject }) => subject.id === subjectId)),
                  chapterId: '',
                  topicIds: [],
                })
              }
            />
          </Field>
          {course && course.teachers.length > 1 ? (
            <Field label={t('teacher')} required error={words(fields.teacherId)}>
              <Select
                options={choices(course.teachers)}
                value={config.teacherId}
                onValueChange={(teacherId) => set({ teacherId })}
              />
            </Field>
          ) : null}
          <Field
            label={t('chapter')}
            hint={course && course.chapters.length === 0 ? ai('noSyllabusBody') : undefined}
            required
            error={words(fields.chapterId)}
          >
            <Select
              options={(course?.chapters ?? []).map(({ id, title }) => ({
                value: id,
                label: localized(title),
              }))}
              value={config.chapterId}
              disabled={!course || course.chapters.length === 0}
              onValueChange={(chapterId) => set({ chapterId, topicIds: [] })}
            />
          </Field>
          {chapter ? (
            <fieldset className="sm:col-span-2">
              <legend className="text-label font-semibold">{t('topics')}</legend>
              <div className="grid gap-x-5 sm:grid-cols-2">
                {chapter.topics.map(({ id, title }) => (
                  <Checkbox
                    key={id}
                    label={localized(title)}
                    checked={config.topicIds.includes(id)}
                    onCheckedChange={(on) =>
                      set({
                        topicIds: chapter.topics
                          .map((topic) => topic.id)
                          .filter((topic) =>
                            topic === id ? on === true : config.topicIds.includes(topic),
                          ),
                      })
                    }
                  />
                ))}
              </div>
              <FieldError message={words(fields.topicIds)} />
            </fieldset>
          ) : null}
          <Field label={t('date')} required error={words(fields.date)}>
            <DateInput
              value={config.date}
              onChange={(event) => set({ date: event.target.value })}
            />
          </Field>
          <Field
            label={t('minutes')}
            required
            error={words(fields.minutes ?? fields.durationMinutes)}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={20}
              max={180}
              value={Number.isFinite(config.minutes) ? config.minutes : ''}
              onChange={(event) => set({ minutes: event.target.valueAsNumber })}
            />
          </Field>
          <Field label={t('approach')}>
            <Select
              options={approaches.map((value) => ({ value, label: t(`approaches.${value}`) }))}
              value={config.approach}
              onValueChange={(value) => set({ approach: value as AiLessonConfig['approach'] })}
            />
          </Field>
          <Field label={t('assessment')}>
            <Select
              options={assessments.map((value) => ({ value, label: t(`assessments.${value}`) }))}
              value={config.assessment}
              onValueChange={(value) => set({ assessment: value as AiLessonConfig['assessment'] })}
            />
          </Field>
          <Field label={t('homework')}>
            <Select
              options={homeworks.map((value) => ({ value, label: t(`homeworks.${value}`) }))}
              value={config.homework}
              onValueChange={(value) => set({ homework: value as AiLessonConfig['homework'] })}
            />
          </Field>
          <div>
            <p className="mb-2 text-label font-semibold">{ai('language')}</p>
            <Segmented
              label={ai('language')}
              value={config.language}
              onValueChange={(language) => set({ language })}
              options={languages.map((value) => ({ value, label: ai(`languages.${value}`) }))}
            />
          </div>
          {long('objectives')}
          {long('materials')}
        </div>
        <Cost of="lessonPlan">{t('costBody')}</Cost>
        <Button type="submit" loading={begin.isPending} className="justify-self-start">
          <Sparkles aria-hidden />
          {t('generate')}
        </Button>
      </form>
    </Card>
  );
}
