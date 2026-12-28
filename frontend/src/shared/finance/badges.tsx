'use client';

import {
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ConcessionStatus, InvoiceStatus, PaymentStatus, RefundStatus } from '@/api/types';
import { Badge } from '@/design-system/components/badge';

type Look = { tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger'; icon: LucideIcon };

const invoiceLook: Record<InvoiceStatus, Look> = {
  unpaid: { tone: 'info', icon: CircleDashed },
  partially_paid: { tone: 'warning', icon: Clock },
  paid: { tone: 'success', icon: CircleCheck },
  overdue: { tone: 'danger', icon: CircleAlert },
  cancelled: { tone: 'neutral', icon: Ban },
};
const paymentLook: Record<PaymentStatus, Look> = {
  initiated: { tone: 'neutral', icon: CircleDashed },
  pending: { tone: 'warning', icon: Clock },
  confirmed: { tone: 'success', icon: CircleCheck },
  failed: { tone: 'danger', icon: CircleAlert },
  refunded: { tone: 'neutral', icon: RotateCcw },
};
const requestLook: Record<ConcessionStatus | RefundStatus, Look> = {
  requested: { tone: 'warning', icon: Clock },
  approved: { tone: 'success', icon: CircleCheck },
  rejected: { tone: 'neutral', icon: Ban },
  reversed: { tone: 'neutral', icon: RotateCcw },
  paid: { tone: 'success', icon: CircleCheck },
};

export function InvoiceBadge({ status }: { status: InvoiceStatus }) {
  const t = useTranslations('Finance.invoiceStatus');
  return <Badge {...invoiceLook[status]}>{t(status)}</Badge>;
}
export function PaymentBadge({ status, className }: { status: PaymentStatus; className?: string }) {
  const t = useTranslations('Finance.paymentStatus');
  return (
    <Badge {...paymentLook[status]} className={className}>
      {t(status)}
    </Badge>
  );
}
export function RequestBadge({ status }: { status: ConcessionStatus | RefundStatus }) {
  const t = useTranslations('Finance.requestStatus');
  return <Badge {...requestLook[status]}>{t(status)}</Badge>;
}
