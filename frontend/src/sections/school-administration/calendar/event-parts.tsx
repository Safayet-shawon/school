'use client';

import { Ban, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import type { CalendarEvent, EventCategory } from '@/api/types';
import { MenuItem } from '@/design-system/components/menu';
import { toast } from '@/design-system/components/toast';
import { cn } from '@/design-system/lib/cn';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useRecordStatus } from '../kit/queries';
import { eventLooks } from './event-rules';

export const EventForm = whenOpened(() =>
  import('./event-form').then((module) => module.EventForm),
);
const CancelDialog = whenOpened(() =>
  import('./cancel-dialog').then((module) => module.CancelDialog),
);

export function CategoryLabel({ category }: { category: EventCategory }) {
  const t = useTranslations('Admin.calendar');
  const { icon: Icon, className } = eventLooks[category];
  return (
    <span className="inline-flex items-center gap-2">
      <span className={cn('grid size-7 shrink-0 place-items-center rounded-control', className)}>
        <Icon className="size-4" aria-hidden />
      </span>
      {t(`cat_${category}`)}
    </span>
  );
}

/** Cancelling a date, or putting it back, wherever a date has a menu. */
export function useEventActions() {
  const t = useTranslations('Admin.calendar');
  const problems = useTranslations('Problems');
  const localized = useLocalized();
  const status = useRecordStatus('events');
  const [cancelling, setCancelling] = useState<{ open: boolean; event: CalendarEvent | null }>({
    open: false,
    event: null,
  });
  const items = (event: CalendarEvent) => {
    if (event.status === 'scheduled') {
      return (
        <MenuItem icon={Ban} onSelect={() => setCancelling({ open: true, event })}>
          {t('cancel')}
        </MenuItem>
      );
    }
    if (event.status !== 'cancelled') return null;
    return (
      <MenuItem
        icon={RotateCcw}
        onSelect={() =>
          status.mutate(
            { id: event.id, status: 'scheduled', version: event.version },
            {
              onSuccess: () => toast.success(t('reinstated', { name: localized(event.title) })),
              onError: (error) => toast.error(problems(toProblem(error).code)),
            },
          )
        }
      >
        {t('reinstate')}
      </MenuItem>
    );
  };
  const dialog = cancelling.event ? (
    <CancelDialog
      key={cancelling.event.id}
      open={cancelling.open}
      onOpenChange={(open: boolean) => setCancelling((current) => ({ ...current, open }))}
      event={cancelling.event}
    />
  ) : null;
  return { items, dialog };
}
