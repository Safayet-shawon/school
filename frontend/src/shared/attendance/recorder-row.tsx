'use client';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { memo, useId, useState, type KeyboardEvent } from 'react';
import type { AttendanceEntry, AttendanceStatus, AttendanceValue } from '@/api/types';
import { Field } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { limits } from '@/shared/academic-planning/limits';
import { Letters } from '@/shared/forms/letters';
import { useErrorText } from '@/shared/forms/use-error-text';
import { Roll } from './roll';
import { StatusButtons } from './status';

interface MarkFieldsProps {
  value: AttendanceValue;
  onChange: (detail: Partial<Omit<AttendanceValue, 'status'>>) => void;
  errors: Partial<Record<string, string>>;
  trackEarlyExit: boolean;
  className?: string;
}

/** What may be added to a mark: how late, when somebody left, and a word about it. */
export function MarkFields({
  value,
  onChange,
  errors,
  trackEarlyExit,
  className,
}: MarkFieldsProps) {
  const t = useTranslations('Teaching.register');
  const common = useTranslations('Common');
  const words = useErrorText('Teaching.errors');
  const there = value.status === 'present' || value.status === 'late';
  return (
    <div className={cn('grid gap-3 sm:grid-cols-[8rem_9rem_minmax(0,1fr)]', className)}>
      {value.status === 'late' ? (
        <Field
          label={t('minutesLate')}
          optionalText={common('optional')}
          error={words(errors.minutesLate)}
        >
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            value={value.minutesLate ?? ''}
            onChange={(event) =>
              onChange({ minutesLate: event.target.value === '' ? null : +event.target.value })
            }
          />
        </Field>
      ) : null}
      {there && trackEarlyExit ? (
        <Field label={t('leftAt')} optionalText={common('optional')} error={words(errors.leftAt)}>
          <Input
            type="time"
            value={value.leftAt ?? ''}
            onChange={(event) => onChange({ leftAt: event.target.value || null })}
          />
        </Field>
      ) : null}
      <Field
        label={t('note')}
        optionalText={common('optional')}
        error={words(errors.note, limits.studentNote)}
        count={
          value.note.length > limits.studentNote / 2 ? (
            <Letters text={value.note} most={limits.studentNote} />
          ) : undefined
        }
        className="sm:col-span-1 sm:col-end-4"
      >
        <Input value={value.note} onChange={(event) => onChange({ note: event.target.value })} />
      </Field>
    </div>
  );
}

const keysFor: Record<string, AttendanceStatus> = {
  p: 'present',
  a: 'absent',
  l: 'late',
  e: 'excused',
  u: 'unmarked',
};

/** Goes to the row above or below, to the same button if there is one. */
function moveFrom(row: HTMLElement, by: 1 | -1) {
  const rows = [...document.querySelectorAll<HTMLElement>('[data-register-row]')];
  const next = rows[rows.indexOf(row) + by];
  const status = document.activeElement?.getAttribute('data-status') ?? 'present';
  next?.querySelector<HTMLElement>(`[data-status="${status}"]`)?.focus();
}

interface RecorderRowProps {
  entry: AttendanceEntry;
  value: AttendanceValue;
  errors: Partial<Record<string, string>>;
  trackEarlyExit: boolean;
  onStatus: (studentId: string, status: AttendanceStatus) => void;
  onDetail: (studentId: string, detail: Partial<Omit<AttendanceValue, 'status'>>) => void;
}

/** One student. The four buttons are the whole job; the rest waits behind "details". */
export const RecorderRow = memo(function RecorderRow({
  entry: { student },
  value,
  errors,
  trackEarlyExit,
  onStatus,
  onDetail,
}: RecorderRowProps) {
  const t = useTranslations('Teaching.register');
  const localized = useLocalized();
  const id = useId();
  const name = localized(student.name);
  const [open, setOpen] = useState(false);
  const wrong = Object.keys(errors).length > 0;
  const shown = open || wrong || value.status === 'late';

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // Letters count only while a status button has the focus, never while somebody types.
    if (!(event.target as HTMLElement).hasAttribute('data-status')) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveFrom(event.currentTarget, event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    const status = keysFor[event.key.toLowerCase()];
    if (!status) return;
    event.preventDefault();
    onStatus(student.id, status);
    if (status !== 'late') moveFrom(event.currentTarget, 1);
  };

  return (
    <li
      data-register-row
      onKeyDown={onKeyDown}
      className={cn('scroll-mt-24 scroll-mb-48 px-4 py-3.5 md:px-6', wrong && 'bg-danger-soft')}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 lg:grid-cols-[minmax(0,1fr)_28rem_auto] lg:gap-x-4">
        <div className="flex min-w-0 items-center gap-3">
          <Roll
            roll={student.roll}
            className="grid h-9 min-w-9 place-items-center rounded-control bg-sunken px-1.5 font-semibold text-ink-secondary"
          />
          <span className="min-w-0">
            <span className="block font-semibold break-words">{name}</span>
            <span className="block text-caption text-ink-muted">{student.institutionalId}</span>
          </span>
        </div>
        <StatusButtons
          value={value.status}
          onChange={(status) => onStatus(student.id, status)}
          label={t('statusOf', { name })}
          className="col-span-2 row-start-2 lg:col-span-1 lg:col-start-2 lg:row-start-1"
        />
        <button
          type="button"
          aria-expanded={shown}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex min-h-11 items-center gap-1 rounded-control px-2 text-label font-semibold text-ink-secondary hover:bg-sunken hover:text-ink"
        >
          {t('details')}
          <span className="sr-only">: {name}</span>
          <ChevronDown
            className={cn('size-4 transition-transform', shown && 'rotate-180')}
            aria-hidden
          />
        </button>
      </div>
      <div id={id} hidden={!shown}>
        {shown ? (
          <MarkFields
            value={value}
            onChange={(detail) => onDetail(student.id, detail)}
            errors={errors}
            trackEarlyExit={trackEarlyExit}
            className="pt-3 lg:pl-12"
          />
        ) : null}
      </div>
    </li>
  );
});
