'use client';

import { CalendarCheck, CalendarPlus, Pencil, Save, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { examinationService } from '@/api/services/examinations';
import type {
  ExamConflict,
  ExamDetail,
  ExamOptions,
  ExamScheduleItem,
  ExamSessionInput,
} from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Disclosure } from '@/design-system/components/collapsible';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useExamKeys } from '@/shared/examinations/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { SessionLine } from '@/shared/examinations/schedule-items';
import { StepButton } from '@/shared/examinations/step-button';
import { ChecksField, DateField, SelectField, TimeField, TwoColumns } from '@/shared/forms/fields';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { choice, day, ids, time } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { useMoment } from '@/shared/records/use-moment';

const byTime = (a: ExamSessionInput, b: ExamSessionInput) =>
  a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id);

/** Turns the IDs of a session into the names of an examination and its rooms. */
function useSessionItems(exam: ExamDetail, options: ExamOptions) {
  const names = new Map(
    [...exam.names, ...options.rooms, ...options.sections].map((row) => [
      row.id,
      { id: row.id, name: row.name },
    ]),
  );
  const nameOf = (id: string) => names.get(id) ?? { id, name: { en: id, bn: id } };
  return (session: ExamSessionInput): ExamScheduleItem => {
    const subject = exam.config.subjects.find((row) => row.id === session.examSubjectId);
    return {
      exam: { id: exam.summary.id, name: exam.summary.name },
      sessionId: session.id,
      date: session.date,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      subject: nameOf(subject?.subjectId ?? session.examSubjectId),
      class: nameOf(subject?.classId ?? ''),
      components: [],
      sections: session.sectionIds.map(nameOf),
      rooms: session.roomIds.map(nameOf),
      published: true,
    };
  };
}

