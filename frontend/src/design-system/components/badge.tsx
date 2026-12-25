import { cva, type VariantProps } from 'class-variance-authority';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

const badgeStyles = cva(
  'inline-flex items-center gap-1 rounded-xs px-2 py-0.5 text-caption font-semibold whitespace-nowrap [&_svg]:size-3.5',
  {
    variants: {
      tone: {
        neutral: 'bg-sunken text-ink-secondary',
        info: 'bg-primary-soft text-primary',
        success: 'bg-success-soft text-success',
        warning: 'bg-warning-soft text-warning',
        danger: 'bg-danger-soft text-danger',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

interface BadgeProps extends VariantProps<typeof badgeStyles> {
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}

/** A status always has words. Colour and icon only reinforce them. */
export function Badge({ tone, icon: Icon, children, className }: BadgeProps) {
  return (
    <span className={cn(badgeStyles({ tone }), className)}>
      {Icon ? <Icon aria-hidden /> : null}
      {children}
    </span>
  );
}
