'use client';

import {
  ArrowLeft,
  ArrowUpRight,
  CalendarPlus,
  CircleCheck,
  ClipboardPen,
  HandHeart,
  Info,
  ListPlus,
  MessageSquareText,
  PencilLine,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import type { CorrectiveTask, DisciplineCase } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { Facts } from '@/shared/forms/facts';
import { useDates } from '@/shared/forms/use-dates';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import type { Asked } from './case-forms';
import { CaseTimeline } from './case-timeline';
import { CaseBadge, LevelMark, MeetingBadge, OverdueBadge, TaskBadge } from './marks';
import { useCase, useDisciplineOverview } from './queries';
import type { DisciplineBase } from './query';
import { useDisciplineWords } from './use-words';

const CaseForm = whenOpened(() => import('./case-forms').then((module) => module.CaseForm));
const VerifyForm = whenOpened(() => import('./verify-form').then((module) => module.VerifyForm));

/** One case from the report to the decision. Every workspace shows it with this same page. */
export function CasePage({ caseId, base }: { caseId: string; base: DisciplineBase }) {
  const t = useTranslations('Discipline');
  const common = useTranslations('Common');
  const query = useCase(caseId);
  return (
    <>
      <Link
        href={base}
        className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('allCases')}
      </Link>
      <QueryView
        query={query}
        page
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(kase) => <Case kase={kase} />}
      </QueryView>
    </>
  );
}

function Case({ kase }: { kase: DisciplineCase }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const words = useDisciplineWords();
  const today = useDisciplineOverview().data?.today;
  const [form, setForm] = useState<{ key: number; open: boolean; asked: Asked | null }>({
    key: 0,
    open: false,
    asked: null,
  });
  const [checking, setChecking] = useState<{
    key: number;
    open: boolean;
    task: CorrectiveTask | null;
  }>({ key: 0, open: false, task: null });
  const ask = (asked: Asked) => setForm(({ key }) => ({ key: key + 1, open: true, asked }));
  const { summary, incident, limited } = kase;
  return (
    <div className="grid grid-cols-1 gap-4">
      <header>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Text as="h1" variant="title">
            {localized(summary.student.name)}
          </Text>
          <CaseBadge status={summary.status} />
          {summary.overdue ? <OverdueBadge /> : null}
        </div>
        <p className="text-ink-secondary">
          {words.place(summary)} · {t('roll', { roll: format.number(summary.student.roll) })} ·{' '}
          {summary.student.institutionalId} · {summary.reference}
        </p>
      </header>
      {limited ? <Alert tone="info" title={t('limited')} /> : null}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid grid-cols-1 gap-4 lg:col-start-2 lg:row-start-1">
          <Level kase={kase} />
          <Steps kase={kase} ask={ask} />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:col-start-1 lg:row-start-1">
          <Card aria-labelledby="case-incident">
            <CardHeader
              title={t('incident')}
              titleId="case-incident"
              action={
                kase.may.correct ? (
                  <Button variant="ghost" size="sm" onClick={() => ask({ what: 'correct' })}>
                    <PencilLine aria-hidden />
                    {t('act.correct')}
                  </Button>
                ) : null
              }
            />
            <div className="border-t border-line px-4 py-3 md:px-6">
              <p className="mb-2 break-words whitespace-pre-line">{incident.description}</p>
              <Facts
                items={[
                  [t('categoryLabel'), t(`category.${incident.category}`)],
                  [t('occurredOn'), dates.date(summary.occurredOn)],
                  ...(incident.lesson ? [[t('lesson'), localized(incident.lesson)] as const] : []),
                  [t('reportedBy'), localized(summary.reportedBy.name)],
                  ...(incident.evidence
                    ? [
                        [
                          t('evidence'),
                          <span key="evidence" className="block sm:text-right">
                            {t(`evidenceKind.${incident.evidence.kind}`)}:{' '}
                            {incident.evidence.reference}
                            {incident.evidence.note ? (
                              <span className="block text-label font-normal text-ink-secondary">
                                {incident.evidence.note}
                              </span>
                            ) : null}
                          </span>,
                        ] as const,
                      ]
                    : []),
                ]}
              />
              {incident.recorded.description !== incident.description ||
              incident.recorded.category !== incident.category ? (
                <p className="mt-2 border-l-2 border-line pl-3 text-label text-ink-secondary">
                  {t('firstWritten')}: {t(`category.${incident.recorded.category}`)}.{' '}
                  {incident.recorded.description}
                </p>
              ) : null}
            </div>
          </Card>
          <Corrections kase={kase} ask={ask} />
          <Tasks
            kase={kase}
            ask={ask}
            onVerify={(task) => setChecking(({ key }) => ({ key: key + 1, open: true, task }))}
          />
          {limited ? null : (
            <>
              <Support kase={kase} ask={ask} />
              <Guardians kase={kase} ask={ask} />
            </>
          )}
          <Resolutions kase={kase} />
          <CaseTimeline events={kase.timeline} />
        </div>
      </div>
      {form.asked && today ? (
        <CaseForm
          key={form.key}
          open={form.open}
          onOpenChange={(open: boolean) => setForm((now) => ({ ...now, open }))}
          kase={kase}
          today={today}
          asked={form.asked}
        />
      ) : null}
      {checking.task ? (
        <VerifyForm
          key={`check-${checking.key}`}
          open={checking.open}
          onOpenChange={(open: boolean) => setChecking((now) => ({ ...now, open }))}
          task={checking.task}
          student={summary.student}
        />
      ) : null}
    </div>
  );
}

