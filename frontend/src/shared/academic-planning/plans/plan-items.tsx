'use client';

import { FileText, ListChecks, NotebookPen, Pencil, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { planningService } from '@/api/services/planning';
import type { Homework, LessonPlan, PlanStatus } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Disclosure } from '@/design-system/components/collapsible';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { ReasonDialog } from '@/shared/records/reason-dialog';
import { StatusBadge } from '@/shared/records/status-badge';
import { useMoment } from '@/shared/records/use-moment';
import { FollowUpBadge } from '@/shared/teaching/follow-up-badge';
import { useChange } from '../queries';
import { useRefusal } from '../use-refusal';

/** The day in large figures, so a list of plans reads like a diary. */
function DayMark({ date }: { date: string }) {
  const format = useFormat();
  const at = new Date(`${date}T12:00:00Z`);
  return (
    <time
      dateTime={date}
      className="grid w-14 shrink-0 content-center justify-items-center self-start rounded-control bg-primary-soft py-1.5 text-primary"
    >
      <span className="text-heading leading-none font-semibold tabular-nums">
        {format.dateTime(at, { day: 'numeric', timeZone: 'UTC' })}
      </span>
      <span className="mt-1 text-caption">
        {format.dateTime(at, { month: 'short', timeZone: 'UTC' })}
      </span>
    </time>
  );
}

