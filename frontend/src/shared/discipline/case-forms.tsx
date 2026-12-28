'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { disciplineService } from '@/api/services/discipline';
import type {
  CaseReviewInput,
  CorrectiveTask,
  CorrectiveTaskCommand,
  DisciplineCase,
  EscalationInput,
  GuardianContactInput,
  GuardianMeeting,
  IncidentCorrection,
  IncidentCorrectionInput,
  Intervention,
  InterventionInput,
  InterventionOutcomeInput,
  MeetingOutcomeInput,
  MeetingScheduleInput,
  ResolutionInput,
  TaskChangeInput,
} from '@/api/types';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import {
  ChecksField,
  DateField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
  TimeField,
  TwoColumns,
} from '@/shared/forms/fields';
import {
  choice,
  day,
  ids,
  maybe,
  optionalText,
  text,
  time,
  type FormSchema,
} from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { addDays } from '@/shared/school-time';
import { categories } from './categories';
import {
  useDisciplineCourse,
  useDisciplineOverview,
  useDisciplineKeys,
  useSubmissionKey,
} from './queries';
import { useDisciplineWords } from './use-words';

/** What somebody asked for on the page of a case. Every step has its own few questions. */
export type Asked =
  | { what: 'assign' }
  | { what: 'reschedule' | 'cancelTask'; task: CorrectiveTask }
  | { what: 'review' | 'intervene' | 'contact' | 'meet' | 'resolve' | 'reopen' | 'correct' }
  | { what: 'closeSupport'; support: Intervention }
  | { what: 'escalate'; toLevel: number }
  | { what: 'schedule' | 'record' | 'cancelMeeting'; meeting: GuardianMeeting }
  | { what: 'decideCorrection'; correction: IncidentCorrection };

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kase: DisciplineCase;
  today: string;
}

type Command<T> = Omit<T, 'version' | 'submissionKey'>;

/** Sends the version that was read, and one key for as long as the words stay the same. */
function useCommand<Body extends object>(
  { summary }: DisciplineCase,
  send: (
    caseId: string,
    body: Body & { version: number; submissionKey: string },
  ) => Promise<DisciplineCase>,
) {
  const t = useTranslations('Discipline');
  const keyFor = useSubmissionKey();
  const keys = useDisciplineKeys();
  const save = useChange(
    (body: Body & { version: number; submissionKey: string }) => send(summary.id, body),
    keys.case(summary.id),
  );
  return async (values: Body) => {
    const body = { version: summary.version, ...values };
    await save.mutateAsync({ ...body, submissionKey: keyFor(body) });
    toast.success(t('saved'));
  };
}

export function CaseForm({ asked, ...props }: Props & { asked: Asked }) {
  switch (asked.what) {
    case 'assign':
      return <AssignForm {...props} />;
    case 'reschedule':
      return <RescheduleForm {...props} task={asked.task} />;
    case 'cancelTask':
      return <CancelTaskForm {...props} task={asked.task} />;
    case 'review':
      return <ReviewForm {...props} />;
    case 'intervene':
      return <InterveneForm {...props} />;
    case 'closeSupport':
      return <CloseSupportForm {...props} support={asked.support} />;
    case 'escalate':
      return <EscalateForm {...props} toLevel={asked.toLevel} />;
    case 'contact':
      return <ContactForm {...props} />;
    case 'meet':
      return <MeetForm {...props} />;
    case 'schedule':
      return <ScheduleForm {...props} meeting={asked.meeting} />;
    case 'record':
      return <RecordForm {...props} meeting={asked.meeting} />;
    case 'cancelMeeting':
      return <CancelMeetingForm {...props} meeting={asked.meeting} />;
    case 'resolve':
      return <ResolveForm {...props} />;
    case 'reopen':
      return <ReopenForm {...props} />;
    case 'correct':
      return <CorrectForm {...props} />;
    case 'decideCorrection':
      return <DecideCorrectionForm {...props} correction={asked.correction} />;
  }
}

const reasonSchema = z.object({ reason: text(limits.reason) });

const Reason = ({ label }: { label?: string }) => {
  const t = useTranslations('Discipline');
  return <TextAreaField name="reason" label={label ?? t('reason')} required most={limits.reason} />;
};

/* ------------------------------------------------------- Corrective work */

