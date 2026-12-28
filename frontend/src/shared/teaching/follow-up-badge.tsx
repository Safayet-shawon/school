import { CircleCheck, CircleDashed, Clock, ListChecks } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { HomeworkFollowUpSummary, HomeworkState } from '@/api/types';
import { Badge } from '@/design-system/components/badge';

export const followUpStates = [
  'assigned',
  'pending',
  'recorded',
  'reviewed',
] as const satisfies HomeworkState[];

const looks = {
  assigned: ['neutral', Clock],
  pending: ['warning', CircleDashed],
  recorded: ['info', ListChecks],
  reviewed: ['success', CircleCheck],
} as const;

/** How far the teacher is with a piece of homework, and how many students are marked. */
export function FollowUpBadge({ followUp }: { followUp: HomeworkFollowUpSummary }) {
  const t = useTranslations('Planning.followUp');
  const [tone, icon] = looks[followUp.state];
  return (
    <Badge tone={followUp.overdue ? 'danger' : tone} icon={icon}>
      {t(followUp.overdue ? 'state_overdue' : `state_${followUp.state}`)}
      {followUp.state === 'assigned'
        ? null
        : `, ${t('counts', { done: followUp.done, total: followUp.total })}`}
    </Badge>
  );
}
