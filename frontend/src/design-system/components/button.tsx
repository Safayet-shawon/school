import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

export const buttonStyles = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-[background-color,border-color,color,transform] duration-(--dur-fast) active:scale-[0.98] disabled:pointer-events-none disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55 [&_svg]:size-4.5 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-white hover:bg-primary-hover',
        secondary:
          'border border-line bg-surface text-ink hover:border-primary-line hover:bg-primary-soft',
        ghost: 'text-ink-secondary hover:bg-sunken hover:text-ink',
        danger: 'bg-danger text-white hover:bg-danger-hover',
        inverse: 'bg-white text-signature hover:bg-signature-ink',
      },
      size: {
        sm: 'h-11 px-3 text-label md:h-9',
        md: 'h-11 px-4 text-body md:h-10',
        lg: 'h-12 px-5 text-body',
        icon: 'size-11 md:size-10',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonStyles> {
  asChild?: boolean;
  /** Keeps the label and width, adds a spinner and blocks a second press. */
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild,
  loading,
  disabled,
  children,
  type,
  ...props
}: ButtonProps) {
  const styles = cn(buttonStyles({ variant, size }), className);
  if (asChild) {
    return (
      <Slot.Root className={styles} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type={type ?? 'button'}
      className={styles}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

interface IconButtonProps extends Omit<ButtonProps, 'size' | 'children' | 'aria-label'> {
  label: string;
  children: React.ReactNode;
}

export function IconButton({ label, variant = 'ghost', children, ...props }: IconButtonProps) {
  return (
    <Button size="icon" variant={variant} aria-label={label} {...props}>
      {children}
    </Button>
  );
}
