'use client';

import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { CaseEvent } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card, CardHeader } from '@/design-system/components/card';
import { useLocalized } from '@/i18n/localized';
import { useMoment } from '@/shared/records/use-moment';
import { useDisciplineWords } from './use-words';

/** The whole history in the order it happened. Nothing in it can be edited. */
export function CaseTimeline({ events }: { events: readonly CaseEvent[] }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const moment = useMoment();
  const words = useDisciplineWords();
  return (
    <Card aria-labelledby="case-timeline">
      <CardHeader title={t('timeline')} titleId="case-timeline" description={t('timelineAbout')} />
      <ol className="border-t border-line px-4 py-5 md:px-6">
        {events.map((event) => (
          <li
            key={event.id}
            className="relative grid gap-0.5 pb-5 pl-6 before:absolute before:top-4 before:bottom-0 before:left-1.25 before:w-px before:bg-line last:pb-0 last:before:hidden"
          >
            <span
              aria-hidden
              className="absolute top-1.5 left-0 size-2.75 rounded-full bg-primary"
            />
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold">{t(`event.${event.kind}`)}</span>
              {event.override ? <Badge tone="warning">{t('byOverride')}</Badge> : null}
            </p>
            <p className="text-label text-ink-secondary">
              {moment(event.at)} · {localized(event.by)} · {words.level(event.level)}
            </p>
            {event.changes.map((change) => (
              <p
                key={change.field}
                className="flex flex-wrap items-center gap-x-1.5 text-label break-words"
              >
                <span className="text-ink-secondary">{t(`field.${change.field}`)}:</span>
                {change.before !== null ? (
                  <>
                    <span>{words.value(change.field, change.before)}</span>
                    <ArrowRight className="size-3.5 shrink-0 text-ink-muted" aria-hidden />
                    <span className="sr-only">{t('becomes')}</span>
                  </>
                ) : null}
                <span className="min-w-0 font-medium">
                  {words.value(change.field, change.after)}
                </span>
              </p>
            ))}
            {event.reason ? <p className="break-words">{event.reason}</p> : null}
          </li>
        ))}
      </ol>
    </Card>
  );
}
