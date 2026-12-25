'use client';

import { Check, type LucideIcon } from 'lucide-react';
import {
  DropdownMenu as Primitive,
  Popover as PopoverPrimitive,
  Tooltip as TooltipPrimitive,
} from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn';

export const Menu = Primitive.Root;
export const MenuTrigger = Primitive.Trigger;
export const MenuRadioGroup = Primitive.RadioGroup;

const surface =
  'z-60 animate-pop-in rounded-card border border-line bg-surface shadow-float outline-none data-[state=closed]:animate-pop-out';
const itemStyles =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 py-2 text-label font-medium outline-none select-none data-disabled:pointer-events-none data-disabled:text-ink-muted data-highlighted:bg-primary-soft md:min-h-10';

export function MenuContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        sideOffset={8}
        collisionPadding={12}
        className={cn(
          surface,
          'max-h-(--radix-dropdown-menu-content-available-height) min-w-56 origin-(--radix-dropdown-menu-content-transform-origin) overflow-y-auto p-1.5',
          className,
        )}
        {...props}
      />
    </Primitive.Portal>
  );
}

interface MenuItemProps extends ComponentProps<typeof Primitive.Item> {
  icon?: LucideIcon;
  tone?: 'default' | 'danger';
}

export function MenuItem({
  icon: Icon,
  tone = 'default',
  className,
  children,
  asChild,
  ...props
}: MenuItemProps) {
  const styles = cn(
    itemStyles,
    tone === 'danger' && 'text-danger data-highlighted:bg-danger-soft',
    className,
  );
  if (asChild) {
    return (
      <Primitive.Item asChild className={styles} {...props}>
        {children}
      </Primitive.Item>
    );
  }
  return (
    <Primitive.Item className={styles} {...props}>
      {Icon ? <Icon className="size-4.5 shrink-0 text-ink-muted" aria-hidden /> : null}
      {children}
    </Primitive.Item>
  );
}

export function MenuRadioItem({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.RadioItem>) {
  return (
    <Primitive.RadioItem className={cn(itemStyles, 'justify-between', className)} {...props}>
      <span className="min-w-0">{children}</span>
      <Primitive.ItemIndicator>
        <Check className="size-4.5 text-primary" aria-hidden />
      </Primitive.ItemIndicator>
    </Primitive.RadioItem>
  );
}

export function MenuLabel({ className, ...props }: ComponentProps<typeof Primitive.Label>) {
  return (
    <Primitive.Label
      className={cn('px-3 pt-2 pb-1 text-caption font-medium text-ink-muted', className)}
      {...props}
    />
  );
}

export function MenuSeparator() {
  return <Primitive.Separator className="mx-1.5 my-1.5 h-px bg-line" />;
}

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

export function PopoverContent({
  className,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        sideOffset={8}
        collisionPadding={12}
        className={cn(
          surface,
          'flex max-h-(--radix-popover-content-available-height) w-[min(24rem,calc(100vw-1.5rem))] origin-(--radix-popover-content-transform-origin) flex-col',
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

export const TooltipProvider = TooltipPrimitive.Provider;

interface TooltipProps {
  content: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  disabled?: boolean;
  children: ReactNode;
}

/** A tooltip repeats a visible or accessible name. It never holds the only copy. */
export function Tooltip({ content, side = 'top', disabled, children }: TooltipProps) {
  if (disabled) return children;
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={8}
          className="z-70 animate-fade-in rounded-xs bg-ink px-2.5 py-1.5 text-caption font-medium text-white"
        >
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
