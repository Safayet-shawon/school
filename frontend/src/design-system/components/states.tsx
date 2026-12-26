import type { LucideIcon } from 'lucide-react';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn';

export function Skeleton({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden
      className={cn('block animate-loading rounded-xs bg-sunken', className)}
      {...props}
    />
  );
}

/** Placeholder rows shaped like the list that will replace them. */
export function SkeletonRows({ rows = 3, label }: { rows?: number; label: string }) {
  return (
    <div role="status" aria-label={label} className="divide-y divide-line">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-4 md:px-6">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3.5 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface StateProps {
  icon: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  tone?: 'neutral' | 'danger';
  /** True where this is all a page shows, so that the page still has a heading. */
  heading?: boolean;
  className?: string;
  role?: 'alert' | 'status';
}

/** Used for both "nothing here" and "something went wrong", always with a way forward. */
export function StateMessage({
  icon: Icon,
  title,
  description,
  action,
  tone = 'neutral',
  heading = false,
  className,
  role,
}: StateProps) {
  const Title = heading ? 'h1' : 'p';
  return (
    <div role={role} className={cn('flex flex-col items-center px-6 py-10 text-center', className)}>
      <span
        className={cn(
          'mb-3 grid size-12 place-items-center rounded-full',
          tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-sunken text-ink-secondary',
        )}
      >
        <Icon className="size-6" aria-hidden />
      </span>
      <Title className="font-semibold">{title}</Title>
      {description ? (
        <p className="mt-1 max-w-sm text-label text-ink-secondary">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

const alertTones = {
  info: { icon: Info, box: 'bg-primary-soft', mark: 'text-primary' },
  success: { icon: CircleCheck, box: 'bg-success-soft', mark: 'text-success' },
  warning: { icon: TriangleAlert, box: 'bg-warning-soft', mark: 'text-warning' },
  danger: { icon: CircleAlert, box: 'bg-danger-soft', mark: 'text-danger' },
} as const;

interface AlertProps {
  tone: keyof typeof alertTones;
  title: ReactNode;
  children?: ReactNode;
  className?: string;
  live?: boolean;
}

export function Alert({ tone, title, children, className, live = false }: AlertProps) {
  const { icon: Icon, box, mark } = alertTones[tone];
  return (
    <div
      role={live ? 'alert' : undefined}
      className={cn('flex gap-3 rounded-control p-3.5', box, className)}
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', mark)} aria-hidden />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {children ? <div className="text-label text-ink-secondary">{children}</div> : null}
      </div>
    </div>
  );
}
