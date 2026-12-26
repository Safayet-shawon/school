'use client';

import { Check, Minus } from 'lucide-react';
import {
  Checkbox as CheckboxPrimitive,
  RadioGroup as RadioPrimitive,
  Switch as SwitchPrimitive,
} from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '../lib/cn';

interface CheckboxProps extends Omit<ComponentProps<typeof CheckboxPrimitive.Root>, 'children'> {
  label: ReactNode;
  hint?: ReactNode;
  invalid?: boolean;
  /** The message that explains why the box is refused. */
  errorId?: string;
}

const boxStyles =
  'grid size-5.5 shrink-0 place-items-center border border-line-strong bg-surface transition-colors duration-(--dur-fast) disabled:opacity-55';

export function Checkbox({
  label,
  hint,
  invalid = false,
  errorId,
  className,
  ...props
}: CheckboxProps) {
  const id = useId();
  const describedBy = [invalid && errorId, hint && `${id}-hint`].filter(Boolean).join(' ');
  return (
    <div className={cn('flex min-h-11 items-start gap-3 py-2.5', className)}>
      <CheckboxPrimitive.Root
        id={id}
        aria-describedby={describedBy || undefined}
        aria-invalid={invalid || undefined}
        className={cn(
          boxStyles,
          'group rounded-xs text-white aria-invalid:border-danger data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=indeterminate]:border-primary data-[state=indeterminate]:bg-primary',
        )}
        {...props}
      >
        <CheckboxPrimitive.Indicator className="animate-pop-in">
          <Check
            className="size-4 group-data-[state=indeterminate]:hidden"
            strokeWidth={3}
            aria-hidden
          />
          <Minus
            className="hidden size-4 group-data-[state=indeterminate]:block"
            strokeWidth={3}
            aria-hidden
          />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <div>
        <label htmlFor={id} className="block text-body">
          {label}
        </label>
        {hint ? (
          <p id={`${id}-hint`} className="text-caption text-ink-muted">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export interface RadioOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

interface RadioCardsProps extends Omit<ComponentProps<typeof RadioPrimitive.Root>, 'children'> {
  options: readonly RadioOption[];
}

/** Whole-row targets: easier to hit than a bare radio, with the same keyboard behaviour. */
export function RadioCards({ options, className, ...props }: RadioCardsProps) {
  return (
    <RadioPrimitive.Root className={cn('grid gap-2', className)} {...props}>
      {options.map((option) => (
        <RadioPrimitive.Item
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className="group flex min-h-12 items-center gap-3 rounded-control border border-line bg-surface px-3.5 py-2.5 text-left transition-colors duration-(--dur-fast) hover:border-primary-line disabled:cursor-not-allowed disabled:bg-sunken disabled:hover:border-line data-[state=checked]:border-primary data-[state=checked]:bg-primary-soft"
        >
          <span className={cn(boxStyles, 'rounded-full group-data-[state=checked]:border-primary')}>
            <RadioPrimitive.Indicator className="size-2.5 animate-pop-in rounded-full bg-primary" />
          </span>
          <span>
            <span className="block font-medium">{option.label}</span>
            {option.hint ? (
              <span className="block text-caption text-ink-secondary">{option.hint}</span>
            ) : null}
          </span>
        </RadioPrimitive.Item>
      ))}
    </RadioPrimitive.Root>
  );
}

interface SwitchProps extends Omit<ComponentProps<typeof SwitchPrimitive.Root>, 'children'> {
  label: ReactNode;
}

export function Switch({ label, className, ...props }: SwitchProps) {
  const id = useId();
  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-4', className)}>
      <label htmlFor={id} className="text-body">
        {label}
      </label>
      <SwitchPrimitive.Root
        id={id}
        className="h-7 w-12 shrink-0 rounded-full bg-line-strong p-0.5 transition-colors duration-(--dur-base) data-[state=checked]:bg-primary"
        {...props}
      >
        <SwitchPrimitive.Thumb className="block size-6 rounded-full bg-white transition-transform duration-(--dur-base) ease-out data-[state=checked]:translate-x-5" />
      </SwitchPrimitive.Root>
    </div>
  );
}
