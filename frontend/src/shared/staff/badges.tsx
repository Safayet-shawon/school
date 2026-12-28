'use client';

import {
  Ban,
  Briefcase,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  Coffee,
  Copy,
  EyeOff,
  FilePen,
  Plane,
  RotateCcw,
  Send,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type {
  EmploymentStatus,
  PayrollSettlementStatus,
  PayrollStatus,
  StaffDayStatus,
  StaffEventStatus,
  StaffRequestStatus,
  StaffTaskStatus,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';

export interface Look {
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  icon: LucideIcon;
}

export const dayLook: Record<StaffDayStatus, Look> = {
  off: { tone: 'neutral', icon: Coffee },
  scheduled: { tone: 'neutral', icon: CircleDashed },
  working: { tone: 'info', icon: Briefcase },
  present: { tone: 'success', icon: CircleCheck },
  late: { tone: 'warning', icon: Clock },
  absent: { tone: 'danger', icon: UserX },
  on_leave: { tone: 'info', icon: Plane },
  incomplete: { tone: 'danger', icon: CircleAlert },
  not_recorded: { tone: 'neutral', icon: EyeOff },
};
const requestLook: Record<StaffRequestStatus, Look> = {
  pending: { tone: 'warning', icon: Clock },
  approved: { tone: 'success', icon: CircleCheck },
  rejected: { tone: 'danger', icon: Ban },
  cancelled: { tone: 'neutral', icon: RotateCcw },
};
const eventLook: Record<StaffEventStatus, Look> = {
  accepted: { tone: 'success', icon: CircleCheck },
  duplicate: { tone: 'neutral', icon: Copy },
  conflicting: { tone: 'danger', icon: CircleAlert },
  unknown_employee: { tone: 'danger', icon: UserX },
  unknown_device: { tone: 'danger', icon: CircleAlert },
  wrong_school: { tone: 'danger', icon: CircleAlert },
  invalid_time: { tone: 'danger', icon: CircleAlert },
  clock_difference: { tone: 'warning', icon: Clock },
  dismissed: { tone: 'neutral', icon: Ban },
};
const taskLook: Record<StaffTaskStatus, Look> = {
  assigned: { tone: 'neutral', icon: CircleDashed },
  in_progress: { tone: 'info', icon: Clock },
  done: { tone: 'success', icon: CircleCheck },
  cancelled: { tone: 'neutral', icon: Ban },
};
const payrollLook: Record<PayrollStatus, Look> = {
  draft: { tone: 'neutral', icon: FilePen },
  submitted: { tone: 'warning', icon: Send },
  returned: { tone: 'danger', icon: RotateCcw },
  approved: { tone: 'success', icon: CircleCheck },
  published: { tone: 'success', icon: CircleCheck },
  reversed: { tone: 'neutral', icon: RotateCcw },
  cancelled: { tone: 'neutral', icon: Ban },
};
const settlementLook: Record<PayrollSettlementStatus, Look> = {
  unpaid: { tone: 'warning', icon: CircleDashed },
  partly_paid: { tone: 'warning', icon: Clock },
  paid: { tone: 'success', icon: CircleCheck },
};
const employmentLook: Record<EmploymentStatus, Look> = {
  active: { tone: 'success', icon: CircleCheck },
  on_notice: { tone: 'warning', icon: Clock },
  ended: { tone: 'neutral', icon: Ban },
};

export function DayBadge({ status }: { status: StaffDayStatus }) {
  return <Badge {...dayLook[status]}>{useTranslations('Hr.dayStatus')(status)}</Badge>;
}
export function RequestBadge({ status }: { status: StaffRequestStatus }) {
  return <Badge {...requestLook[status]}>{useTranslations('Hr.requestStatus')(status)}</Badge>;
}
export function EventBadge({ status }: { status: StaffEventStatus }) {
  return <Badge {...eventLook[status]}>{useTranslations('Hr.eventStatus')(status)}</Badge>;
}
export function TaskBadge({ status, overdue }: { status: StaffTaskStatus; overdue?: boolean }) {
  const t = useTranslations('Hr.taskStatus');
  return overdue ? (
    <Badge tone="danger" icon={CircleAlert}>
      {t('overdue')}
    </Badge>
  ) : (
    <Badge {...taskLook[status]}>{t(status)}</Badge>
  );
}
export function PayrollBadge({ status }: { status: PayrollStatus }) {
  return <Badge {...payrollLook[status]}>{useTranslations('Hr.payrollStatus')(status)}</Badge>;
}
export function SettlementBadge({ status }: { status: PayrollSettlementStatus }) {
  return <Badge {...settlementLook[status]}>{useTranslations('Hr.settlement')(status)}</Badge>;
}
export function EmploymentBadge({ status }: { status: EmploymentStatus }) {
  return <Badge {...employmentLook[status]}>{useTranslations('Hr.employment')(status)}</Badge>;
}
