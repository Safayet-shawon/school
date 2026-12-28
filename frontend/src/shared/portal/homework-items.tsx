'use client';

import { CircleCheck, CircleDashed, CircleX, MessageSquareText, Paperclip } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { OwnHomework } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { useLocalized } from '@/i18n/localized';
import { useDates } from '../forms/use-dates';

const looks = {
  pending: ['neutral', CircleDashed],
  done: ['success', CircleCheck],
  not_done: ['warning', CircleX],
  excused: ['info', MessageSquareText],
} as const;

/** What the teacher marked. Until then it is open, however far the student has come. */
export function HomeworkBadge({ mark }: { mark: OwnHomework['mark'] }) {
  const t = useTranslations('Portal.homework');
  const [tone, icon] = looks[mark];
  return (
    <Badge tone={tone} icon={icon}>
      {t(`mark_${mark}`)}
    </Badge>
  );
}

export function useDueText(today: string) {
  const t = useTranslations('Portal');
  const dates = useDates();
  return (dueOn: string) => {
    const days = Math.round((Date.parse(dueOn) - Date.parse(today)) / 86_400_000);
    if (days === 0) return t('dueToday');
    if (days === 1) return t('dueTomorrow');
    return days < 0
      ? t('dueWas', { date: dates.date(dueOn) })
      : t('dueOn', { date: dates.date(dueOn) });
  };
}

export function HomeworkItem({ row, today }: { row: OwnHomework; today: string }) {
  const t = useTranslations('Portal.homework');
  const localized = useLocalized();
  const dates = useDates();
  const due = useDueText(today);
  return (
    <li className="grid gap-2 px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="font-semibold break-words">{row.title}</h3>
          <p className="text-label text-ink-secondary">
            {localized(row.subject.name)} · {localized(row.teacher.name)} · {t(row.kind)}
          </p>
        </div>
        <HomeworkBadge mark={row.mark} />
      </div>
      {row.instructions ? (
        <p className="break-words whitespace-pre-line">{row.instructions}</p>
      ) : null}
      {row.files.length > 0 ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-label text-ink-secondary">
          {row.files.map((file) => (
            <li key={file.name} className="inline-flex min-w-0 items-center gap-1.5">
              <Paperclip className="size-4 shrink-0" aria-hidden />
              <span className="break-all">{file.name}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-label">
        <span className="font-semibold">{due(row.dueOn)}</span>
        <span className="text-ink-muted">
          {' '}
          · {t('given', { date: dates.date(row.assignedOn) })}
        </span>
      </p>
    </li>
  );
}
