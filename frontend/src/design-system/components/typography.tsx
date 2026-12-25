import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps, ElementType } from 'react';
import { cn } from '../lib/cn';

const textStyles = cva('', {
  variants: {
    variant: {
      display: 'text-display font-semibold tracking-[-0.02em] text-balance',
      title: 'text-title font-semibold tracking-[-0.015em] text-balance',
      heading: 'text-heading font-semibold',
      lead: 'text-lead',
      body: 'text-body',
      label: 'text-label font-medium',
      caption: 'text-caption',
      figure: 'text-figure font-semibold tracking-[-0.015em]',
    },
    tone: {
      default: '',
      secondary: 'text-ink-secondary',
      muted: 'text-ink-muted',
    },
  },
  defaultVariants: { variant: 'body', tone: 'default' },
});

interface TextProps extends ComponentProps<'p'>, VariantProps<typeof textStyles> {
  as?: ElementType;
}

/** Bengali text must never be tracked tighter, so tracking resets for lang="bn". */
export function Text({ as: Tag = 'p', variant, tone, className, ...props }: TextProps) {
  return (
    <Tag
      className={cn(textStyles({ variant, tone }), 'bn:tracking-normal', className)}
      {...props}
    />
  );
}
