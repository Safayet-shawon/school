import {
  Archive,
  Ban,
  CalendarClock,
  CircleCheck,
  CirclePause,
  Clock,
  Flag,
  Mail,
  PencilLine,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/design-system/components/badge';

const looks = {
  active: ['success', CircleCheck],
  scheduled: ['info', CalendarClock],
  upcoming: ['info', CalendarClock],
  invited: ['info', Mail],
  draft: ['neutral', PencilLine],
  completed: ['neutral', Flag],
  archived: ['neutral', Archive],
  expired: ['neutral', Clock],
  revoked: ['neutral', Ban],
  paused: ['warning', CirclePause],
  cancelled: ['warning', Ban],
  suspended: ['danger', CirclePause],
} as const satisfies Record<
  string,
  readonly ['success' | 'info' | 'neutral' | 'warning' | 'danger', LucideIcon]
>;

export type AnyStatus = keyof typeof looks;

/** The same word, colour and icon for a state on every screen. */
export function StatusBadge({ status }: { status: AnyStatus }) {
  const t = useTranslations('Admin.status');
  const [tone, icon] = looks[status];
  return (
    <Badge tone={tone} icon={icon}>
      {t(status)}
    </Badge>
  );
}
