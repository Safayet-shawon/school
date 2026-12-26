'use client';

import { useTranslations } from 'next-intl';
import { toProblem } from '@/api/problem';
import { studentsService } from '@/api/services/students';
import type { StudentProfile, StudentStatus } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRefreshAdmin } from '../kit/queries';
import { ReasonDialog } from '../kit/reason-dialog';
import { useErrorText } from '../kit/use-error-text';
import { useStudentChange } from './queries';

/** Leaving, finishing and coming back. Each says what else it changes, and asks why. */
export function StatusDialog({
  open,
  onOpenChange,
  student,
  to,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: StudentProfile;
  to: StudentStatus;
}) {
  const t = useTranslations('Students.status');
  const profile = useTranslations('Students.profile');
  const problems = useTranslations('Problems');
  const words = useErrorText();
  const name = useLocalized()(student.name);
  const change = useStudentChange(student);
  const refresh = useRefreshAdmin();
  const problem = change.error ? toProblem(change.error) : null;
  const back = to === 'completed' && student.status === 'alumni';
  const button = {
    inactive: 'toInactive',
    completed: back ? 'backToCompleted' : 'toCompleted',
    alumni: 'toAlumni',
    active: 'backToActive',
  } as const;
  return (
    <ReasonDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && problem) void refresh();
        onOpenChange(next);
      }}
      title={t(back ? 'ask_completed_back' : `ask_${to}`, { name })}
      description={t(back ? 'body_completed_back' : `body_${to}`)}
      confirmLabel={profile(button[to])}
      tone={to === 'inactive' ? 'danger' : 'primary'}
      reason="required"
      loading={change.isPending}
      problem={problem ? (words(problem.fields.status) ?? problems(problem.code)) : null}
      onConfirm={(reason) =>
        change.mutate(
          (id, version) => studentsService.setStatus(id, { status: to, version, reason }),
          {
            onSuccess: () => {
              toast.success(t('done'));
              onOpenChange(false);
            },
          },
        )
      }
    />
  );
}
