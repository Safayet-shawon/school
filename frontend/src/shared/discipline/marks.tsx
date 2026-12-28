'use client';

import {
  BadgeCheck,
  Ban,
  CalendarCheck,
  CalendarClock,
  CircleCheck,
  CircleX,
  Clock,
  Hourglass,
  Inbox,
  ListChecks,
  LockKeyhole,
  RotateCcw,
  Scale,
  Star,
  UserRoundX,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type {
  CaseStatus,
  ClearanceState,
  CorrectiveTaskState,
  LocalizedText,
  MeetingStatus,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';

type Look = readonly ['neutral' | 'info' | 'success' | 'warning' | 'danger', LucideIcon];

const caseLooks: Record<CaseStatus, Look> = {
  task_assigned: ['info', ListChecks],
  review_due: ['warning', CalendarCheck],
  needs_decision: ['warning', Hourglass],
  resolved: ['success', CircleCheck],
};
const taskLooks: Record<CorrectiveTaskState, Look> = {
  assigned: ['info', ListChecks],
  awaiting_review: ['warning', CalendarCheck],
  verified_completed: ['success', BadgeCheck],
  verified_incomplete: ['warning', CircleX],
  rescheduled: ['info', RotateCcw],
  cancelled: ['neutral', Ban],
};
const meetingLooks: Record<MeetingStatus, Look> = {
  requested: ['warning', Inbox],
  scheduled: ['info', CalendarClock],
  confirmed: ['success', CalendarCheck],
  completed: ['success', CircleCheck],
  not_attended: ['neutral', UserRoundX],
  cancelled: ['neutral', Ban],
};
const clearanceLooks: Record<ClearanceState, Look> = {
  clear: ['success', CircleCheck],
  review_required: ['warning', Hourglass],
  decision_pending: ['info', Scale],
  restricted: ['danger', LockKeyhole],
  cleared_by_override: ['success', BadgeCheck],
};

export function CaseBadge({ status }: { status: CaseStatus }) {
  const t = useTranslations('Discipline.caseStatus');
  const [tone, icon] = caseLooks[status];
  return (
    <Badge tone={tone} icon={icon}>
      {t(status)}
    </Badge>
  );
}

export function TaskBadge({ state }: { state: CorrectiveTaskState }) {
  const t = useTranslations('Discipline.taskState');
  const [tone, icon] = taskLooks[state];
  return (
    <Badge tone={tone} icon={icon}>
      {t(state)}
    </Badge>
  );
}

export function MeetingBadge({ status }: { status: MeetingStatus }) {
  const t = useTranslations('Discipline.meetingStatus');
  const [tone, icon] = meetingLooks[status];
  return (
    <Badge tone={tone} icon={icon}>
      {t(status)}
    </Badge>
  );
}

export function ClearanceBadge({ state }: { state: ClearanceState }) {
  const t = useTranslations('Discipline.clearanceState');
  const [tone, icon] = clearanceLooks[state];
  return (
    <Badge tone={tone} icon={icon}>
      {t(state)}
    </Badge>
  );
}

export function OverdueBadge() {
  const t = useTranslations('Discipline');
  return (
    <Badge tone="warning" icon={Clock}>
      {t('overdue')}
    </Badge>
  );
}

/** The level in stars and always in words, because stars alone explain nothing. */
export function LevelMark({
  level,
  name,
  className,
}: {
  level: number;
  name?: LocalizedText | null;
  className?: string;
}) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const format = useFormat();
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-2', className)}>
      <span aria-hidden className="inline-flex gap-0.5">
        {[1, 2, 3, 4].map((star) => (
          <Star
            key={star}
            className={cn(
              'size-4',
              star <= level ? 'fill-current text-warning' : 'text-line-strong',
            )}
          />
        ))}
      </span>
      <span className="font-semibold">
        {level === 0
          ? t('noWarning')
          : name
            ? t('levelNamed', { level: format.number(level), name: localized(name) })
            : t('level', { level: format.number(level) })}
      </span>
    </span>
  );
}
