'use client';

import { Armchair, CalendarDays, Clock, Hourglass, IdCard, Info } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { OwnExam, OwnExamSession } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '../forms/use-dates';
import { useWho } from './who';

/** Where one student sits, or the rooms of the section until the seating is published. */
export function useSeatText() {
  const t = useTranslations('Portal.exams');
  const localized = useLocalized();
  const format = useFormat();
  return ({ seat, rooms }: Pick<OwnExamSession, 'seat' | 'rooms'>) =>
    seat
      ? t('seat', {
          room: localized(seat.room.name),
          row: format.number(seat.row),
          column: format.number(seat.column),
        })
      : rooms.length > 0
        ? t('seatLater', { rooms: rooms.map(({ name }) => localized(name)).join(', ') })
        : t('noRoom');
}

/** After the examination nobody looks for a seat any more, so an unpublished one is not mentioned. */
export function SittingLine({ row, over = false }: { row: OwnExamSession; over?: boolean }) {
  const localized = useLocalized();
  const dates = useDates();
  const seat = useSeatText();
  return (
    <div className="min-w-0">
      <p className="font-semibold">{localized(row.subject.name)}</p>
      <p className="text-label text-ink-secondary">{row.components.map(localized).join(', ')}</p>
      <p className="mt-1 grid gap-1 text-label text-ink-secondary sm:flex sm:flex-wrap sm:gap-x-5 [&_svg]:size-4 [&_svg]:shrink-0 [&>span]:inline-flex [&>span]:items-center [&>span]:gap-1.5">
        <span>
          <CalendarDays aria-hidden />
          {dates.date(row.date)}
        </span>
        <span>
          <Clock aria-hidden />
          {dates.hours(row.startsAt, row.endsAt)}
        </span>
        {over && !row.seat ? null : (
          <span>
            <Armchair aria-hidden />
            {seat(row)}
          </span>
        )}
      </p>
    </div>
  );
}

/** The card itself once it may be shown, or in plain words why there is none yet. */
export function AdmitCardState({ exam }: { exam: OwnExam }) {
  const t = useTranslations('Portal.exams');
  const localized = useLocalized();
  const { base } = useWho();
  if (exam.over) return null;
  if (exam.admitCard === 'available') {
    return (
      <Button asChild className="max-sm:w-full">
        <Link href={`${base}/exams/admit-cards/${exam.examId}`}>
          <IdCard aria-hidden />
          {t('openCard')}
          <span className="sr-only">: {localized(exam.exam)}</span>
        </Link>
      </Button>
    );
  }
  const Icon = exam.admitCard === 'ask_office' ? Info : Hourglass;
  return (
    <p className="flex items-start gap-2 text-label text-ink-secondary">
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      {t(`card_${exam.admitCard}`)}
    </p>
  );
}
