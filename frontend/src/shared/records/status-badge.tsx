import {
  Archive,
  BadgeCheck,
  Ban,
  CalendarClock,
  CircleCheck,
  CircleDashed,
  CirclePause,
  CirclePlay,
  CircleX,
  ClipboardPen,
  Clock,
  DoorOpen,
  FileSearch,
  Flag,
  GraduationCap,
  History,
  Hourglass,
  Inbox,
  Mail,
  MessageCircleQuestion,
  PencilLine,
  RotateCcw,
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
  submitted: ['info', Inbox],
  under_review: ['info', FileSearch],
  needs_information: ['warning', MessageCircleQuestion],
  assessment_pending: ['warning', ClipboardPen],
  accepted: ['success', CircleCheck],
  waitlisted: ['neutral', Hourglass],
  rejected: ['danger', CircleX],
  enrolled: ['success', GraduationCap],
  published: ['success', CircleCheck],
  open: ['success', CircleCheck],
  closed: ['neutral', Ban],
  pending: ['warning', Hourglass],
  verified: ['success', BadgeCheck],
  inactive: ['neutral', DoorOpen],
  alumni: ['info', GraduationCap],
  ended: ['neutral', Clock],
  confirmed: ['success', CircleCheck],
  absent: ['warning', CircleX],
  reviewed: ['info', BadgeCheck],
  running: ['success', CircleCheck],
  past: ['neutral', History],
  withdrawn: ['neutral', Ban],
  requested: ['warning', Hourglass],
  approved: ['success', BadgeCheck],
  superseded: ['neutral', History],
  assigned: ['success', CircleCheck],
  not_started: ['neutral', CircleDashed],
  in_progress: ['info', CirclePlay],
  needs_revision: ['warning', RotateCcw],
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
