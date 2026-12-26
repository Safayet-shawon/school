'use client';

import { X } from 'lucide-react';
import { AlertDialog as AlertPrimitive, Dialog as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Button, IconButton, type ButtonProps } from './button';

const scrim =
  'fixed inset-0 z-50 bg-ink/45 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in';

/** Centred on wide screens, rising from the bottom edge within thumb reach on phones. */
const dialogPanel =
  'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-panel bg-surface shadow-float outline-none data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[88dvh] sm:w-[calc(100%-3rem)] sm:max-w-lg sm:rounded-panel sm:data-[state=closed]:animate-pop-out sm:data-[state=open]:animate-pop-in';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  closeLabel: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  children,
  footer,
  className,
}: DialogProps) {
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className={scrim} />
        <Primitive.Content
          className={cn(dialogPanel, className)}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <OverlayHeader title={title} description={description} closeLabel={closeLabel} />
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5 sm:px-6">{children}</div>
          {footer ? <OverlayFooter>{footer}</OverlayFooter> : null}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

function OverlayHeader({
  title,
  description,
  closeLabel,
}: Pick<DialogProps, 'title' | 'description' | 'closeLabel'>) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 sm:px-6">
      <div className="min-w-0 pt-1">
        <Primitive.Title className="text-heading font-semibold">{title}</Primitive.Title>
        {description ? (
          <Primitive.Description className="mt-0.5 text-label text-ink-secondary">
            {description}
          </Primitive.Description>
        ) : null}
      </div>
      <Primitive.Close asChild>
        <IconButton label={closeLabel} className="-mr-2">
          <X aria-hidden />
        </IconButton>
      </Primitive.Close>
    </div>
  );
}

function OverlayFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-line px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
      {children}
    </div>
  );
}

interface DrawerProps extends DialogProps {
  /** "wide" is for forms. On phones a wide drawer fills the screen. */
  size?: 'narrow' | 'wide';
  side?: 'left' | 'right';
  /** Keeps the title for screen readers when the content already shows one. */
  hideHeader?: boolean;
}

export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  side = 'right',
  size = 'narrow',
  hideHeader,
  footer,
  children,
  className,
}: DrawerProps) {
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className={scrim} />
        <Primitive.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed inset-y-0 z-50 flex flex-col bg-surface shadow-float outline-none',
            size === 'wide' ? 'w-[min(36rem,100vw)]' : 'w-[min(23rem,calc(100vw-3rem))]',
            side === 'left'
              ? 'left-0 data-[state=closed]:animate-left-out data-[state=open]:animate-left-in'
              : 'right-0 data-[state=closed]:animate-right-out data-[state=open]:animate-right-in',
            className,
          )}
        >
          {hideHeader ? (
            <Primitive.Title className="sr-only">{title}</Primitive.Title>
          ) : (
            <OverlayHeader title={title} description={description} closeLabel={closeLabel} />
          )}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
          {footer ? <OverlayFooter>{footer}</OverlayFooter> : null}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  tone?: ButtonProps['variant'];
  loading?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}

/** Stays open while the action runs, so a failure can be shown where it was started. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
  loading,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  return (
    <AlertPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AlertPrimitive.Portal>
        <AlertPrimitive.Overlay className={scrim} />
        <AlertPrimitive.Content className={cn(dialogPanel, 'sm:max-w-md')}>
          <div className="grid gap-4 overflow-y-auto px-5 py-6 sm:px-6">
            <div>
              <AlertPrimitive.Title className="text-heading font-semibold">
                {title}
              </AlertPrimitive.Title>
              <AlertPrimitive.Description className="mt-1 text-ink-secondary">
                {description}
              </AlertPrimitive.Description>
            </div>
            {children}
          </div>
          <OverlayFooter>
            <AlertPrimitive.Cancel asChild>
              <Button variant="secondary" disabled={loading}>
                {cancelLabel}
              </Button>
            </AlertPrimitive.Cancel>
            <Button variant={tone} loading={loading} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </OverlayFooter>
        </AlertPrimitive.Content>
      </AlertPrimitive.Portal>
    </AlertPrimitive.Root>
  );
}
