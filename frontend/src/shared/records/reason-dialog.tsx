'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Field } from '@/design-system/components/field';
import { Textarea } from '@/design-system/components/input';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { Alert } from '@/design-system/components/states';
import { limits } from '@/shared/academic-planning/limits';
import { Letters } from '@/shared/forms/letters';
import { useErrorText } from '@/shared/forms/use-error-text';

interface ReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  reason: 'required' | 'optional' | 'none';
  loading: boolean;
  /** Why the last attempt was refused, in words. */
  problem: string | null;
  onConfirm: (reason: string) => void;
}

/** A confirmation that asks for the reason when the history has to explain the change. */
export function ReasonDialog({ reason: rule, problem, onConfirm, ...dialog }: ReasonDialogProps) {
  const t = useTranslations('Admin');
  const common = useTranslations('Common');
  const words = useErrorText();
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  return (
    <ConfirmDialog
      {...dialog}
      cancelLabel={common('cancel')}
      onConfirm={() => {
        const text = reason.trim();
        setMissing(rule === 'required' && !text);
        if (text.length > limits.reason) return;
        if (rule !== 'required' || text) onConfirm(text);
      }}
    >
      {problem ? <Alert live tone="danger" title={problem} className="mb-4" /> : null}
      {rule !== 'none' ? (
        <Field
          label={t('common.reason')}
          hint={t('common.reasonHint')}
          error={
            missing && !reason.trim()
              ? t('errors.required')
              : reason.trim().length > limits.reason
                ? words('too_long', limits.reason)
                : undefined
          }
          count={<Letters text={reason} most={limits.reason} />}
          required={rule === 'required'}
          optionalText={rule === 'required' ? undefined : common('optional')}
        >
          <Textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
      ) : null}
    </ConfirmDialog>
  );
}
