'use client';

import {
  BadgeCheck,
  Ban,
  CalendarCheck,
  CircleCheck,
  CircleDashed,
  CircleX,
  FileLock,
  FilePen,
  Globe,
  Hourglass,
  Inbox,
  ListChecks,
  LockKeyhole,
  Scale,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type {
  ClearanceState,
  ExamStage,
  PaperStatus,
  QuestionStatus,
  RegisterState,
  StudentResult,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Alert } from '@/design-system/components/states';
import { useFormat } from '@/i18n/use-format';

type Look = readonly ['neutral' | 'info' | 'success' | 'warning' | 'danger', LucideIcon];

const looks = {
  stage: {
    draft: ['neutral', FilePen],
    scheduled: ['info', CalendarCheck],
    marks_entry: ['info', FilePen],
    verification: ['warning', ListChecks],
    approval: ['warning', Scale],
    ready: ['success', BadgeCheck],
    published: ['success', Globe],
    cancelled: ['neutral', Ban],
  } satisfies Record<ExamStage, Look>,
  registerState: {
    not_started: ['neutral', CircleDashed],
    draft: ['info', FilePen],
    submitted: ['warning', Inbox],
    verified: ['info', ListChecks],
    approved: ['success', BadgeCheck],
    published: ['success', Globe],
  } satisfies Record<RegisterState, Look>,
  resultStatus: {
    incomplete: ['warning', CircleDashed],
    passed: ['success', CircleCheck],
    failed: ['danger', CircleX],
  } satisfies Record<StudentResult['status'], Look>,
  questionStatus: {
    draft: ['neutral', FilePen],
    active: ['success', CircleCheck],
    retired: ['neutral', Ban],
  } satisfies Record<QuestionStatus, Look>,
  paperStatus: {
    draft: ['neutral', FilePen],
    in_review: ['warning', Hourglass],
    approved: ['success', BadgeCheck],
    locked: ['info', FileLock],
  } satisfies Record<PaperStatus, Look>,
  clearance: {
    clear: ['success', CircleCheck],
    review_required: ['warning', Hourglass],
    decision_pending: ['info', Scale],
    restricted: ['danger', LockKeyhole],
    cleared_by_override: ['success', BadgeCheck],
  } satisfies Record<ClearanceState, Look>,
  decision: {
    requested: ['warning', Hourglass],
    proposed: ['warning', Hourglass],
    approved: ['success', CircleCheck],
    rejected: ['neutral', CircleX],
  } satisfies Record<string, Look>,
};
type Looks = typeof looks;

/** The state of something, always in words. The colour and the sign only repeat it. */
export function ExamBadge<Kind extends keyof Looks>({
  kind,
  value,
}: {
  kind: Kind;
  value: keyof Looks[Kind] & string;
}) {
  const t = useTranslations('Examinations');
  const [tone, icon] = looks[kind][value] as unknown as Look;
  return (
    <Badge tone={tone} icon={icon}>
      {t(`${kind}.${value}` as 'stage.draft')}
    </Badge>
  );
}

/** Rules nobody at the school has approved yet are never shown as if they were its own. */
export function SampleRules({
  policy,
  className,
}: {
  policy: { revision: number; sample: boolean } | null;
  className?: string;
}) {
  const t = useTranslations('Examinations');
  const format = useFormat();
  if (policy && !policy.sample) return null;
  return (
    <Alert
      tone={policy ? 'info' : 'warning'}
      title={t(policy ? 'sampleTitle' : 'noPolicyTitle')}
      className={className}
    >
      {policy ? t('sampleBody', { number: format.number(policy.revision) }) : t('noPolicyBody')}
    </Alert>
  );
}
