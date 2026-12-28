'use client';

import { useTranslations } from 'next-intl';
import type { ExamHistoryEntry } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useMoment } from '@/shared/records/use-moment';

/** Who did what, and why. The newest stands first, as the API sends it. */
export function ExamHistory({ items }: { items: readonly ExamHistoryEntry[] }) {
  const t = useTranslations('Examinations');
  const localized = useLocalized();
  const moment = useMoment();
  // A change of the setup names the parts that changed, and people read those in their language.
  const reasonOf = ({ kind, reason }: ExamHistoryEntry) =>
    kind === 'updated'
      ? reason
          .split(', ')
          .map((part) => {
            const key = `field.${part}` as 'field.name';
            return part && t.has(key) ? t(key) : part;
          })
          .join(', ')
      : reason;
  if (items.length === 0) return <p className="text-ink-secondary">{t('noHistory')}</p>;
  return (
    <ol className="grid gap-3">
      {items.map((item) => {
        const key = `history.${item.kind}` as 'history.updated';
        return (
          <li key={item.id} className="border-l-2 border-line pl-3">
            <p className="font-semibold">{t(t.has(key) ? key : 'history.updated')}</p>
            <p className="text-label text-ink-secondary">
              {localized(item.by)}, {moment(item.at)}
            </p>
            {item.reason ? <p className="text-label">{reasonOf(item)}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}