const taskSchema = z.object({
  instructions: text(limits.correctiveTask),
  dueOn: day(),
  reviewerId: choice(),
  reviewLessonId: maybe(),
});
type TaskWords = Command<CorrectiveTaskCommand>;

function AssignForm({ kase, today, ...drawer }: Props) {
  const t = useTranslations('Discipline');
  const run = useCommand<TaskWords>(kase, disciplineService.assignTask);
  return (
    <FormDrawer<TaskWords>
      {...drawer}
      title={t('act.assign')}
      description={t('taskAbout')}
      schema={taskSchema}
      values={{ instructions: '', dueOn: '', reviewerId: '', reviewLessonId: null }}
      submitLabel={t('act.assign')}
      onSubmit={run}
    >
      <TaskFields
        sectionId={kase.summary.section.id}
        subjectId={kase.summary.subject?.id}
        today={today}
        date={today}
      />
    </FormDrawer>
  );
}

/** Who looks at the work and in which lesson. The lessons come from the published routine. */
export function TaskFields({
  sectionId,
  subjectId,
  today,
  date,
  at = '',
}: {
  sectionId: string;
  subjectId?: string;
  today: string;
  date: string;
  at?: string;
}) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const words = useDisciplineWords();
  const { setValue } = useFormContext();
  const course = useDisciplineCourse(sectionId, { date, ...(subjectId ? { subjectId } : {}) });
  const reviewers = course.data?.reviewers ?? [];
  const reviewerId = useWatch({ name: `${at}reviewerId` }) as string;
  const lessons = reviewers.find(({ person }) => person.id === reviewerId)?.lessons ?? [];
  const chooseLesson = (id: string | null) => {
    const lesson = reviewers.flatMap((item) => item.lessons).find((item) => item.id === id);
    if (lesson) setValue(`${at}dueOn`, lesson.date, { shouldDirty: true, shouldValidate: true });
  };
  return (
    <>
      <TextAreaField
        name={`${at}instructions`}
        label={t('instructions')}
        hint={t('instructionsHint')}
        required
        most={limits.correctiveTask}
      />
      <SelectField
        name={`${at}reviewerId`}
        label={t('reviewer')}
        required
        disabled={!course.data}
        options={reviewers.map(({ person, subject }) => ({
          value: person.id,
          label: subject
            ? `${localized(person.name)}, ${localized(subject.name)}`
            : localized(person.name),
        }))}
        onChoose={(value) => {
          const [next] = reviewers.find(({ person }) => person.id === value)?.lessons ?? [];
          setValue(`${at}reviewLessonId`, next?.id ?? null, { shouldDirty: true });
          chooseLesson(next?.id ?? null);
        }}
      />
      {reviewerId ? (
        <SelectField
          name={`${at}reviewLessonId`}
          label={t('reviewLesson')}
          hint={t(lessons.length > 0 ? 'reviewLessonHint' : 'noLessonHint')}
          noneLabel={t('noLesson')}
          options={lessons.map((lesson) => ({ value: lesson.id, label: words.lesson(lesson) }))}
          onChoose={chooseLesson}
        />
      ) : null}
      <DateField
        name={`${at}dueOn`}
        label={t('dueOn')}
        min={today}
        max={addDays(today, 60)}
        className="sm:max-w-xs"
      />
    </>
  );
}

type ChangeWords = Command<TaskChangeInput>;

function RescheduleForm({ kase, today, task, ...drawer }: Props & { task: CorrectiveTask }) {
  const t = useTranslations('Discipline');
  const words = useDisciplineWords();
  const run = useCommand<ChangeWords>(kase, (id, body) =>
    disciplineService.changeTask(id, task.id, body),
  );
  const course = useDisciplineCourse(kase.summary.section.id, {
    date: today,
    ...(kase.summary.subject ? { subjectId: kase.summary.subject.id } : {}),
  });
  const lessons =
    course.data?.reviewers.find(({ person }) => person.id === task.reviewer.id)?.lessons ?? [];
  return (
    <FormDrawer<ChangeWords>
      {...drawer}
      title={t('act.reschedule')}
      description={task.instructions}
      schema={z.object({
        change: choice(),
        reason: text(limits.reason),
        dueOn: day(),
        reviewLessonId: maybe(),
      })}
      values={{ change: 'reschedule', reason: '', dueOn: '', reviewLessonId: null }}
      onSubmit={run}
    >
      <LessonChoice
        options={lessons.map((lesson) => ({ value: lesson.id, label: words.lesson(lesson) }))}
        dates={new Map(lessons.map((lesson) => [lesson.id, lesson.date]))}
      />
      <DateField
        name="dueOn"
        label={t('dueOn')}
        min={today}
        max={addDays(today, 60)}
        className="sm:max-w-xs"
      />
      <Reason />
    </FormDrawer>
  );
}

