'use client';

import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { accessService } from '@/api/services/administration';
import type { AssignmentRecord } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Dialog } from '@/design-system/components/overlay';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere } from '@/platform/workspace-context';
import { Facts } from '../kit/facts';
import { useRefreshAdmin } from '../kit/queries';
import { ReasonDialog } from '../kit/reason-dialog';
import { StatusBadge } from '../kit/status-badge';
import { useDates } from '../kit/use-dates';
import { useErrorText } from '../kit/use-error-text';
import { usePermissionName, useScopeText } from './use-access-words';

interface AssignmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignment: AssignmentRecord;
  /** Nobody ends their own access. */
  own: boolean;
}

/** One grant from start to end: what, where, by whom, why, and the way to end it. */
export function AssignmentDialog({ open, onOpenChange, assignment, own }: AssignmentDialogProps) {
  const t = useTranslations('Admin.access');
  const roles = useTranslations('Admin.roles');
  const problems = useTranslations('Problems');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const words = useErrorText();
  const scopeText = useScopeText();
  const permissionName = usePermissionName();
  const mayEnd =
    useCanAnywhere()('access.delegate') &&
    !own &&
    (assignment.status === 'active' || assignment.status === 'paused') &&
    assignment.role !== 'student' &&
    assignment.role !== 'guardian';
  const [asking, setAsking] = useState(false);
  const refresh = useRefreshAdmin();
  const revoke = useMutation({
    mutationFn: (reason: string) => accessService.revoke(assignment.id, reason),
    onSuccess: refresh,
  });
  const name = localized(assignment.person);
  const day = (value: string) => format.dateTime(new Date(value), 'date');
  const problem = revoke.error ? toProblem(revoke.error) : null;

  return (
    <>
      <Dialog
        open={open && !asking}
        onOpenChange={onOpenChange}
        title={roles(`names.${assignment.role}`)}
        description={name}
        closeLabel={common('close')}
        footer={
          mayEnd ? (
            <Button variant="danger" onClick={() => setAsking(true)}>
              {t('end')}
            </Button>
          ) : null
        }
      >
        <StatusBadge status={assignment.status} />
        {assignment.status === 'paused' ? (
          <Alert tone="info" title={t('pausedHint')} className="mt-3" />
        ) : null}
        <Facts
          items={[
            [t('scope'), scopeText(assignment.scope)],
            [
              t('ends'),
              assignment.endsOn ? t('until', { date: dates.date(assignment.endsOn) }) : t('noEnd'),
            ],
            [t('grantedBy'), assignment.grantedBy ? localized(assignment.grantedBy) : t('initial')],
            [t('grantedAt'), day(assignment.grantedAt)],
            ...(assignment.grantReason
              ? ([[t('grantReason'), assignment.grantReason]] as const)
              : []),
            ...(assignment.revokedAt
              ? ([
                  [t('revokedBy'), assignment.revokedBy ? localized(assignment.revokedBy) : ''],
                  [t('revokedAt'), day(assignment.revokedAt)],
                  [t('revokeReason'), assignment.revokeReason ?? ''],
                ] as const)
              : []),
          ]}
        />
        {assignment.permissions ? (
          <>
            <h3 className="mt-3 font-semibold">{roles('permissions')}</h3>
            <ul className="mt-1 grid gap-1 sm:grid-cols-2">
              {assignment.permissions.map((permission) => (
                <li key={permission} className="text-label">
                  {permissionName(permission)}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </Dialog>
      <ReasonDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('endTitle', { name })}
        description={t('endBody')}
        confirmLabel={t('end')}
        tone="danger"
        reason="required"
        loading={revoke.isPending}
        problem={problem ? (words(problem.fields.status) ?? problems(problem.code)) : null}
        onConfirm={(reason) =>
          revoke.mutate(reason, {
            onSuccess: () => {
              toast.success(t('ended', { name }));
              setAsking(false);
              onOpenChange(false);
            },
          })
        }
      />
    </>
  );
}
