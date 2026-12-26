'use client';

import { Check, GripVertical } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { TimetableEntry, TimetableSubject } from '@/api/types';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';

export const dragType = 'application/x-lesson';

interface SubjectStripProps {
  subjects: readonly TimetableSubject[];
  entries: readonly TimetableEntry[];
  held: string | null;
  onHold: (subjectId: string | null) => void;
}

/**
 * The subjects of the section and how many of their lessons have a place. A press
 * takes a subject in hand, and every following press on the week puts one down.
 */
export function SubjectStrip({ subjects, entries, held, onHold }: SubjectStripProps) {
  const t = useTranslations('Planning.builder');
  const words = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const format = useFormat();
  return (
    <div className="border-b border-line bg-canvas px-4 py-3 max-md:hidden md:px-6 print:hidden">
      <p id="strip-help" className="mb-2 text-label text-ink-secondary">
        {held ? t('holding') : t('stripHelp')}
      </p>
      <ul className="flex flex-wrap gap-2" aria-label={t('subjects')}>
        {subjects.map(({ subject, teacher, requiredPeriods }) => {
          const placed = entries.filter((entry) => entry.subjectId === subject.id).length;
          const done = placed >= requiredPeriods;
          return (
            <li key={subject.id}>
              <button
                type="button"
                draggable
                aria-pressed={held === subject.id}
                aria-describedby="strip-help"
                onClick={() => onHold(held === subject.id ? null : subject.id)}
                onDragStart={(event) => {
                  event.dataTransfer.setData(dragType, JSON.stringify({ subjectId: subject.id }));
                  event.dataTransfer.effectAllowed = 'copy';
                  onHold(subject.id);
                }}
                onDragEnd={() => onHold(null)}
                className="flex min-h-13 cursor-grab items-center gap-2 rounded-control border border-line bg-surface py-1.5 pr-3 pl-1.5 text-left transition-[border-color,box-shadow] hover:border-primary-line hover:shadow-card active:cursor-grabbing aria-pressed:border-primary aria-pressed:shadow-[inset_0_0_0_1px_var(--color-primary)]"
              >
                <GripVertical className="size-4 shrink-0 text-ink-muted" aria-hidden />
                <span>
                  <span className="flex items-center gap-2 text-label font-semibold">
                    {localized(subject.name)}
                    <span
                      className={cn(
                        'flex items-center gap-1 rounded-xs px-1.5 text-caption tabular-nums',
                        done ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning',
                      )}
                    >
                      {done ? <Check className="size-3" aria-hidden /> : null}
                      <span aria-hidden>
                        {format.number(placed)}/{format.number(requiredPeriods)}
                      </span>
                      <span className="sr-only">
                        {t('placed', {
                          placed: format.number(placed),
                          required: format.number(requiredPeriods),
                        })}
                      </span>
                    </span>
                  </span>
                  <span className="block text-caption text-ink-secondary">
                    {teacher ? localized(teacher.name) : words('noTeacher')}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