function LessonChoice({
  options,
  dates,
}: {
  options: { value: string; label: string }[];
  dates: ReadonlyMap<string, string>;
}) {
  const t = useTranslations('Discipline');
  const { setValue } = useFormContext();
  return (
    <SelectField
      name="reviewLessonId"
      label={t('reviewLesson')}
      hint={t(options.length > 0 ? 'reviewLessonHint' : 'noLessonHint')}
      noneLabel={t('noLesson')}
      options={options}
      onChoose={(id) => {
        const date = id && dates.get(id);
        if (date) setValue('dueOn', date, { shouldDirty: true, shouldValidate: true });
      }}
    />
  );
}

function CancelTaskForm({ kase, task, today: _, ...drawer }: Props & { task: CorrectiveTask }) {
  const t = useTranslations('Discipline');
  const run = useCommand<ChangeWords>(kase, (id, body) =>
    disciplineService.changeTask(id, task.id, body),
  );
  return (
    <FormDrawer<{ reason: string }>
      {...drawer}
      title={t('act.cancelTask')}
      description={task.instructions}
      schema={reasonSchema}
      values={{ reason: '' }}
      submitLabel={t('act.cancelTask')}
      onSubmit={({ reason }) =>
        run({ change: 'cancel', reason, dueOn: null, reviewLessonId: null })
      }
    >
      <Reason />
    </FormDrawer>
  );
}

/* ------------------------------------------------ Review and next level */

function ReviewForm({ kase, today, ...drawer }: Props) {
  const t = useTranslations('Discipline');
  type Values = Command<CaseReviewInput>;
  const run = useCommand<Values>(kase, disciplineService.review);
  const latest = addDays(today, kase.levels[kase.summary.level - 1]?.reviewWithinDays ?? 0);
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t('act.review')}
      description={t('reviewAbout')}
      schema={z.object({ note: text(limits.reason), reviewBy: day() })}
      values={{ note: '', reviewBy: latest }}
      onSubmit={run}
    >
      <TextAreaField name="note" label={t('assessment')} required most={limits.reason} />
      <DateField
        name="reviewBy"
        label={t('nextReview')}
        min={today}
        max={latest}
        className="sm:max-w-xs"
      />
    </FormDrawer>
  );
}

function EscalateForm({ kase, toLevel, today: _, ...drawer }: Props & { toLevel: number }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const format = useFormat();
  const skips = toLevel > kase.summary.level + 1;
  const run = useCommand<Command<EscalationInput>>(kase, disciplineService.escalate);
  const { mayMoveUp } = kase.summary;
  return (
    <FormDrawer<{ reason: string }>
      {...drawer}
      title={t('act.escalate', { level: format.number(toLevel) })}
      description={t('escalateAbout', { name: localized(kase.levels[toLevel - 1]!.name) })}
      schema={reasonSchema}
      values={{ reason: '' }}
      submitLabel={t('act.escalate', { level: format.number(toLevel) })}
      onSubmit={({ reason }) => run({ toLevel, reason })}
    >
      {mayMoveUp ? <Alert tone="info" title={t(`moveUp.${mayMoveUp}`)} /> : null}
      {skips ? <Alert tone="warning" title={t('skipWarning')} /> : null}
      <Reason />
    </FormDrawer>
  );
}

function ResolveForm({ kase, today: _, ...drawer }: Props) {
  const t = useTranslations('Discipline');
  type Values = Command<ResolutionInput>;
  const run = useCommand<Values>(kase, disciplineService.resolve);
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t('act.resolve')}
      description={t('resolveAbout')}
      schema={z.object({ outcome: choice(), reason: text(limits.reason) })}
      values={{ outcome: '' as Values['outcome'], reason: '' }}
      submitLabel={t('act.resolve')}
      onSubmit={run}
    >
      <RadioField
        name="outcome"
        label={t('outcome')}
        required
        options={(
          ['improved', 'support_completed', 'no_further_action', 'recorded_in_error'] as const
        ).map((value) => ({
          value,
          label: t(`result.${value}`),
          ...(value === 'recorded_in_error' ? { hint: t('errorHint') } : {}),
        }))}
      />
      <Reason label={t('decisionReason')} />
    </FormDrawer>
  );
}