/** Where the case stands and why, in sentences. The counted incidents stay a separate figure. */
function Level({ kase }: { kase: DisciplineCase }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const dates = useDates();
  const format = useFormat();
  const { summary, warning, guidance, levels } = kase;
  const level = levels[summary.level - 1];
  return (
    <Card aria-labelledby="case-level">
      <CardHeader title={t('levelTitle')} titleId="case-level" />
      <div className="grid gap-3 border-t border-line px-4 py-4 md:px-6">
        {summary.state === 'open' ? (
          <LevelMark level={summary.level} name={level?.name} className="text-lead" />
        ) : (
          <p className="text-lead font-semibold">
            {t('reached', { level: format.number(summary.level) })}
          </p>
        )}
        <p>
          {summary.state === 'resolved'
            ? t('levelResolved')
            : t('levelWith', { name: level ? localized(level.name) : '' })}
        </p>
        {summary.reviewBy ? (
          <p className={summary.overdue ? 'font-semibold text-warning' : 'text-ink-secondary'}>
            {t(summary.overdue ? 'reviewWas' : 'reviewByDate', {
              date: dates.date(summary.reviewBy),
            })}
          </p>
        ) : null}
        {summary.mayMoveUp ? (
          <p className="text-ink-secondary">{t(`moveUp.${summary.mayMoveUp}`)}</p>
        ) : null}
        <dl className="grid gap-2 border-t border-line pt-3">
          <div>
            <dt className="text-label text-ink-secondary">{t('activeWarning')}</dt>
            <dd>
              <LevelMark level={warning.level} name={warning.name} />
              {warning.endsOn ? (
                <span className="block text-label text-ink-secondary">
                  {t('warningEnds', { date: dates.date(warning.endsOn) })}
                </span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-label text-ink-secondary">{t('incidentsKept')}</dt>
            <dd className="font-semibold">{format.number(warning.incidents)}</dd>
          </div>
          <div>
            <dt className="text-label text-ink-secondary">
              {t('counted', { count: guidance.withinDays })}
            </dt>
            <dd className="font-semibold">
              {format.number(guidance.incidents)}
              {guidance.step ? (
                <span className="block text-label font-normal text-ink-secondary">
                  {t('guidance', { step: localized(guidance.step) })}
                </span>
              ) : null}
            </dd>
          </div>
        </dl>
        {kase.sample ? <p className="text-caption text-ink-muted">{t('sample')}</p> : null}
      </div>
    </Card>
  );
}

/** Only what this person may do now. The first one is what the case waits for most. */
function Steps({ kase, ask }: { kase: DisciplineCase; ask: (asked: Asked) => void }) {
  const t = useTranslations('Discipline');
  const format = useFormat();
  const { may, summary } = kase;
  const steps: { key: string; icon: LucideIcon; label: string; asked: Asked }[] = [
    ...may.escalateTo.map((toLevel) => ({
      key: `escalate-${toLevel}`,
      icon: ArrowUpRight,
      label: t('act.escalate', { level: format.number(toLevel) }),
      asked: { what: 'escalate', toLevel } as const,
    })),
    ...(
      [
        ['assignTask', 'assign', ListPlus],
        ['review', 'review', ClipboardPen],
        ['intervene', 'intervene', HandHeart],
        ['contact', 'contact', MessageSquareText],
        ['meet', 'meet', CalendarPlus],
        ['resolve', 'resolve', CircleCheck],
        ['reopen', 'reopen', RotateCcw],
      ] as const
    )
      .filter(([right]) => may[right])
      .map(([, what, icon]) => ({ key: what, icon, label: t(`act.${what}`), asked: { what } })),
  ];
  // Finished work with a good result leads to an end, not to a next level. So does the last level.
  const done = kase.tasks[0]?.state === 'verified_completed' && !summary.mayMoveUp;
  const last = summary.level === kase.levels.length;
  const first = (done || last) && may.resolve ? 'resolve' : steps[0]?.key;
  // The main step stands on top, whichever it is.
  const sorted = [...steps].sort((a, b) => Number(b.key === first) - Number(a.key === first));
  return (
    <Card aria-labelledby="case-steps">
      <CardHeader title={t('steps')} titleId="case-steps" />
      <div className="grid gap-2 border-t border-line px-4 py-4 md:px-6">
        {steps.length === 0 ? (
          <p className="flex items-start gap-2 text-ink-secondary">
            <Info className="mt-0.5 size-4.5 shrink-0" aria-hidden />
            {t(summary.state === 'resolved' ? 'noStepsResolved' : 'noSteps')}
          </p>
        ) : (
          sorted.map(({ key, icon: Icon, label, asked }) => (
            <Button
              key={key}
              variant={key === first ? 'primary' : 'secondary'}
              className="w-full justify-start whitespace-normal"
              onClick={() => ask(asked)}
            >
              <Icon aria-hidden />
              {label}
            </Button>
          ))
        )}
      </div>
    </Card>
  );
}

function Section({
  id,
  title,
  description,
  empty,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  /** Said when there is nothing to list. */
  empty?: string;
  children?: ReactNode;
}) {
  return (
    <Card aria-labelledby={id}>
      <CardHeader title={title} titleId={id} description={description} />
      {empty ? (
        <p className="border-t border-line px-4 py-4 text-ink-secondary md:px-6">{empty}</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">{children}</ul>
      )}
    </Card>
  );
}

const row = 'grid gap-2 px-4 py-4 md:px-6';

function Tasks({
  kase,
  ask,
  onVerify,
}: {
  kase: DisciplineCase;
  ask: (asked: Asked) => void;
  onVerify: (task: CorrectiveTask) => void;
}) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const dates = useDates();
  const moment = useMoment();
  const words = useDisciplineWords();
  return (
    <Section
      id="case-tasks"
      title={t('tasks')}
      empty={kase.tasks.length === 0 ? t('noTaskYet') : undefined}
    >
      {kase.tasks.map((task) => (
        <li key={task.id} className={row}>
          <p className="flex flex-wrap items-center gap-2">
            <TaskBadge state={task.state} />
            <span className="text-label text-ink-secondary">
              {t('dueDate', { date: dates.date(task.dueOn) })}
            </span>
          </p>
          <p className="break-words">{task.instructions}</p>
          <p className="text-label text-ink-secondary">
            {t('assignedBy', {
              name: localized(task.assignedBy),
              date: dates.date(task.assignedOn),
            })}{' '}
            {t('reviewedBy', { name: localized(task.reviewer.name) })}{' '}
            {task.reviewLesson
              ? t('reviewIn', { lesson: words.lesson(task.reviewLesson) })
              : t('reviewOn', { date: dates.date(task.reviewOn) })}
          </p>
          {task.lessonMoved ? (
            <p className="text-label font-semibold text-warning">{t('lessonMoved')}</p>
          ) : null}
          {task.verifications.map((item) => (
            <p key={item.at} className="border-l-2 border-line pl-3 text-label">
              <span className="font-semibold">{t(`result.${item.result}`)}</span>
              <span className="block text-ink-secondary">
                {localized(item.by)}, {moment(item.at)}
              </span>
              {item.note}
            </p>
          ))}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {task.mayVerify ? <Button onClick={() => onVerify(task)}>{t('verify')}</Button> : null}
            {task.mayChange ? (
              <>
                <Button variant="secondary" onClick={() => ask({ what: 'reschedule', task })}>
                  {t('act.reschedule')}
                </Button>
                <Button variant="ghost" onClick={() => ask({ what: 'cancelTask', task })}>
                  {t('act.cancelTask')}
                </Button>
              </>
            ) : null}
          </div>
        </li>
      ))}
    </Section>
  );
}

function Support({ kase, ask }: { kase: DisciplineCase; ask: (asked: Asked) => void }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const dates = useDates();
  return (
    <Section
      id="case-support"
      title={t('supportTitle')}
      empty={kase.interventions.length === 0 ? t('noSupport') : undefined}
    >
      {kase.interventions.map((item) => (
        <li key={item.id} className={row}>
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{t(`support.${item.kind}`)}</span>
            <Badge tone={item.outcome === 'ongoing' ? 'info' : 'neutral'}>
              {t(`result.${item.outcome}`)}
            </Badge>
          </p>
          <p className="break-words">{item.plan}</p>
          <p className="text-label text-ink-secondary">
            {localized(item.startedBy)} · {t('followUpDate', { date: dates.date(item.followUpOn) })}
          </p>
          {item.note ? <p className="border-l-2 border-line pl-3 text-label">{item.note}</p> : null}
          {item.mayClose ? (
            <Button
              variant="secondary"
              className="justify-self-start"
              onClick={() => ask({ what: 'closeSupport', support: item })}
            >
              {t('act.closeSupport')}
            </Button>
          ) : null}
        </li>
      ))}
    </Section>
  );
}

function Guardians({ kase, ask }: { kase: DisciplineCase; ask: (asked: Asked) => void }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const dates = useDates();
  const moment = useMoment();
  const nothing = kase.contacts.length + kase.meetings.length === 0;
  return (
    <Section
      id="case-guardians"
      title={t('guardianTitle')}
      description={t(kase.guardians > 0 ? 'guardianAbout' : 'noGuardian')}
      empty={nothing ? t('noContact') : undefined}
    >
      {kase.meetings.map((meeting) => (
        <li key={meeting.id} className={row}>
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{t('meeting')}</span>
            <MeetingBadge status={meeting.status} />
          </p>
          <p className="break-words">{meeting.purpose}</p>
          {meeting.date && meeting.startsAt && meeting.endsAt ? (
            <p className="text-label text-ink-secondary">
              {dates.date(meeting.date)}, {dates.hours(meeting.startsAt, meeting.endsAt)} ·{' '}
              {meeting.place}
            </p>
          ) : null}
          {(
            [
              ['answer', 'askedOtherTime'],
              ['outcome', 'meetingOutcome'],
              ['followUp', 'followUp'],
              ['internalNote', 'internalNote'],
            ] as const
          )
            .filter(([key]) => meeting[key])
            .map(([key, label]) => (
              <p key={key} className="text-label">
                <span className="font-semibold">{t(label)}: </span>
                {meeting[key]}
              </p>
            ))}
          {meeting.attended.length > 0 ? (
            <p className="text-label text-ink-secondary">
              {t('cameNames', {
                names: meeting.attended.map((person) => localized(person.name)).join(', '),
              })}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {meeting.mayRecord ? (
              <Button onClick={() => ask({ what: 'record', meeting })}>{t('act.record')}</Button>
            ) : null}
            {meeting.maySchedule ? (
              <Button
                variant={meeting.status === 'requested' ? 'primary' : 'secondary'}
                onClick={() => ask({ what: 'schedule', meeting })}
              >
                {t(meeting.status === 'requested' ? 'act.schedule' : 'act.rescheduleMeeting')}
              </Button>
            ) : null}
            {meeting.mayCancel ? (
              <Button variant="ghost" onClick={() => ask({ what: 'cancelMeeting', meeting })}>
                {t('act.cancelMeeting')}
              </Button>
            ) : null}
          </div>
        </li>
      ))}
      {kase.contacts.map((contact) => (
        <li key={contact.id} className={row}>
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{t(`contact.${contact.kind}`)}</span>
            <Badge
              tone={
                contact.state === 'acknowledged'
                  ? 'success'
                  : contact.state === 'waiting'
                    ? 'info'
                    : 'neutral'
              }
            >
              {t(`contactState.${contact.state}`)}
            </Badge>
          </p>
          <p className="break-words">{contact.message}</p>
          <p className="text-label text-ink-secondary">
            {localized(contact.sentBy)}, {moment(contact.sentAt)} ·{' '}
            {t('answerByDate', { date: dates.date(contact.answerBy) })}
          </p>
          {contact.acknowledgements.map((item) => (
            <p key={item.at} className="border-l-2 border-line pl-3 text-label">
              {t('readBy', { name: localized(item.name), at: moment(item.at) })}
              {item.note ? <span className="block">{item.note}</span> : null}
            </p>
          ))}
          {contact.state === 'no_answer' ? (
            <p className="text-label text-ink-secondary">{t('silence')}</p>
          ) : null}
        </li>
      ))}
    </Section>
  );
}

function Corrections({ kase, ask }: { kase: DisciplineCase; ask: (asked: Asked) => void }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const moment = useMoment();
  if (kase.corrections.length === 0) return null;
  return (
    <Section id="case-corrections" title={t('corrections')}>
      {kase.corrections.map((item) => (
        <li key={item.id} className={row}>
          <p className="flex flex-wrap items-center gap-2">
            <Badge
              tone={
                item.status === 'requested'
                  ? 'warning'
                  : item.status === 'approved'
                    ? 'success'
                    : 'neutral'
              }
            >
              {t(`result.${item.status}`)}
            </Badge>
            <span className="text-label text-ink-secondary">
              {localized(item.requestedBy)}, {moment(item.requestedAt)}
            </span>
          </p>
          <p className="break-words">{item.after.description}</p>
          <p className="text-label text-ink-secondary">{item.reason}</p>
          {item.decidedBy && item.decidedAt ? (
            <p className="border-l-2 border-line pl-3 text-label">
              {localized(item.decidedBy)}, {moment(item.decidedAt)}
              {item.note ? <span className="block">{item.note}</span> : null}
            </p>
          ) : null}
          {item.mayDecide ? (
            <Button
              className="justify-self-start"
              onClick={() => ask({ what: 'decideCorrection', correction: item })}
            >
              {t('act.decideCorrection')}
            </Button>
          ) : null}
        </li>
      ))}
    </Section>
  );
}

function Resolutions({ kase }: { kase: DisciplineCase }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  if (kase.resolutions.length === 0) return null;
  return (
    <Section id="case-resolutions" title={t('resolutions')}>
      {kase.resolutions.map((item) => (
        <li key={item.number} className={row}>
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">
              {t('resolutionNumber', { number: format.number(item.number) })}
            </span>
            <Badge tone={item.reopened ? 'neutral' : 'success'}>
              {t(`result.${item.outcome}`)}
            </Badge>
          </p>
          {item.reason ? <p className="break-words">{item.reason}</p> : null}
          <p className="text-label text-ink-secondary">
            {localized(item.by)}, {moment(item.at)} ·{' '}
            {t('level', { level: format.number(item.level) })} ·{' '}
            {t('underPolicy', { number: format.number(item.policyRevision) })}
          </p>
          {item.reopened ? (
            <p className="border-l-2 border-line pl-3 text-label">
              {t('reopenedBy', {
                name: localized(item.reopened.by),
                at: moment(item.reopened.at),
              })}
              <span className="block">{item.reopened.reason}</span>
            </p>
          ) : null}
        </li>
      ))}
    </Section>
  );
}
