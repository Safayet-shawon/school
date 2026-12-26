'use client';

import { useTranslations } from 'next-intl';
import type { CalendarEvent } from '@/api/types';
import { Dialog } from '@/design-system/components/overlay';
import { useLocalized } from '@/i18n/localized';
import { RecordActions, useMayManage } from '../kit/records-panel';
import { StatusBadge } from '../kit/status-badge';
import { useDates } from '../kit/use-dates';
import { CategoryLabel, useEventActions } from './event-parts';

interface EventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: CalendarEvent | null;
  onEdit: (event: CalendarEvent) => void;
}

export function EventDialog({ open, onOpenChange, event, onEdit }: EventDialogProps) {
  const t = useTranslations('Admin');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const mayManage = useMayManage('events');
  const actions = useEventActions();
  if (!event) return null;
  const name = localized(event.title);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={name}
      description={dates.range(event.startsOn, event.endsOn)}
      closeLabel={common('close')}
      footer={
        <RecordActions
          resource="events"
          row={event}
          name={name}
          mayManage={mayManage}
          onEdit={() => onEdit(event)}
          extra={actions.items(event)}
        />
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <CategoryLabel category={event.category} />
        <StatusBadge status={event.status} />
      </div>
      {event.cancelReason ? (
        <p className="mt-4">
          <span className="font-semibold">{t('common.reason')}:</span> {event.cancelReason}
        </p>
      ) : null}
      {event.details ? (
        <p className="mt-4 whitespace-pre-line text-ink-secondary">{event.details}</p>
      ) : null}
      {actions.dialog}
    </Dialog>
  );
}