function ReopenForm({ kase, today: _, ...drawer }: Props) {
  const t = useTranslations('Discipline');
  const run = useCommand<{ reason: string }>(kase, disciplineService.reopen);
  return (
    <FormDrawer<{ reason: string }>
      {...drawer}
      title={t('act.reopen')}
      description={t('reopenAbout')}
      schema={reasonSchema}
      values={{ reason: '' }}
      submitLabel={t('act.reopen')}
      onSubmit={run}
    >
      <Reason />
    </FormDrawer>
  );
}

/* --------------------------------------------------------------- Support */

const supportKinds = [
  'counselling',
  'mentoring',
  'seating_change',
  'learning_support',
  'behaviour_plan',
  'other',
] as const;

function InterveneForm({ kase, today, ...drawer }: Props) {
  const t = useTranslations('Discipline');
  type Values = Command<InterventionInput>;
  const run = useCommand<Values>(kase, disciplineService.intervene);
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t('act.intervene')}
      description={t('supportAbout')}
      schema={z.object({ kind: choice(), plan: text(limits.reason), followUpOn: day() })}
      values={{ kind: '' as Values['kind'], plan: '', followUpOn: '' }}
      onSubmit={run}
    >
      <SelectField
        name="kind"
        label={t('supportKind')}
        required
        options={supportKinds.map((value) => ({ value, label: t(`support.${value}`) }))}
      />
      <TextAreaField name="plan" label={t('plan')} required most={limits.reason} />
      <DateField
        name="followUpOn"
        label={t('followUpOn')}
        min={today}
        max={addDays(today, 60)}
        className="sm:max-w-xs"
      />
    </FormDrawer>
  );
}

function CloseSupportForm({
  kase,
  support,
  today: _,
  ...drawer
}: Props & { support: Intervention }) {
  const t = useTranslations('Discipline');
  type Values = Command<InterventionOutcomeInput>;
  const run = useCommand<Values>(kase, (id, body) =>
    disciplineService.closeIntervention(id, support.id, body),
  );
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t('act.closeSupport')}
      description={support.plan}
      schema={z.object({ outcome: choice(), note: text(limits.reason) })}
      values={{ outcome: '' as Values['outcome'], note: '' }}
      onSubmit={run}
    >
      <RadioField
        name="outcome"
        label={t('supportResult')}
        required
        options={(['improved', 'partly_improved', 'not_improved'] as const).map((value) => ({
          value,
          label: t(`result.${value}`),
        }))}
      />
      <TextAreaField name="note" label={t('observed')} required most={limits.reason} />
    </FormDrawer>
  );
}

/* -------------------------------------------------------------- Guardians */

function ContactForm({ kase, today, ...drawer }: Props) {
  const t = useTranslations('Discipline');
  type Values = Command<GuardianContactInput>;
  const run = useCommand<Values>(kase, disciplineService.contact);
  const latest = addDays(
    today,
    useDisciplineOverview().data?.warnings?.guardianAnswerWithinDays ?? 0,
  );
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t('act.contact')}
      description={t('contactAbout', { count: kase.guardians })}
      schema={z.object({ kind: choice(), message: text(limits.reason), answerBy: day() })}
      values={{ kind: 'contact_request', message: '', answerBy: latest }}
      submitLabel={t('send')}
      onSubmit={run}
    >
      <Alert tone="warning" title={t('guardiansRead')} />
      <RadioField
        name="kind"
        label={t('contactKind')}
        required
        options={(['contact_request', 'information'] as const).map((value) => ({
          value,
          label: t(`contact.${value}`),
        }))}
      />
      <TextAreaField name="message" label={t('message')} required most={limits.reason} />
      <DateField
        name="answerBy"
        label={t('answerBy')}
        min={today}
        max={latest}
        className="sm:max-w-xs"
      />
    </FormDrawer>
  );
}

