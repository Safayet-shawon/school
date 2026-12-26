'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { admissionsService } from '@/api/services/admissions';
import type { Application, DecisionKind } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRefreshAdmin } from '../kit/queries';
import { ReasonDialog } from '../kit/reason-dialog';
import { useErrorText } from '../kit/use-error-text';
import { useApplicationChange } from './queries';

export type DecisionStep = 'accept' | 'exception' | 'waitlist' | 'reject' | 'reopen' | 'resume';

const steps = {
  accept: { decision: 'accepted', button: 'accept', reason: 'optional' },
  exception: { decision: 'accepted', button: 'accept', reason: 'required' },
  waitlist: { decision: 'waitlisted', button: 'waitlist', reason: 'optional' },
  reject: { decision: 'rejected', button: 'reject', reason: 'required' },
  reopen: { decision: 'reopened', button: 'reopen', reason: 'required' },
  resume: { decision: null, button: 'resume', reason: 'required' },
} as const satisfies Record<
  DecisionStep,
  { decision: DecisionKind | null; [key: string]: unknown }
>;

export function DecisionDialog({
  open,
  onOpenChange,
  step,
  application,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  step: DecisionStep;
  application: Application;
}) {
  const t = useTranslations('Admission.application');
  const problems = useTranslations('Problems');
  const words = useErrorText();
  const name = useLocalized()(application.name);
  const change = useApplicationChange(application);
  const refresh = useRefreshAdmin();
  const [problem, setProblem] = useState<string | null>(null);
  const { decision, button, reason: rule } = steps[step];
  return (
    <ReasonDialog
      open={open}
      onOpenChange={(next) => {
        // The refusal was about something newer, so that is what the page shows next.
        if (!next && problem) void refresh();
        onOpenChange(next);
      }}
      title={t(`ask_${step}`, { name })}
      description={t(`askBody_${step}`, {
        blocks: application.blocks.map((block) => t(`block_${block}`)).join('; '),
      })}
      confirmLabel={t(button)}
      tone={step === 'reject' ? 'danger' : 'primary'}
      reason={rule}
      loading={change.isPending}
      problem={problem}
      onConfirm={(reason) => {
        setProblem(null);
        change.mutate(
          (id, version) =>
            decision
              ? admissionsService.decide(id, {
                  version,
                  decision,
                  reason,
                  exceptional: step === 'exception',
                })
              : admissionsService.review(id, {
                  version,
                  step: 'resume',
                  message: reason,
                  documents: [],
                }),
          {
            onSuccess: () => {
              toast.success(decision ? t(`done_${decision}`, { name }) : t('done_resume'));
              onOpenChange(false);
            },
            onError: (error) => {
              const found = toProblem(error);
              const block = application.blocks.length === 0 && Object.keys(found.fields)[0];
              setProblem(
                block && t.has(`block_${block as 'no_seats'}`)
                  ? t(`block_${block as 'no_seats'}`)
                  : ((found.code === 'validation_failed'
                      ? words(Object.values(found.fields)[0])
                      : undefined) ?? problems(found.code)),
              );
            },
          },
        );
      }}
    />
  );
}
