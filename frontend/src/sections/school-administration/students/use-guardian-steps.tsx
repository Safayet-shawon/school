'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { toProblem } from '@/api/problem';
import { guardiansService } from '@/api/services/students';
import type { GuardianLink } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useRefreshAdmin } from '../kit/queries';

const VerifyGuardian = whenOpened(() =>
  import('./guardian-forms').then((module) => module.VerifyGuardian),
);
const RevokeGuardian = whenOpened(() =>
  import('./guardian-forms').then((module) => module.RevokeGuardian),
);

/** Verifying, ending and choosing the first contact, on the profile and in the list alike. */
export function useGuardianSteps(): {
  buttons: (link: GuardianLink) => ReactNode;
  element: ReactNode;
} {
  const t = useTranslations('Students.guardians');
  const problems = useTranslations('Problems');
  const localized = useLocalized();
  const refresh = useRefreshAdmin();
  const [step, setStep] = useState<{
    open: boolean;
    key: number;
    kind: 'verify' | 'revoke';
    link: GuardianLink | null;
  }>({ open: false, key: 0, kind: 'verify', link: null });
  const primary = useMutation({
    mutationFn: (link: GuardianLink) =>
      guardiansService.makePrimary(link.id, { version: link.version }),
    onSuccess: (link) => toast.success(t('done_primary', { name: localized(link.name) })),
    onError: (error) => toast.error(problems(toProblem(error).code)),
    onSettled: refresh,
  });
  const show = (kind: 'verify' | 'revoke', link: GuardianLink) =>
    setStep(({ key }) => ({ open: true, key: key + 1, kind, link }));
  const { key, kind, link } = step;
  const props = {
    open: step.open,
    onOpenChange: (open: boolean) => setStep((current) => ({ ...current, open })),
    link,
  };
  return {
    buttons: (item) => (
      <>
        {item.status === 'pending' ? (
          <Button size="sm" variant="secondary" onClick={() => show('verify', item)}>
            {t('check')}
          </Button>
        ) : null}
        {!item.primary && (item.status === 'pending' || item.status === 'verified') ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={primary.isPending}
            onClick={() => primary.mutate(item)}
          >
            {t('makePrimary')}
          </Button>
        ) : null}
        {item.status === 'verified' ? (
          <Button
            size="sm"
            variant="ghost"
            className="text-danger"
            onClick={() => show('revoke', item)}
          >
            {t('revoke')}
          </Button>
        ) : null}
      </>
    ),
    element:
      kind === 'verify' ? (
        <VerifyGuardian key={key} {...props} />
      ) : (
        <RevokeGuardian key={key} {...props} />
      ),
  };
}