function MeetForm({ kase, today: _, ...drawer }: Props) {
  const t = useTranslations('Discipline');
  const run = useCommand<{ purpose: string }>(kase, disciplineService.requestMeeting);
  return (
    <FormDrawer<{ purpose: string }>
      {...drawer}
      title={t('act.meet')}
      description={t('contactAbout', { count: kase.guardians })}
      schema={z.object({ purpose: text(limits.reason) })}
      values={{ purpose: '' }}
      submitLabel={t('send')}
      onSubmit={run}
    >
      <Alert tone="warning" title={t('guardiansRead')} />
      <TextAreaField name="purpose" label={t('purpose')} required most={limits.reason} />
    </FormDrawer>
  );
}

function ScheduleForm({ kase, today, meeting, ...drawer }: Props & { meeting: GuardianMeeting }) {
  const t = useTranslations('Discipline');
  type Values = Command<MeetingScheduleInput>;
  const again = meeting.date !== null && meeting.status !== 'requested';
  const run = useCommand<Values>(kase, (id, body) =>
    disciplineService.scheduleMeeting(id, meeting.id, body),
  );
  const schema: FormSchema = z
    .object({
      date: day(),
      startsAt: time(),
      endsAt: time(),
      place: text(limits.name),
      reason: again ? text(limits.reason) : optionalText(limits.reason),
    })
    .check(
      z.refine((value) => !value.endsAt || value.endsAt > value.startsAt, {
        error: 'time_range',
        path: ['endsAt'],
      }),
    );
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t(again ? 'act.rescheduleMeeting' : 'act.schedule')}
      description={meeting.purpose}
      schema={schema}
      values={{
        date: meeting.date ?? '',
        startsAt: meeting.startsAt ?? '',
        endsAt: meeting.endsAt ?? '',
        place: meeting.place,
        reason: '',
      }}
      onSubmit={run}
    >
      {meeting.answer ? (
        <Alert tone="info" title={t('askedOtherTime')}>
          {meeting.answer}
        </Alert>
      ) : null}
      <DateField
        name="date"
        label={t('date')}
        min={today}
        max={addDays(today, 60)}
        className="sm:max-w-xs"
      />
      <TwoColumns>
        <TimeField name="startsAt" label={t('startsAt')} />
        <TimeField name="endsAt" label={t('endsAt')} />
      </TwoColumns>
      <TextField name="place" label={t('meetingPlace')} required most={limits.name} />
      <TextAreaField
        name="reason"
        label={t(again ? 'whyNewTime' : 'noteForHistory')}
        required={again}
        most={limits.reason}
      />
    </FormDrawer>
  );
}

function RecordForm({ kase, meeting, today: _, ...drawer }: Props & { meeting: GuardianMeeting }) {
  const t = useTranslations('Discipline');
  type Values = Omit<Command<MeetingOutcomeInput>, 'attended'> & { came: string };
  const run = useCommand<Command<MeetingOutcomeInput>>(kase, (id, body) =>
    disciplineService.recordMeeting(id, meeting.id, body),
  );
  const schema: FormSchema = z
    .object({
      came: choice(),
      guardianIds: ids(),
      outcome: optionalText(limits.reason),
      internalNote: optionalText(limits.reason),
      followUp: optionalText(limits.reason),
    })
    .check(
      z.refine((value) => value.came !== 'yes' || value.guardianIds.length > 0, {
        error: 'nothing_chosen',
        path: ['guardianIds'],
      }),
      z.refine((value) => value.came !== 'yes' || value.outcome !== '', {
        error: 'required',
        path: ['outcome'],
      }),
    );
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t('act.record')}
      description={meeting.purpose}
      schema={schema}
      values={{ came: '', guardianIds: [], outcome: '', internalNote: '', followUp: '' }}
      onSubmit={({ came, guardianIds, ...values }) =>
        run({ ...values, attended: came === 'yes', guardianIds: came === 'yes' ? guardianIds : [] })
      }
    >
      <RadioField
        name="came"
        label={t('didTheyCome')}
        required
        options={[
          { value: 'yes', label: t('cameYes') },
          { value: 'no', label: t('cameNo'), hint: t('cameNoHint') },
        ]}
      />
      <Attendance meeting={meeting} />
    </FormDrawer>
  );
}

