'use client';

import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { SeatingPlan } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { PrintButton, PrintHead } from '@/shared/academic-planning/print-parts';
import { useDates } from '@/shared/forms/use-dates';

type Kind = 'plan' | 'attendance';

/** Paper for the door of each room and for the invigilator inside. */
export function SeatingPrint({
  plan,
  today,
  onClose,
}: {
  plan: SeatingPlan;
  today: string;
  onClose: () => void;
}) {
  const t = useTranslations('Examinations.seating');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const [kind, setKind] = useState<Kind>('plan');
  const { session } = plan;
  const people = new Map(plan.students.map((row) => [row.student.id, row]));
  const facts = [
    `${localized(session.subject.name)}, ${localized(session.class.name)}`,
    dates.date(session.date),
    dates.hours(session.startsAt, session.endsAt),
    plan.state === 'published' ? null : t('draftPaper'),
  ];
  const nameOf = (roomId: string) => {
    const found = plan.choices.find(({ room }) => room.id === roomId)?.room;
    return found ? localized(found.name) : roomId;
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" onClick={onClose}>
          <ArrowLeft aria-hidden />
          {t('closePrint')}
        </Button>
        <div className="flex flex-wrap gap-2">
          <Segmented<Kind>
            label={t('printWhat')}
            value={kind}
            onValueChange={setKind}
            options={[
              { value: 'plan', label: t('roomPlan') },
              { value: 'attendance', label: t('attendanceList') },
            ]}
          />
          <PrintButton />
        </div>
      </div>
      {plan.state === 'published' ? null : (
        <Alert tone="warning" title={t('draftPaper')} className="mb-4 print:hidden" />
      )}
      {plan.rooms.map((room) => {
        const seats = plan.seats
          .filter((seat) => seat.roomId === room.roomId)
          .sort((a, b) => a.row - b.row || a.column - b.column);
        const name = nameOf(room.roomId);
        return (
          <Card
            key={room.roomId}
            className="wide-sheet mb-4 break-after-page p-4 last:break-after-auto md:p-6 print:border-0 print:p-0 print:shadow-none"
          >
            <PrintHead
              title={`${localized(plan.exam.name)}: ${name}`}
              facts={facts}
              today={today}
            />
            <h2 className="mb-3 text-heading font-semibold print:hidden">{name}</h2>
            {kind === 'plan' ? (
              <div
                data-scrolls-sideways
                className="overflow-x-auto print:overflow-visible"
                // Reachable by keyboard, because it scrolls sideways on a narrow screen.
                tabIndex={0}
                role="region"
                aria-label={name}
              >
                <table className="w-full table-fixed border-collapse text-center text-caption max-md:min-w-lg">
                  <caption className="mb-2 text-label text-ink-secondary">{t('front')}</caption>
                  <tbody>
                    {Array.from({ length: room.rows }, (_, row) => (
                      <tr key={row}>
                        {Array.from({ length: room.columns }, (__, column) => {
                          const seat = seats.find(
                            (item) => item.row === row + 1 && item.column === column + 1,
                          );
                          const person = seat && people.get(seat.studentId);
                          return (
                            <td key={column} className="h-14 border border-line-strong p-1">
                              {person ? (
                                <>
                                  <span className="block font-semibold">
                                    {localized(person.section.name)} ·{' '}
                                    {format.number(person.student.roll)}
                                  </span>
                                  <span className="block">{localized(person.student.name)}</span>
                                </>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-label">
                <caption className="sr-only">{t('attendanceList')}</caption>
                <thead>
                  <tr className="border-b border-line-strong">
                    {(['seat', 'student', 'section', 'signature'] as const).map((key) => (
                      <th key={key} scope="col" className="py-2 pr-3 font-semibold">
                        {t(`column.${key}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {seats.map((seat) => {
                    const person = people.get(seat.studentId);
                    return person ? (
                      <tr key={seat.studentId} className="break-inside-avoid border-b border-line">
                        <td className="py-2 pr-3 tabular-nums">
                          {format.number(seat.row)}-{format.number(seat.column)}
                        </td>
                        <th scope="row" className="py-2 pr-3 font-semibold">
                          {localized(person.student.name)}
                        </th>
                        <td className="py-2 pr-3">
                          {localized(person.section.name)} · {format.number(person.student.roll)}
                        </td>
                        <td className="w-1/3 border-l border-line py-2" />
                      </tr>
                    ) : null;
                  })}
                </tbody>
              </table>
            )}
          </Card>
        );
      })}
    </>
  );
}
