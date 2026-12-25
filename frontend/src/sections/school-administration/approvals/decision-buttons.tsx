'use client';

import { Check, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import type { Approval } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Field } from '@/design-system/components/field';
import { Textarea } from '@/design-system/components/input';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useDecide } from './queries';

/**
 * The parent owns the declined request, because the row that opened the dialog
 * disappears as soon as the decision is made.
 */
export function useDecisions() {
  const t = useTranslations('Approvals');
  const problems = useTranslations('Problems');
  const localized = useLocalized();
  const decide = useDecide();
  const [declining, setDeclining] = useState<Approval | null>(null);

  const send = (approval: Approval, decision: 'approved' | 'declined', reason?: string) => {
    setDeclining(null);
    decide.mutate(
      { approval, decision, ...(reason ? { reason } : {}) },
      {
        onSuccess: () => toast.success(t(`${decision}Toast`, { title: localized(approval.title) })),
        onError: (error) => toast.error(problems(toProblem(error).code)),
      },
    );
  };

  return {
    approve: (approval: Approval) => send(approval, 'approved'),
    decline: setDeclining,
    dialog: declining ? (
      <DeclineDialog
        key={declining.id}
        approval={declining}
        onCancel={() => setDeclining(null)}
        onConfirm={(reason) => send(declining, 'declined', reason)}
      />
    ) : null,
  };
}

interface DecisionButtonsProps {
  approval: Approval;
  onApprove: (approval: Approval) => void;
  onDecline: (approval: Approval) => void;
}

export function DecisionButtons({ approval, onApprove, onDecline }: DecisionButtonsProps) {
  const t = useTranslations('Approvals');
  const title = useLocalized()(approval.title);
  return (
    <div className="flex shrink-0 gap-2">
      <Button
        variant="secondary"
        size="sm"
        className="flex-1"
        aria-label={t('declineNamed', { title })}
        onClick={() => onDecline(approval)}
      >
        <X aria-hidden />
        {t('decline')}
      </Button>
      <Button
        size="sm"
        className="flex-1"
        aria-label={t('approveNamed', { title })}
        onClick={() => onApprove(approval)}
      >
        <Check aria-hidden />
        {t('approve')}
      </Button>
    </div>
  );
}

interface DeclineDialogProps {
  approval: Approval;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

function DeclineDialog({ approval, onCancel, onConfirm }: DeclineDialogProps) {
  const t = useTranslations('Approvals');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const name = localized(approval.requestedBy);
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => (open ? undefined : onCancel())}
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
