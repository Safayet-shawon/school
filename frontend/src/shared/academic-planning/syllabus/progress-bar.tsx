import { cn } from '@/design-system/lib/cn';

/** How far a section is, with a mark where the target dates say it should be. The words stand beside it. */
export function ProgressBar({ percent, expected }: { percent: number; expected: number }) {
  return (
    <span aria-hidden className="relative block h-2 rounded-full bg-sunken">
      <span
        style={{ width: `${percent}%` }}
        className={cn(
          'absolute inset-y-0 left-0 rounded-full',
          percent < expected ? 'bg-warning' : 'bg-success',
        )}
      />
      {expected > 0 ? (
        <span
          style={{ left: `calc(${expected}% - 1px)` }}
          className="absolute -inset-y-1 w-0.5 rounded-full bg-ink"
        />
      ) : null}
    </span>
  );
}