/** The draft of the schedule. Every change is checked at once, long before anything is published. */
export function ScheduleEditor({ exam, options }: { exam: ExamDetail; options: ExamOptions }) {
  const t = useTranslations('Examinations.schedule');
  const keys = useExamKeys();
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const refusal = useRefusal('Examinations.errors');
  const { summary, may } = exam;
  const [sessions, setSessions] = useState(() => [...exam.sessions].sort(byTime));
  const [conflicts, setConflicts] = useState(exam.conflicts);
  const [form, setForm] = useState<{
    key: number;
    open: boolean;
    session: ExamSessionInput | null;
  }>({ key: 0, open: false, session: null });
  const itemOf = useSessionItems(exam, options);
  const dirty = JSON.stringify(sessions) !== JSON.stringify([...exam.sessions].sort(byTime));
  const check = useChange((next: ExamSessionInput[]) =>
    examinationService.checkSchedule(summary.id, { version: summary.version, sessions: next }),
  );
  const save = useChange(
    (next: ExamSessionInput[]) =>
      examinationService.saveSchedule(summary.id, { version: summary.version, sessions: next }),
    keys.exam(summary.id),
  );
  const change = (next: ExamSessionInput[]) => {
    const sorted = [...next].sort(byTime);
    setSessions(sorted);
    check.mutate(sorted, { onSuccess: (result) => setConflicts(result.conflicts) });
  };
  const edit = (session: ExamSessionInput | null) =>
    setForm(({ key }) => ({ key: key + 1, open: true, session }));
  const blocking = conflicts.filter((row) => row.severity === 'blocking');
  const general = conflicts.filter((row) => row.sessionId === null);
  const problem = save.error ?? check.error;
  const again = summary.scheduleVersion > 0;
  const placed = new Set(sessions.map((row) => row.examSubjectId));
  const open = exam.config.subjects.filter((row) => !placed.has(row.id));

  return (
    <div className="grid gap-4">
      {problem ? <Alert live tone="danger" title={refusal(problem) ?? ''} /> : null}
      <Card>
        <CardHeader
          title={t('editorTitle')}
          description={
            again
              ? t('publishedVersion', { number: format.number(summary.scheduleVersion) })
              : t('notPublished')
          }
          action={
            may.schedule ? (
              <Button variant="secondary" onClick={() => edit(null)}>
                <CalendarPlus aria-hidden />
                {t('add')}
              </Button>
            ) : null
          }
        />
        {general.length > 0 ? (
          <ul className="grid gap-1.5 px-4 pb-4 md:px-6">
            {general.map((row, index) => (
              <Conflict key={index} conflict={row} />
            ))}
          </ul>
        ) : null}
        {sessions.length === 0 ? (
          <p className="px-4 pb-6 text-ink-secondary md:px-6">{t('empty')}</p>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {sessions.map((session) => {
              const item = itemOf(session);
              const own = conflicts.filter(
                (row) => row.sessionId === session.id || row.otherSessionId === session.id,
              );
              const about = `${localized(item.subject.name)}, ${localized(item.class.name)}`;
              return (
                <li
                  key={session.id}
                  className="grid gap-3 px-4 py-3 md:px-6 lg:grid-cols-[minmax(0,1fr)_auto]"
                >
                  <div>
                    <SessionLine item={item} withExam={false} />
                    {own.length > 0 ? (
                      <ul className="mt-2 grid gap-1">
                        {own.map((row, index) => (
                          <Conflict key={index} conflict={row} />
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  {may.schedule ? (
                    <div className="flex gap-2 lg:items-start">
                      <Button size="sm" variant="secondary" onClick={() => edit(session)}>
                        <Pencil aria-hidden />
                        {t('change')}
                        <span className="sr-only">: {about}</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => change(sessions.filter((row) => row.id !== session.id))}
                      >
                        <Trash2 aria-hidden />
                        {t('remove')}
                        <span className="sr-only">: {about}</span>
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {open.length > 0 && sessions.length > 0 ? (
          <p className="border-t border-line px-4 py-3 text-label text-ink-secondary md:px-6">
            {t('stillOpen', { count: open.length })}
          </p>
        ) : null}
      </Card>
      {may.schedule ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4 md:px-6">
          <p aria-live="polite" className="text-label text-ink-secondary">
            {check.isPending
              ? t('checking')
              : blocking.length > 0
                ? t('blocked', { count: blocking.length })
                : dirty
                  ? t('unsaved')
                  : t('noConflicts')}
          </p>
          <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:w-full">
            <Button
              variant="secondary"
              disabled={!dirty}
              loading={save.isPending}
              onClick={() =>
                save.mutate(sessions, { onSuccess: () => toast.success(t('savedDraft')) })
              }
            >
              <Save aria-hidden />
              {t('saveDraft')}
            </Button>
            {may.publishSchedule ? (
              <StepButton
                label={t(again ? 'publishAgain' : 'publish')}
                icon={CalendarCheck}
                disabled={
                  dirty ||
                  blocking.length > 0 ||
                  sessions.length === 0 ||
                  (again && !summary.scheduleChanged)
                }
                title={t(again ? 'publishAgainTitle' : 'publishTitle')}
                description={t(again ? 'publishAgainBody' : 'publishBody')}
                reason={again ? 'required' : 'optional'}
                facts={['schedule', summary.id, summary.version]}
                done={t('published')}
                record={keys.exam(summary.id)}
                send={(note, submissionKey) =>
                  examinationService.publishSchedule(summary.id, {
                    version: summary.version,
                    submissionKey,
                    note,
                  })
                }
              />
            ) : null}
          </div>
        </Card>
      ) : null}
      {exam.scheduleVersions.length > 0 ? (
        <Card className="px-4 py-2 md:px-6">
          <Disclosure title={t('versions')}>
            <ol className="grid gap-5 pt-2 pb-4">
              {exam.scheduleVersions.map((version) => (
                <li key={version.version}>
                  <p className="font-semibold">
                    {t('versionNumber', { number: format.number(version.version) })}
                  </p>
                  <p className="text-label text-ink-secondary">
                    {localized(version.by)}, {moment(version.publishedAt)}
                  </p>
                  {version.reason ? <p className="text-label">{version.reason}</p> : null}
                  <ul className="mt-2 grid gap-2 border-l-2 border-line pl-3">
                    {[...version.sessions].sort(byTime).map((session) => (
                      <li key={session.id}>
                        <SessionLine item={itemOf(session)} withExam={false} />
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </Disclosure>
        </Card>
      ) : null}
      {form.key > 0 ? (
        <SessionForm
          key={form.key}
          open={form.open}
          onOpenChange={(value) => setForm((now) => ({ ...now, open: value }))}
          title={t(form.session ? 'changeTitle' : 'add')}
          exam={exam}
          options={options}
          session={form.session}
          last={sessions.at(-1)}
          firstSubject={open[0]?.id}
          onSave={(session) =>
            change([...sessions.filter((row) => row.id !== session.id), session])
          }
          saveLabel={t('keep')}
        />
      ) : null}
      <LeaveGuard active={dirty && !save.isPending} onLeave={() => undefined} />
    </div>
  );
}

function Conflict({ conflict }: { conflict: ExamConflict }) {
  const t = useTranslations('Examinations.schedule');
  const localized = useLocalized();
  const stops = conflict.severity === 'blocking';
  return (
    <li className={stops ? 'text-label text-danger' : 'text-label text-warning'}>
      <span className="font-semibold">{t(stops ? 'mustFix' : 'lookAt')}:</span>{' '}
      {t(`conflict.${conflict.code}`)}
      {conflict.about ? ` (${localized(conflict.about)})` : ''}
    </li>
  );
}

const schema = z
  .object({
    examSubjectId: choice(),
    componentIds: ids().check(z.minLength(1, 'required')),
    sectionIds: ids().check(z.minLength(1, 'required')),
    date: day(),
    startsAt: time(),
    endsAt: time(),
    roomIds: ids(),
  })
  .check(
    z.refine((value) => !value.startsAt || !value.endsAt || value.endsAt > value.startsAt, {
      error: 'time_order',
      path: ['endsAt'],
    }),
  );
type Values = Omit<ExamSessionInput, 'id'>;

function SessionForm({
  open,
  onOpenChange,
  title,
  exam,
  options,
  session,
  last,
  firstSubject,
  onSave,
  saveLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  exam: ExamDetail;
  options: ExamOptions;
  session: ExamSessionInput | null;
  /** The next sitting usually has the hours of the one before it. */
  last: ExamSessionInput | undefined;
  firstSubject: string | undefined;
  onSave: (session: ExamSessionInput) => void;
  saveLabel: string;
}) {
  const t = useTranslations('Examinations.schedule');
  const { subjects } = exam.config;
  const subject = subjects.find((row) => row.id === firstSubject) ?? subjects[0];
  const [newId] = useState(() => `ses_${crypto.randomUUID()}`);
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={t('formBody')}
      schema={schema}
      submitLabel={saveLabel}
      values={
        session ?? {
          examSubjectId: subject?.id ?? '',
          componentIds: subject?.components.map(({ id }) => id) ?? [],
          sectionIds: subject?.sectionIds ?? [],
          date: last?.date ?? exam.config.startsOn,
          startsAt: last?.startsAt ?? '10:00',
          endsAt: last?.endsAt ?? '13:00',
          roomIds: [],
        }
      }
      onSubmit={async (values) => onSave({ ...values, id: session?.id ?? newId })}
    >
      <SessionFields exam={exam} options={options} />
    </FormDrawer>
  );
}

function SessionFields({ exam, options }: { exam: ExamDetail; options: ExamOptions }) {
  const t = useTranslations('Examinations.schedule');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const form = useFormContext<Values>();
  const { examSubjectId } = useWatch<Values>();
  const names = new Map(exam.names.map((row) => [row.id, localized(row.name)]));
  const subject = exam.config.subjects.find((row) => row.id === examSubjectId);
  return (
    <>
      <SelectField
        name="examSubjectId"
        label={t('subject')}
        required
        options={exam.config.subjects.map((row) => ({
          value: row.id,
          label: `${names.get(row.subjectId) ?? ''}, ${names.get(row.classId) ?? ''}`,
        }))}
        onChoose={(id) => {
          const next = exam.config.subjects.find((row) => row.id === id);
          form.setValue('componentIds', next?.components.map((part) => part.id) ?? []);
          form.setValue('sectionIds', next?.sectionIds ?? []);
        }}
      />
      <DateField
        name="date"
        label={t('date')}
        hint={dates.range(exam.config.startsOn, exam.config.endsOn)}
        min={exam.config.startsOn}
        max={exam.config.endsOn}
      />
      <TwoColumns>
        <TimeField name="startsAt" label={t('startsAt')} />
        <TimeField name="endsAt" label={t('endsAt')} />
      </TwoColumns>
      {subject ? (
        <>
          <ChecksField
            name="sectionIds"
            label={t('sections')}
            options={subject.sectionIds.map((id) => ({ value: id, label: names.get(id) ?? id }))}
          />
          <ChecksField
            name="componentIds"
            label={t('parts')}
            hint={t('partsHint')}
            options={subject.components.map((part) => ({
              value: part.id,
              label: localized(part.name),
            }))}
          />
        </>
      ) : null}
      <ChecksField
        name="roomIds"
        label={t('rooms')}
        hint={t('roomsHint')}
        options={options.rooms.map((room) => ({
          value: room.id,
          label: localized(room.name),
          hint: t('seats', { count: format.number(room.capacity) }),
        }))}
      />
    </>
  );
}
