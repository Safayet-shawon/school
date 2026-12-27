'use client';

import { ChevronRight, ClipboardList } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { RegisterSummary } from '@/api/types';
import { Link } from '@/i18n/navigation';
import { useRegisterWords } from './use-register-words';
import { markable, RegisterBadge } from './status';
import type { AttendanceBase } from './register-page';

/** Registers as rows that open them. The numbers appear once there are any. */
export function RegisterRows({
  registers,
  base,
}: {
  registers: readonly RegisterSummary[];
  base: AttendanceBase;
}) {
  const t = useTranslations('Teaching.register');
  const status = useTranslations('Teaching.status');
  const words = useRegisterWords();
  return (
    <ul className="divide-y divide-line">
      {registers.map((register) => {
        const { counts } = register;
        const marked = counts ? counts.total - counts.unmarked : 0;
        return (
          <li key={register.id}>
            <Link
              href={`${base}/${register.id}`}
              className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
            >
              <ClipboardList
                className="mt-0.5 size-5 shrink-0 self-start text-ink-muted group-hover:text-primary"
                strokeWidth={1.75}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="font-semibold">{words.title(register)}</span>
                  <RegisterBadge register={register} />
                </span>
                <span className="block text-label text-ink-secondary">
                  {words.when(register)} · {words.check(register)}
                </span>
                {counts && marked > 0 ? (
                  <span className="block text-label text-ink-secondary tabular-nums">
                    {markable
                      .filter((key) => counts[key] > 0)
                      .map((key) => `${status(key)} ${t('figure', { count: counts[key] })}`)
                      .join(' · ')}
                  </span>
                ) : null}
              </span>
              <ChevronRight className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
