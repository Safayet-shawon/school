'use client';

import { Tabs as Primitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useScrollRow } from '../lib/use-scroll-row';

export const Tabs = Primitive.Root;
export const TabsContent = Primitive.Content;

export function TabsList({ className, ...props }: ComponentProps<typeof Primitive.List>) {
  const row = useScrollRow<HTMLDivElement>();
  return (
    <Primitive.List
      ref={row}
      className={cn(
        'scroll-row relative flex gap-1 overflow-x-auto border-b border-line',
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger
      // A tab at the edge of a phone is often pressed while only half of it can be seen.
      onClick={({ currentTarget }) =>
        currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
      className={cn(
        'relative h-11 shrink-0 scroll-mx-10 px-3 text-label font-semibold text-ink-secondary transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-(--dur-base) hover:text-ink focus-visible:-outline-offset-2 data-[state=active]:text-primary data-[state=active]:after:scale-x-100',
        className,
      )}
      {...props}
    />
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  onValueChange: (value: T) => void;
  options: readonly { value: T; label: ReactNode }[];
  className?: string;
}

/** One choice that filters what is already on screen. */
export function Segmented<T extends string>({
  label,
  value,
  onValueChange,
  options,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex max-w-full flex-wrap rounded-control bg-sunken p-1', className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onValueChange(option.value)}
          className="h-11 rounded-xs px-3 text-label font-semibold text-ink-secondary transition-colors duration-(--dur-fast) hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-card md:h-8"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
