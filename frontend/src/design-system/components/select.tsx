'use client';

import { Check, ChevronDown } from 'lucide-react';
import { Select as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { pageNonce } from '../lib/page-nonce';
import { controlStyles, useFieldControl } from './field';

export interface SelectOption {
  value: string;
  label: string;
  detail?: string;
  disabled?: boolean;
}

interface SelectProps {
  options: readonly SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: ReactNode;
  disabled?: boolean;
  name?: string;
  'aria-label'?: string;
  className?: string;
}

export function Select({
  options,
  placeholder,
  className,
  'aria-label': ariaLabel,
  ...props
}: SelectProps) {
  return (
    <Primitive.Root {...props}>
      <Primitive.Trigger
        {...useFieldControl()}
        aria-label={ariaLabel}
        className={cn(
          controlStyles,
          'flex h-12 items-center justify-between gap-2 text-left data-placeholder:text-ink-muted md:h-11',
          className,
        )}
      >
        <span className="truncate">
          <Primitive.Value placeholder={placeholder} />
        </span>
        <Primitive.Icon>
          <ChevronDown className="size-4.5 text-ink-muted" aria-hidden />
        </Primitive.Icon>
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          className="z-60 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) origin-(--radix-select-content-transform-origin) animate-pop-in overflow-hidden rounded-control border border-line bg-surface shadow-float"
        >
          <Primitive.Viewport nonce={pageNonce()} className="p-1">
            {options.map((option) => (
              <Primitive.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="relative flex min-h-11 cursor-pointer flex-col justify-center rounded-xs py-2 pr-10 pl-3 outline-none select-none data-disabled:pointer-events-none data-disabled:text-ink-muted data-highlighted:bg-primary-soft md:min-h-10"
              >
                <Primitive.ItemText>{option.label}</Primitive.ItemText>
                {option.detail ? (
                  <span className="text-caption text-ink-muted">{option.detail}</span>
                ) : null}
                <Primitive.ItemIndicator className="absolute top-1/2 right-3 -translate-y-1/2">
                  <Check className="size-4.5 text-primary" aria-hidden />
                </Primitive.ItemIndicator>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
