'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toProblem } from '@/api/problem';
import { membersService } from '@/api/services/administration';
import type { MemberDetail } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRefreshAdmin } from '../kit/queries';
import { ReasonDialog } from '../kit/reason-dialog';
import { useErrorText } from '../kit/use-error-text';

export type AccountStep = 'suspend' | 'reactivate' | 'accept' | 'reset';

/** Suspending, letting back in, and resetting the sign-in of one account. */
export function AccountDialog({
  member,
  step,
  ...dialog
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MemberDetail;
  step: AccountStep;
}) {
  const t = useTranslations('Admin.people');
  const problems = useTranslations('Problems');
  const words = useErrorText();
  const name = useLocalized()(member.name);
  const refresh = useRefreshAdmin();
  const act = useMutation({
    mutationFn: async (reason: string) => {
      if (step === 'reset') {
        const { reference } = await membersService.resetCredentials(member.id, reason);
        return t('resetDone', { reference });
      }
      await membersService.setStatus(member.id, {
        status: step === 'suspend' ? 'suspended' : 'active',
        version: member.version,
        ...(reason ? { reason } : {}),
      });
      return t(step === 'suspend' ? 'suspended' : 'reactivated', { name });
    },
    onSuccess: refresh,
  });
  const problem = act.error ? toProblem(act.error) : null;
  return (
    <ReasonDialog
      {...dialog}
      title={t(`${step}Title`, { name })}
      description={t(`${step}Body`)}
      confirmLabel={t(step)}
      tone={step === 'suspend' ? 'danger' : 'primary'}
      reason={step === 'suspend' || step === 'reset' ? 'required' : 'none'}
      loading={act.isPending}
      problem={problem ? (words(problem.fields.status) ?? problems(problem.code)) : null}
      onConfirm={(reason) =>
        act.mutate(reason, {
          onSuccess: (message) => {
            toast.success(message);
            dialog.onOpenChange(false);
          },
        })
      }
    />
  );
}
