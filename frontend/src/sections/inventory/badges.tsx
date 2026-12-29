'use client';

import {
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  RotateCcw,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/design-system/components/badge';

type Look = { tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger'; icon: LucideIcon };

/** One look for one meaning, whatever kind of paper it stands on. */
const looks = {
  draft: { tone: 'neutral', icon: CircleDashed },
  submitted: { tone: 'warning', icon: Clock },
  requested: { tone: 'warning', icon: Clock },
  waiting: { tone: 'warning', icon: Clock },
  selection_submitted: { tone: 'warning', icon: Clock },
  open: { tone: 'info', icon: CircleDashed },
  approved: { tone: 'success', icon: CircleCheck },
  rejected: { tone: 'danger', icon: CircleAlert },
  cancelled: { tone: 'neutral', icon: Ban },
  sent: { tone: 'info', icon: Truck },
  partially_received: { tone: 'warning', icon: Truck },
  completed: { tone: 'success', icon: CircleCheck },
  unpaid: { tone: 'info', icon: CircleDashed },
  partially_paid: { tone: 'warning', icon: Clock },
  paid: { tone: 'success', icon: CircleCheck },
  pending: { tone: 'warning', icon: Clock },
  failed: { tone: 'danger', icon: CircleAlert },
  partly_returned: { tone: 'neutral', icon: RotateCcw },
  returned: { tone: 'neutral', icon: RotateCcw },
  voided: { tone: 'neutral', icon: Ban },
  active: { tone: 'success', icon: CircleCheck },
  archived: { tone: 'neutral', icon: Ban },
} as const satisfies Record<string, Look>;

export type Status = keyof typeof looks;

export function StatusBadge({ status }: { status: Status }) {
  const t = useTranslations('Inventory.status');
  return <Badge {...looks[status]}>{t(status)}</Badge>;
}

export function LowBadge() {
  const t = useTranslations('Inventory.items');
  return (
    <Badge tone="danger" icon={CircleAlert}>
      {t('low')}
    </Badge>
  );
}

/** Whether what the stores add up to is also what the ledger says, in words. */
export function AgreesBadge({ agrees }: { agrees: boolean }) {
  const t = useTranslations('Inventory.reports');
  return (
    <Badge tone={agrees ? 'success' : 'danger'} icon={agrees ? CircleCheck : CircleAlert}>
      {t(agrees ? 'agrees' : 'differs')}
    </Badge>
  );
}