function Attendance({ meeting }: { meeting: GuardianMeeting }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const came = useWatch({ name: 'came' }) === 'yes';
  return (
    <>
      {came ? (
        <>
          <ChecksField
            name="guardianIds"
            label={t('whoCame')}
            options={meeting.invited.map((person) => ({
              value: person.id,
              label: localized(person.name),
            }))}
          />
          <TextAreaField
            name="outcome"
            label={t('meetingOutcome')}
            hint={t('sharedHint')}
            required
            most={limits.reason}
          />
          <TextAreaField
            name="followUp"
            label={t('followUp')}
            hint={t('sharedHint')}
            most={limits.reason}
          />
        </>
      ) : null}
      <TextAreaField
        name="internalNote"
        label={t('internalNote')}
        hint={t('internalHint')}
        most={limits.reason}
      />
    </>
  );
}

function CancelMeetingForm({
  kase,
  meeting,
  today: _,
  ...drawer
}: Props & { meeting: GuardianMeeting }) {
  const t = useTranslations('Discipline');
  const run = useCommand<{ reason: string }>(kase, (id, body) =>
    disciplineService.cancelMeeting(id, meeting.id, body),
  );
  return (
    <FormDrawer<{ reason: string }>
      {...drawer}
      title={t('act.cancelMeeting')}
      description={meeting.purpose}
      schema={reasonSchema}
      values={{ reason: '' }}
      submitLabel={t('act.cancelMeeting')}
      onSubmit={run}
    >
      <Reason />
    </FormDrawer>
  );
}

/* ------------------------------------------------------------ Corrections */

function CorrectForm({ kase, today: _, ...drawer }: Props) {
  const t = useTranslations('Discipline');
  type Values = Command<IncidentCorrectionInput>;
  const run = useCommand<Values>(kase, disciplineService.correct);
  const { category, description } = kase.incident;
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t('act.correct')}
      description={t('correctAbout')}
      schema={z.object({
        category: choice(),
        description: text(limits.incident),
        reason: text(limits.reason),
      })}
      values={{ category, description, reason: '' }}
      submitLabel={t('askForIt')}
      onSubmit={run}
    >
      <SelectField
        name="category"
        label={t('categoryLabel')}
        required
        options={categories.map((value) => ({ value, label: t(`category.${value}`) }))}
      />
      <TextAreaField name="description" label={t('description')} required most={limits.incident} />
      <Reason />
    </FormDrawer>
  );
}

function DecideCorrectionForm({
  kase,
  correction,
  today: _,
  ...drawer
}: Props & { correction: IncidentCorrection }) {
  const t = useTranslations('Discipline');
  type Values = { decision: '' | 'approved' | 'rejected'; note: string };
  const run = useCommand<{ decision: 'approved' | 'rejected'; note: string }>(kase, (id, body) =>
    disciplineService.decideCorrection(id, correction.id, body),
  );
  const schema: FormSchema = z
    .object({ decision: choice(), note: optionalText(limits.reason) })
    .check(
      z.refine((value) => value.decision !== 'rejected' || value.note !== '', {
        error: 'required',
        path: ['note'],
      }),
    );
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t('act.decideCorrection')}
      description={correction.reason}
      schema={schema}
      values={{ decision: '', note: '' }}
      onSubmit={({ decision, note }) =>
        run({ decision: decision as 'approved' | 'rejected', note })
      }
    >
      <CorrectionWords correction={correction} />
      <RadioField
        name="decision"
        label={t('decision')}
        required
        options={(['approved', 'rejected'] as const).map((value) => ({
          value,
          label: t(`decide.${value}`),
        }))}
      />
      <TextAreaField name="note" label={t('noteLabel')} most={limits.reason} />
    </FormDrawer>
  );
}

/** The record as it is and as it would read, one above the other. */
export function CorrectionWords({ correction }: { correction: IncidentCorrection }) {
  const t = useTranslations('Discipline');
  return (
    <dl className="grid gap-3">
      {(['before', 'after'] as const).map((side) => (
        <div key={side} className="rounded-card border border-line p-3.5">
          <dt className="text-label font-semibold">{t(side)}</dt>
          <dd className="break-words">
            <span className="block text-label text-ink-secondary">
              {t(`category.${correction[side].category}`)}
            </span>
            {correction[side].description}
          </dd>
        </div>
      ))}
    </dl>
  );
}
