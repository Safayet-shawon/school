'use client';

import type { QueryKey } from '@tanstack/react-query';
import type { LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, type ButtonProps } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { ReasonDialog } from '@/shared/records/reason-dialog';

interface StepButtonProps<T> {
  label: string;
  /** Read out after the label when several of these buttons stand in one list. */
  about?: string;
  icon?: LucideIcon;
  title: string;
  description: string;
  confirmLabel?: string;
  reason?: 'required' | 'optional' | 'none';
  tone?: 'primary' | 'danger';
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  className?: string;
  disabled?: boolean;
  /** What the request depends on. The same step with the same facts is only counted once. */
  facts: unknown;
  send: (reason: string, submissionKey: string) => Promise<T>;
  /** Where the page keeps the record, when the answer is the changed record itself. */
  record?: QueryKey;
  done?: string;
  onDone?: (result: T) => void;
}

/** One step that others rely on: it says what will happen, asks once more, and reports back. */
export function StepButton<T>({
  label,
  about,
  icon: Icon,
  title,
  description,
  confirmLabel,
  reason = 'none',
  tone = 'primary',
  variant = 'primary',
  size,
  className,
  disabled,
  facts,
  send,
  record,
  done,
  onDone,
}: StepButtonProps<T>) {
  const t = useTranslations('Examinations');
  const refusal = useRefusal('Examinations.errors');
  const keyFor = useSubmissionKey();
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const change = useChange((text: string) => send(text, keyFor([facts, text])), record);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        disabled={disabled}
        onClick={() => {
          change.reset();
          setRound((now) => now + 1);
          setOpen(true);
        }}
      >
        {Icon ? <Icon aria-hidden /> : null}
        {label}
        {about ? <span className="sr-only">: {about}</span> : null}
      </Button>
      <ReasonDialog
        key={round}
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel={confirmLabel ?? label}
        tone={tone}
        reason={reason}
        loading={change.isPending}
        problem={change.error ? refusal(change.error) : null}
        onConfirm={(text) =>
          change.mutate(text, {
            onSuccess: (result) => {
              setOpen(false);
              toast.success(done ?? t('saved'));
              onDone?.(result);
            },
          })
        }
      />
    </>
  );
}
