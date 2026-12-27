'use client';

import { ChevronRight, OctagonAlert, Plus, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { TimetableEntry, Weekday } from '@/api/types';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { useDates } from '@/shared/forms/use-dates';
import type { Lookup } from '@/shared/records/reference';
import { useWeekdays } from '@/shared/records/use-weekdays';
import { boardDays, isAt, slotKey, type Slot } from './board';
import type { Editor } from './use-editor';
import { severities } from './week-grid';

interface DayEditorProps {
  editor: Editor;
  lookup: Lookup;
  day: Weekday | null;
  onDay: (weekday: Weekday) => void;
  onOpen: (slot: Slot, entry?: TimetableEntry) => void;
}

/** The same routine for a phone: one day, one large row for each period. */
export function DayEditor({ editor, lookup, day, onDay, onOpen }: DayEditorProps) {
  const t = useTranslations('Planning.builder');
  const words = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const dates = useDates();
  const format = useFormat();
  const long = useWeekdays();
  const short = useWeekdays('short');
  const { weekStartsOn } = useWorkspace().institution;
  const { board, template, editable, conflicts } = editor;
  const days = boardDays(template, weekStartsOn);
  const [first] = useState(() => days[0]);
  const shown = day !== null && days.includes(day) ? day : (first ?? days[0]);
  const periods = template.days.find((item) => item.weekdays.includes(shown!))?.periods ?? [];
  const marks = severities(conflicts);
  if (shown === undefined) return null;
  return (
    <div className="md:hidden print:hidden">
      <div
        role="group"
        aria-label={words('dayPicker')}
        className="grid auto-cols-fr grid-flow-col gap-1 border-b border-line px-3 py-3"
      >
        {days.map((weekday) => {
          const own = board.entries.filter((entry) => entry.weekday === weekday);
          const wrong = own.some((entry) => marks.get(entry.id) === 'blocking');
          return (
            <button
              key={weekday}
              type="button"
              aria-pressed={weekday === shown}
              onClick={() => onDay(weekday)}
              className="grid min-h-13 place-items-center rounded-control py-1.5 text-label font-semibold text-ink-secondary transition-colors hover:bg-canvas aria-pressed:bg-primary aria-pressed:text-white"
            >
              <span className="sr-only">{long[weekday]}</span>
              <span aria-hidden>{short[weekday]}</span>
              <span className="flex items-center gap-1 text-caption font-medium">
                {wrong ? (
                  <>
                    <OctagonAlert className="size-3.5" aria-hidden />
                    <span className="sr-only">{t('hasConflict')}</span>
                  </>
                ) : null}
                <span aria-hidden>{format.number(own.length)}</span>
                <span className="sr-only">{words('lessons', { count: own.length })}</span>
              </span>
            </button>
          );
        })}
      </div>
      <h3 className="px-4 pt-4 text-heading font-semibold">{long[shown]}</h3>
      <ol className="grid gap-2 px-4 py-3">
        {periods.map((period) => {
          const slot = { weekday: shown, periodId: period.id };
          const entry = board.entries.find((item) => isAt(item, slot));
          const mark = entry && marks.get(entry.id);
          const Mark = mark === 'blocking' ? OctagonAlert : TriangleAlert;
          if (period.kind !== 'lesson') {
            return (
              <li
                key={period.id}
                className="flex justify-between gap-3 rounded-control bg-canvas px-3 py-2 text-caption font-medium text-ink-secondary"
              >
                <span>{localized(period.name)}</span>
                <span className="tabular-nums">{dates.hours(period.startsAt, period.endsAt)}</span>
              </li>
            );
          }
          const content = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-caption text-ink-secondary tabular-nums">
                  {localized(period.name)} · {dates.hours(period.startsAt, period.endsAt)}
                </span>
                {entry ? (
                  <>
                    <span className="block font-semibold break-words">
                      {lookup.name(entry.subjectId)}
                    </span>
                    <span className="block text-label break-words text-ink-secondary">
                      {lookup.name(entry.teacherId) || words('noTeacher')} ·{' '}
                      {lookup.name(entry.roomId) || words('noRoom')}
                    </span>
                  </>
                ) : (
                  <span
                    className={cn(
                      'block',
                      editable ? 'font-semibold text-primary' : 'text-ink-muted',
                    )}
                  >
                    {editable ? t('add') : words('free')}
                  </span>
                )}
              </span>
              {mark ? (
                <>
                  <Mark
                    className={cn(
                      'size-5 shrink-0',
                      mark === 'blocking' ? 'text-danger' : 'text-warning',
                    )}
                    aria-hidden
                  />
                  <span className="sr-only">
                    {t(mark === 'blocking' ? 'hasConflict' : 'hasWarning')}
                  </span>
                </>
              ) : null}
            </>
          );
          const look = cn(
            'flex min-h-16 w-full items-center gap-3 rounded-control border px-3 py-2.5 text-left',
            entry ? 'border-l-4 border-line border-l-primary' : 'border-dashed border-line',
            mark === 'blocking' && 'border-l-danger bg-danger-soft',
            mark === 'warning' && 'border-l-warning',
          );
          return (
            <li key={period.id}>
              {editable ? (
                <button
                  type="button"
                  data-cell={slotKey(slot)}
                  onClick={() => onOpen(slot, entry)}
                  className={look}
                >
                  {content}
                  {entry ? (
                    <ChevronRight className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
                  ) : (
                    <Plus className="size-5 shrink-0 text-primary" aria-hidden />
                  )}
                </button>
              ) : (
                <div className={look}>{content}</div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
