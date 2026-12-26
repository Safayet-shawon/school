'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import type { AcademicYear, YearStatus } from '@/api/types';
import { ReasonDialog } from '../kit/reason-dialog';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRecordStatus, useReferenceQuery } from '../kit/queries';
import { useErrorText } from '../kit/use-error-text';
import { stepName } from './year-actions';

interface YearStatusDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  year: AcademicYear;
  to: YearStatus;
}

export function YearStatusDialog({ open, onOpenChange, year, to }: YearStatusDialogProps) {
  const t = useTranslations('Admin.years');
  const problems = useTranslations('Problems');
  const words = useErrorText();
  const localized = useLocalized();
  const today = useReferenceQuery().data?.today ?? '';
  const status = useRecordStatus('years');
  const [problem, setProblem] = useState<string | null>(null);
  const step = stepName(year.status, to);
  const name = localized(year.name);
  // Ending a year early or opening a finished one is unusual, so the history needs a reason.
  const needsReason =
    step === 'reopen' || (to === 'completed' && step !== 'restore' && year.endsOn > today);

  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title={step === 'reopen' || step === 'restore' ? t(`to_${step}`) : t(`ask_${step}`, { name })}
      description={t(`body_${step}`)}
      confirmLabel={t(`to_${step}`)}
      reason={needsReason ? 'required' : 'none'}
      loading={status.isPending}
      problem={problem}
      onConfirm={(reason) => {
        setProblem(null);
        status.mutate(
          { id: year.id, status: to, version: year.version, ...(reason ? { reason } : {}) },
          {
            onSuccess: () => {
              toast.success(t('changed', { name }));
              onOpenChange(false);
            },
            onError: (error) => {
              const found = toProblem(error);
              setProblem(words(found.fields.status) ?? problems(found.code));
            },
          },
        );
      }}
    />
  );
}