function Item({
  date,
  title,
  badges,
  facts,
  actions,
  children,
}: {
  date: string;
  title: string;
  badges: ReactNode;
  facts: readonly ReactNode[];
  actions: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations('Planning.plans');
  return (
    <li className="flex gap-4 px-4 py-4 md:px-6 large-text:flex-col">
      <DayMark date={date} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="font-semibold break-words">{title}</h3>
              {badges}
            </div>
            {facts.filter(Boolean).map((fact, index) => (
              <p key={index} className="text-label text-ink-secondary">
                {fact}
              </p>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">{actions}</div>
        </div>
        <Disclosure title={t('details')} triggerClassName="text-label text-primary">
          <dl className="grid max-w-3xl gap-3 pb-1">{children}</dl>
        </Disclosure>
      </div>
    </li>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <div>
      <dt className="text-label font-semibold">{label}</dt>
      <dd className="break-words whitespace-pre-line text-ink-secondary">{children}</dd>
    </div>
  );
}

/** Publish, archive and bring back: the same steps for both kinds of plans. */
function StatusActions({
  row,
  name,
  send,
  onEdit,
}: {
  row: LessonPlan | Homework;
  name: string;
  send: (status: PlanStatus) => Promise<unknown>;
  onEdit: () => void;
}) {
  const t = useTranslations('Planning.plans');
  const words = useTranslations('Admin.common');
  const refusal = useRefusal();
  const [asking, setAsking] = useState(false);
  const change = useChange(send);
  if (!row.mayChange) return null;
  const go = (status: PlanStatus, message: string) =>
    change.mutate(status, {
      onSuccess: () => {
        setAsking(false);
        toast.success(message);
      },
      onError: (error) => (status === 'archived' ? undefined : toast.error(refusal(error) ?? '')),
    });
  const hidden = <span className="sr-only">: {name}</span>;
  if (row.status === 'archived') {
    return (
      <Button
        variant="secondary"
        size="sm"
        loading={change.isPending}
        onClick={() => go('draft', words('restored', { name }))}
      >
        {words('restore')}
        {hidden}
      </Button>
    );
  }
  return (
    <>
      {row.status === 'draft' ? (
        <Button
          size="sm"
          loading={change.isPending && !asking}
          onClick={() => go('published', t('publishedNow'))}
        >
          <Send aria-hidden />
          {t('publish')}
          {hidden}
        </Button>
      ) : null}
      <Button variant="secondary" size="sm" onClick={onEdit}>
        <Pencil aria-hidden />
        {words('edit')}
        {hidden}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setAsking(true)}>
        {words('archive')}
        {hidden}
      </Button>
      <ReasonDialog
        open={asking}
        onOpenChange={(open) => {
          change.reset();
          setAsking(open);
        }}
        title={words('archiveNamed', { name })}
        description={words('archiveBody')}
        confirmLabel={words('archive')}
        reason="none"
        loading={change.isPending}
        problem={refusal(change.error)}
        onConfirm={() => go('archived', words('archived', { name }))}
      />
    </>
  );
}

export function LessonPlanItem({
  plan,
  onEdit,
  onHomework,
}: {
  plan: LessonPlan;
  onEdit: () => void;
  onHomework: () => void;
}) {
  const t = useTranslations('Planning.plans');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  return (
    <Item
      date={plan.date}
      title={plan.title}
      badges={<StatusBadge status={plan.status} />}
      facts={[
        `${localized(plan.section.name)}, ${localized(plan.subject.name)} · ${localized(plan.teacher.name)}`,
        plan.lesson
          ? `${localized(plan.lesson.period)} · ${dates.hours(plan.lesson.startsAt, plan.lesson.endsAt)}`
          : null,
        plan.chapter ? t('chapterNamed', { name: localized(plan.chapter.title) }) : null,
      ]}
      actions={
        <>
          <StatusActions
            row={plan}
            name={plan.title}
            onEdit={onEdit}
            send={(status) =>
              planningService.setPlanStatus(plan.id, { version: plan.version, status })
            }
          />
          {plan.mayChange && plan.status !== 'archived' ? (
            <Button variant="secondary" size="sm" onClick={onHomework}>
              <NotebookPen aria-hidden />
              {t('addHomework')}
              <span className="sr-only">: {plan.title}</span>
            </Button>
          ) : null}
        </>
      }
    >
      <Detail label={t('objectives')}>{plan.objectives}</Detail>
      <Detail label={t('topics')}>
        {plan.topics.map((topic) => localized(topic.title)).join(', ')}
      </Detail>
      <Detail label={t('activities')}>{plan.activities}</Detail>
      <Detail label={t('materials')}>{plan.materials}</Detail>
      <Detail label={t('duration')}>{format.number(plan.durationMinutes)}</Detail>
      <Detail label={t('term')}>
        {[plan.term, plan.year].flatMap((item) => (item ? [localized(item.name)] : [])).join(', ')}
      </Detail>
      <Detail label={t('notes')}>{plan.notes}</Detail>
      <Detail label={t('homeworkTab')}>
        {plan.homework > 0 ? t('homeworkCount', { count: plan.homework }) : null}
      </Detail>
    </Item>
  );
}

export function HomeworkItem({
  homework,
  onEdit,
  onFollowUp,
}: {
  homework: Homework;
  onEdit: () => void;
  onFollowUp: () => void;
}) {
  const t = useTranslations('Planning.plans');
  const words = useTranslations('Planning.followUp');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const moment = useMoment();
  return (
    <Item
      date={homework.dueOn}
      title={homework.title}
      badges={
        <>
          <Badge tone="neutral">{t(homework.kind)}</Badge>
          {homework.followUp ? (
            <FollowUpBadge followUp={homework.followUp} />
          ) : (
            <StatusBadge status={homework.status} />
          )}
        </>
      }
      facts={[
        `${localized(homework.section.name)}, ${localized(homework.subject.name)} · ${localized(homework.teacher.name)}`,
        t('givenAndDue', {
          given: dates.date(homework.assignedOn),
          due: dates.date(homework.dueOn),
        }),
        homework.lessonPlan ? t('planNamed', { name: homework.lessonPlan.title }) : null,
        homework.chapter ? t('chapterNamed', { name: localized(homework.chapter.title) }) : null,
      ]}
      actions={
        <>
          {homework.followUp?.mayFollowUp ? (
            <Button variant="secondary" size="sm" onClick={onFollowUp}>
              <ListChecks aria-hidden />
              {words('open')}
              <span className="sr-only">: {homework.title}</span>
            </Button>
          ) : null}
          <StatusActions
            row={homework}
            name={homework.title}
            onEdit={onEdit}
            send={(status) =>
              planningService.setHomeworkStatus(homework.id, { version: homework.version, status })
            }
          />
        </>
      }
    >
      <Detail label={t('instructions')}>{homework.instructions}</Detail>
      {homework.files.length > 0 ? (
        <div>
          <dt className="text-label font-semibold">{t('files')}</dt>
          {homework.files.map((file) => (
            <dd key={file.name} className="flex items-center gap-2 text-ink-secondary">
              <FileText className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 break-all">{file.name}</span>
              <span className="text-caption text-ink-muted">
                {t('kilobytes', { size: format.number(Math.max(1, Math.round(file.size / 1024))) })}
              </span>
            </dd>
          ))}
        </div>
      ) : null}
      {homework.amendments.length > 0 ? (
        <div>
          <dt className="text-label font-semibold">
            {t('changes', { count: homework.amendments.length })}
          </dt>
          {homework.amendments.map((item) => (
            <dd key={item.at} className="mt-2 border-l-2 border-line pl-3 text-label">
              <span className="block font-medium">{item.reason}</span>
              <span className="block text-ink-muted">
                {localized(item.by)}, {moment(item.at)}
              </span>
              <span className="block text-ink-secondary">
                {t('before', { title: item.before.title, due: dates.date(item.before.dueOn) })}
              </span>
            </dd>
          ))}
        </div>
      ) : null}
    </Item>
  );
}
