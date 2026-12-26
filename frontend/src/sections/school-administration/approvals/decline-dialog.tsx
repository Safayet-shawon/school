'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Approval } from '@/api/types';
import { Field } from '@/design-system/components/field';
import { Textarea } from '@/design-system/components/input';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { useLocalized } from '@/i18n/localized';

interface DeclineDialogProps {
  approval: Approval;
  open: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

export function DeclineDialog({ approval, open, onCancel, onConfirm }: DeclineDialogProps) {
  const t = useTranslations('Approvals');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const name = localized(approval.requestedBy);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => (next ? undefined : onCancel())}
      title={t('declineTitle')}
      description={t('declineBody', { title: localized(approval.title), name })}
      cancelLabel={common('cancel')}
      confirmLabel={t('decline')}
      tone="danger"
      onConfirm={() => (reason.trim() ? onConfirm(reason.trim()) : setMissing(true))}
    >
      <Field
        label={t('reason')}
        hint={t('reasonHint')}
        error={missing ? t('reasonRequired', { name }) : undefined}
        required
      >
        <Textarea
          rows={3}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setMissing(false);
          }}
        />
      </Field>
    </ConfirmDialog>
  );
}
