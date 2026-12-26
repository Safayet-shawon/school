'use client';

import { useTranslations } from 'next-intl';
import { toProblem } from '@/api/problem';
import type { CalendarEvent } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRecordStatus } from '../kit/queries';
import { ReasonDialog } from '../kit/reason-dialog';

export function CancelDialog({
  event,
  ...dialog
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: CalendarEvent;
}) {
  const t = useTranslations('Admin.calendar');
  const problems = useTranslations('Problems');
  const name = useLocalized()(event.title);
  const status = useRecordStatus('events');
  return (
    <ReasonDialog
      {...dialog}
      title={t('cancelTitle', { name })}
      description={t('cancelBody')}
      confirmLabel={t('cancel')}
      tone="danger"
      reason="required"
      loading={status.isPending}
      problem={status.error ? problems(toProblem(status.error).code) : null}
      onConfirm={(reason) =>
        status.mutate(
          { id: event.id, status: 'cancelled', version: event.version, reason },
          {
            onSuccess: () => {
              toast.success(t('cancelled', { name }));
              dialog.onOpenChange(false);
            },
          },
        )
      }
    />
  );
}
