'use client';

import { CalendarDays, Eye, EyeOff, Search, X } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { controlStyles, useFieldControl } from './field';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      {...useFieldControl()}
      className={cn(controlStyles, 'h-12 md:h-11', className)}
      {...props}
    />
  );
}

export function Textarea({ className, rows = 4, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      {...useFieldControl()}
      rows={rows}
      className={cn(controlStyles, 'resize-y py-2.5', className)}
      {...props}
    />
  );
}

/** The device's own date picker: familiar, accessible and free on low-end phones. */
export function DateInput({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <span className="relative block">
      <Input
        type="date"
        className={cn(
          'pr-11 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:size-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0 [@supports(-moz-appearance:none)]:pr-3.5',
          className,
        )}
        {...props}
      />
      <CalendarDays
        // Firefox draws a calendar of its own, which a page cannot replace.
        className="pointer-events-none absolute top-1/2 right-3.5 size-4.5 -translate-y-1/2 text-ink-muted [@supports(-moz-appearance:none)]:hidden"
        aria-hidden
      />
    </span>
  );
}

interface PasswordInputProps extends Omit<ComponentProps<'input'>, 'type'> {
  showLabel: string;
  hideLabel: string;
}

export function PasswordInput({ showLabel, hideLabel, className, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <span className="relative block">
      <Input type={visible ? 'text' : 'password'} className={cn('pr-12', className)} {...props} />
      <button
        type="button"
        onClick={() => setVisible((value) => !value)}
        aria-label={visible ? hideLabel : showLabel}
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-control text-ink-muted transition-colors hover:text-ink"
      >
        <Icon className="size-5" aria-hidden />
      </button>
    </span>
  );
}

interface SearchInputProps extends Omit<ComponentProps<'input'>, 'type' | 'onChange' | 'value'> {
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  clearLabel: string;
}

export function SearchInput({
  value,
  onValueChange,
  label,
  clearLabel,
  className,
  ...props
}: SearchInputProps) {
  return (
    <span className={cn('relative block h-fit', className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-ink-muted"
        aria-hidden
      />
      <Input
        type="search"
        aria-label={label}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        className={cn(
          'pl-11 text-ellipsis placeholder:text-ellipsis [&::-webkit-search-cancel-button]:hidden',
          value && 'pr-11',
        )}
        {...props}
      />
      {value ? (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={() => onValueChange('')}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-control text-ink-muted hover:text-ink"
        >
          <X className="size-4.5" aria-hidden />
        </button>
      ) : null}
    </span>
  );
}
