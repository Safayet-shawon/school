'use client';

import { useTranslations } from 'next-intl';
import type { Notice } from '@/api/types';
import { useFormat } from '@/i18n/use-format';
import { Badge } from '@/design-system/components/badge';
import { useLocalized } from '@/i18n/localized';

export function NoticeItem({
  notice,
  heading: Heading = 'h3',
}: {
  notice: Notice;
  heading?: 'h2' | 'h3';
}) {
  const t = useTranslations('Notices');
  const format = useFormat();
  const localized = useLocalized();
  return (
    <article>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Heading className="font-semibold">{localized(notice.title)}</Heading>
        {notice.important ? <Badge tone="danger">{t('important')}</Badge> : null}
        {notice.state === 'scheduled' ? <Badge tone="info">{t('scheduled')}</Badge> : null}
      </div>
      <p className="mt-0.5 text-label whitespace-pre-line text-ink-secondary">
        {localized(notice.body)}
      </p>
      <p className="mt-1 text-caption text-ink-muted">
        {t(`audience_${notice.audience}`)}
        <span aria-hidden className="mx-1.5">
          ·
        </span>
        {t('byline', {
          author: localized(notice.author),
          date: format.dateTime(new Date(`${notice.publishedOn}T12:00:00+06:00`), 'dayMonth'),
        })}
      </p>
    </article>
  );
}
