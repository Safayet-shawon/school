'use client';

import { CircleAlert } from 'lucide-react';
import { createContext, use, useId, type ReactNode } from 'react';
import { cn } from '../lib/cn';

interface FieldValue {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldValue | null>(null);

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  /** Shown beside the label of a field people may leave empty. */
  optionalText?: string;
  /** Stands opposite the hint, for example how many letters are used. */
  count?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Connects a label, a hint and an error to whichever control sits inside. */
export function Field({
  label,
  hint,
  error,
  required = false,
  optionalText,
  count,
  className,
  children,
}: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ');
  return (
    <FieldContext
      value={{ id, describedBy: describedBy || undefined, invalid: Boolean(error), required }}
    >
      <div className={cn('grid gap-1.5', className)}>
        <label htmlFor={id} className="text-label font-semibold">
          {label}
          {optionalText ? (
            <span className="ml-1.5 font-normal text-ink-muted">{optionalText}</span>
          ) : null}
        </label>
        {children}
        {hint || count ? (
          <div className="flex items-start justify-between gap-3">
            {hint ? (
              <p id={hintId} className="text-caption text-ink-muted">
                {hint}
              </p>
            ) : null}
            {count ? <p className="ml-auto shrink-0">{count}</p> : null}
          </div>
        ) : null}
        <FieldError id={errorId} message={error} />
      </div>
    </FieldContext>
  );
}

export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="flex animate-fade-in items-start gap-1.5 text-caption font-medium text-danger"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      {message}
    </p>
  );
}

/** Accessibility attributes for a control inside a Field. */
export function useFieldControl() {
  const field = use(FieldContext);
  if (!field) return {};
  return {
    id: field.id,
    'aria-describedby': field.describedBy,
    'aria-invalid': field.invalid || undefined,
    'aria-required': field.required || undefined,
  };
}

/** On a phone the text is 16px: iOS enlarges the whole page for a field with smaller text. */
export const controlStyles =
  'w-full rounded-control border border-line-strong bg-surface px-3.5 text-[1rem] md:text-body text-ink transition-[border-color,box-shadow] duration-(--dur-fast) placeholder:text-ink-muted hover:border-ink-muted focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/20 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-sunken disabled:text-ink-muted aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/20';
