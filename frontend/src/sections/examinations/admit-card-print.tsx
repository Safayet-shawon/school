'use client';

import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AdmitCardEntry, AdmitCardList } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { Select } from '@/design-system/components/select';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { PrintButton } from '@/shared/academic-planning/print-parts';
import { useDates } from '@/shared/forms/use-dates';

/** Two cards fit on a page. A card says nothing about clearance: it is none of a gate's business. */
export function AdmitCardPrint({
  list,
  today,
  onClose,
}: {
  list: AdmitCardList;
  today: string;
  onClose: () => void;
}) {
  const t = useTranslations('Examinations.cards');
  const localized = useLocalized();
  const [only, setOnly] = useState('*');
  // A card that names old days would send somebody to the wrong day.
  const current = list.items.filter((row) => row.card && !row.outdated && row.blocked === null);
  const left = list.items.length - current.length;
  const shown = current.filter(({ student }) => only === '*' || student.id === only);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="ghost" onClick={onClose}>
          <ArrowLeft aria-hidden />
          {t('closePrint')}
        </Button>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <Select
            aria-label={t('student')}
            value={only}
            onValueChange={setOnly}
            options={[
              { value: '*', label: t('everybody') },
              ...current.map(({ student }) => ({
                value: student.id,
                label: localized(student.name),
              })),
            ]}
            className="sm:w-72"
          />
          <PrintButton />
        </div>
      </div>
      {left > 0 ? (
        <Alert tone="warning" title={t('leftOut', { count: left })} className="mb-4 print:hidden">
          {t('leftOutBody')}
        </Alert>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-2 print:block">
        {shown.map((row) => (
          <PaperCard key={row.student.id} row={row} list={list} today={today} />
        ))}
      </div>
    </>
  );
}

function PaperCard({
  row,
  list,
  today,
}: {
  row: AdmitCardEntry;
  list: AdmitCardList;
  today: string;
}) {
  const t = useTranslations('Examinations.cards');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const { institution } = useWorkspace();
  const own = list.sessions.filter(({ sessionId }) => row.sessions.includes(sessionId));
  return (
    <Card className="break-inside-avoid p-5 print:mb-6 print:border-line-strong print:shadow-none">
      <div className="flex items-start justify-between gap-4 border-b-2 border-signature pb-2">
        <div>
          <p className="text-heading font-semibold text-signature">{localized(institution.name)}</p>
          <p className="text-caption text-ink-muted">{localized(institution.address)}</p>
        </div>
        <p className="text-right">
          <span className="block font-semibold">{t('cardTitle')}</span>
          <span className="block text-label tabular-nums">{row.card?.number}</span>
        </p>
      </div>
      <p className="mt-3 font-semibold">{localized(list.exam.name)}</p>
      <p className="mt-1 text-title font-semibold">{localized(row.student.name)}</p>
      <p className="text-label text-ink-secondary">
        {localized(row.section.name)} · {t('roll', { roll: format.number(row.student.roll) })} ·{' '}
        {row.student.institutionalId}
      </p>
      <table className="mt-3 w-full border-collapse text-left text-caption">
        <caption className="sr-only">{t('sittings')}</caption>
        <thead>
          <tr className="border-b border-line-strong">
            {(['date', 'time', 'subject', 'room'] as const).map((key) => (
              <th key={key} scope="col" className="py-1 pr-2 font-semibold">
                {t(`column.${key}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {own.map((item) => (
            <tr key={item.sessionId} className="border-b border-line">
              <td className="py-1 pr-2">{dates.date(item.date)}</td>
              <td className="py-1 pr-2">{dates.hours(item.startsAt, item.endsAt)}</td>
              <th scope="row" className="py-1 pr-2 font-semibold">
                {localized(item.subject.name)}
              </th>
              <td className="py-1">{item.rooms.map(({ name }) => localized(name)).join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-caption text-ink-secondary">{t('bring')}</p>
      <div className="mt-10 flex justify-between gap-6 text-caption">
        <span>{t('printedOn', { date: dates.date(today) })}</span>
        <span className="w-40 border-t border-ink pt-1 text-center">{t('signature')}</span>
      </div>
    </Card>
  );
}
