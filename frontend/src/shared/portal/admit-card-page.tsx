'use client';

import { useTranslations } from 'next-intl';
import type { OwnAdmitCard } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { PrintButton } from '../academic-planning/print-parts';
import { useDates } from '../forms/use-dates';
import { QueryView } from '../shell/query-view';
import { useSeatText } from './exam-parts';
import { BackLink, CardSkeleton, WithDay } from './parts';
import { useOwnAdmitCard } from './queries';
import { useWho } from './who';

/** The card the examination office issued. The API refuses it when it may not be shown. */
export function AdmitCardPage({ examId }: { examId: string }) {
  const t = useTranslations('Portal.exams');
  const { base } = useWho();
  const query = useOwnAdmitCard(examId);
  return (
    <>
      <BackLink href={`${base}/exams`}>{t('back')}</BackLink>
      <QueryView page query={query} loading={<CardSkeleton rows={6} />}>
        {(card) => (
          <>
            <div className="mb-4 flex max-w-3xl flex-wrap items-end justify-between gap-3 print:hidden">
              <div>
                <h1 className="text-title font-semibold">{t('cardTitle')}</h1>
                <p className="text-ink-secondary">{t('cardAbout')}</p>
              </div>
              <PrintButton />
            </div>
            <WithDay>{({ date }) => <Paper card={card} today={date} />}</WithDay>
          </>
        )}
      </QueryView>
    </>
  );
}

function Paper({ card, today }: { card: OwnAdmitCard; today: string }) {
  const t = useTranslations('Portal.exams');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const seat = useSeatText();
  const { institution } = useWorkspace();
  return (
    <Card className="max-w-3xl break-inside-avoid p-4 sm:p-6 print:border-line-strong print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b-2 border-signature pb-3">
        <div>
          <p className="text-heading font-semibold text-signature">{localized(institution.name)}</p>
          <p className="text-caption text-ink-muted">{localized(institution.address)}</p>
        </div>
        <p className="sm:text-right">
          <span className="block font-semibold">{t('cardTitle')}</span>
          <span className="block text-label tabular-nums">{card.number}</span>
        </p>
      </div>
      <p className="mt-4 font-semibold">{localized(card.exam)}</p>
      <h2 className="mt-1 text-title font-semibold">{localized(card.studentName)}</h2>
      <p className="text-label text-ink-secondary">
        {localized(card.section)} · {t('roll', { roll: format.number(card.roll) })} ·{' '}
        {card.institutionalId}
      </p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {card.sessions.map((row) => (
          <li
            key={row.sessionId}
            className="grid gap-x-4 gap-y-0.5 py-2.5 text-label sm:grid-cols-[1fr_1.2fr_1.4fr] print:grid-cols-[1fr_1.2fr_1.4fr]"
          >
            <span className="font-semibold">{localized(row.subject.name)}</span>
            <span>
              {dates.date(row.date)}, {dates.hours(row.startsAt, row.endsAt)}
            </span>
            <span className="text-ink-secondary">{seat(row)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-label">{t('bring')}</p>
      <div className="mt-8 flex flex-wrap items-end justify-between gap-6 text-caption">
        <span>
          {t('issued', {
            number: format.number(card.issue),
            date: format.dateTime(new Date(card.issuedAt), 'date'),
          })}
          <span className="hidden print:block">{t('printedOn', { date: dates.date(today) })}</span>
        </span>
        <span className="hidden w-44 border-t border-ink pt-1 text-center print:block">
          {t('signature')}
        </span>
      </div>
    </Card>
  );
}
