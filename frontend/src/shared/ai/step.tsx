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

interface AiStepProps<T> {
  label: string;
  /** Read out after the label when several of these buttons stand in one list. */
  about?: string;
  icon?: LucideIcon;
  title: string;
  description: string;
  reason?: 'required' | 'none';
  tone?: 'primary' | 'danger';
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  className?: string;
  disabled?: boolean;
  /** What the request depends on. The same step with the same facts is only counted once. */
  facts: unknown;
  send: (reason: string, submissionKey: string) => Promise<T>;
  /** Where the page keeps the draft, when the answer is the changed draft itself. */
  record?: QueryKey;
  done?: string;
  onDone?: (result: T) => void;
}

/** A step a person has to confirm: it says what will happen and what will not. */
export function AiStep<T>({
  label,
  about,
  icon: Icon,
  title,
  description,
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
}: AiStepProps<T>) {
  const t = useTranslations('Ai');
  const refusal = useRefusal('Ai.errors');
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
        confirmLabel={label}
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
