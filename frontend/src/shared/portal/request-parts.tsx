'use client';

import {
  CalendarCheck,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  Hourglass,
  Undo2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { GuardianRequest } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { useDates } from '../forms/use-dates';
import { useMoment } from '../records/use-moment';

const looks = {
  submitted: ['info', CircleDashed],
  in_progress: ['info', Hourglass],
  scheduled: ['success', CalendarCheck],
  closed: ['success', CircleCheck],
  declined: ['warning', CircleSlash],
  withdrawn: ['neutral', Undo2],
} as const;

export function RequestBadge({ status }: { status: GuardianRequest['status'] }) {
  const t = useTranslations('Portal.requests');
  const [tone, icon] = looks[status];
  return (
    <Badge tone={tone} icon={icon}>
      {t(`status_${status}`)}
    </Badge>
  );
}

/** What was asked, the time that was agreed, and every step since. Read the same on both sides. */
export function RequestBody({ row }: { row: GuardianRequest }) {
  const t = useTranslations('Portal.requests');
  const dates = useDates();
  const moment = useMoment();
  const wish = [
    row.preferredOn ? dates.date(row.preferredOn) : null,
    row.preferredTime ? t(`time_${row.preferredTime}`) : null,
  ].filter(Boolean);
  return (
    <>
      <p className="break-words whitespace-pre-line">{row.message}</p>
      {wish.length > 0 ? (
        <p className="text-label text-ink-secondary">{t('wished', { when: wish.join(', ') })}</p>
      ) : null}
      {row.appointment ? (
        <p className="rounded-control bg-success-soft px-3.5 py-3 font-semibold">
          {dates.date(row.appointment.date)}, {dates.clock(row.appointment.startsAt)},{' '}
          {row.appointment.place}
        </p>
      ) : null}
      <ol aria-label={t('history')} className="grid gap-1.5 text-label">
        {row.history.map((step, index) => (
          <li key={index}>
            <span className="font-medium">{t(`status_${step.status}`)}</span>
            <span className="text-ink-muted"> · {moment(step.at)}</span>
            {step.note ? (
              <span className="mt-0.5 block break-words whitespace-pre-line text-ink-secondary">
                {step.note}
              </span>
            ) : null}
          </li>
        ))}
      </ol>
    </>
  );
}
