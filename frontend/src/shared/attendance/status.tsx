import { Check, CircleDashed, Clock, MessageSquareText, X, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AttendanceStatus, RegisterSummary } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { cn } from '@/design-system/lib/cn';

export type MarkedStatus = Exclude<AttendanceStatus, 'unmarked'>;

export const markable = ['present', 'absent', 'late', 'excused'] as const satisfies MarkedStatus[];
export const allStatuses = ['unmarked', ...markable] as const;

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

/** Each status has its own sign, so that it can be told without its colour. */
export const statusLooks: Record<
  AttendanceStatus,
  { icon: LucideIcon; tone: Tone; pressed: string }
> = {
  unmarked: { icon: CircleDashed, tone: 'neutral', pressed: '' },
  present: {
    icon: Check,
    tone: 'success',
    pressed: 'aria-pressed:border-success aria-pressed:bg-success aria-pressed:text-white',
  },
  absent: {
    icon: X,
    tone: 'danger',
    pressed: 'aria-pressed:border-danger aria-pressed:bg-danger aria-pressed:text-white',
  },
  late: {
    icon: Clock,
    tone: 'warning',
    pressed: 'aria-pressed:border-warning aria-pressed:bg-warning aria-pressed:text-white',
  },
  excused: {
    icon: MessageSquareText,
    tone: 'info',
    pressed: 'aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white',
  },
};

export function StatusMark({ status }: { status: AttendanceStatus }) {
  const t = useTranslations('Teaching.status');
  const { icon, tone } = statusLooks[status];
  return (
    <Badge tone={tone} icon={icon}>
      {t(status)}
    </Badge>
  );
}

interface StatusButtonsProps {
  value: AttendanceStatus;
  onChange: (status: AttendanceStatus) => void;
  /** Whose status it is. Read out with every button. */
  label: string;
  className?: string;
}

/** One press for a status. A second press on the same one takes the mark away again. */
export function StatusButtons({ value, onChange, label, className }: StatusButtonsProps) {
  const t = useTranslations('Teaching.status');
  return (
    <div role="group" aria-label={label} className={cn('grid grid-cols-4 gap-1.5', className)}>
      {markable.map((status) => {
        const { icon: Icon, pressed } = statusLooks[status];
        return (
          <button
            key={status}
            type="button"
            data-status={status}
            aria-pressed={value === status}
            onClick={() => onChange(value === status ? 'unmarked' : status)}
            className={cn(
              'flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-control border border-line-strong bg-surface px-1 text-caption font-semibold text-ink-secondary transition-colors duration-(--dur-fast) hover:border-ink-muted hover:text-ink lg:min-h-11 lg:flex-row lg:gap-1.5 lg:px-2.5',
              pressed,
            )}
          >
            <Icon className="size-4.5 shrink-0" strokeWidth={2.25} aria-hidden />
            {t(status)}
          </button>
        );
      })}
    </div>
  );
}

/** Where a register stands, in the words of the person who has to act on it. */
export function RegisterBadge({
  register: { state, overdue, blocked },
}: {
  register: Pick<RegisterSummary, 'state' | 'overdue' | 'blocked'>;
}) {
  const t = useTranslations('Teaching.state');
  if (state === 'submitted') {
    return (
      <Badge tone="success" icon={Check}>
        {t('submitted')}
      </Badge>
    );
  }
  if (overdue) {
    return (
      <Badge tone="danger" icon={Clock}>
        {t('overdue')}
      </Badge>
    );
  }
  if (state === 'draft') {
    return (
      <Badge tone="warning" icon={CircleDashed}>
        {t('draft')}
      </Badge>
    );
  }
  return (
    <Badge tone={blocked ? 'neutral' : 'info'} icon={CircleDashed}>
      {t(blocked ? 'later' : 'open')}
    </Badge>
  );
}
