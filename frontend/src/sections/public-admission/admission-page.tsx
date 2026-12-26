'use client';

import { CalendarX2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { PublicAdmission, PublicOffer, SeatState } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useDates } from '@/shared/forms/use-dates';
import { QueryView } from '@/shared/shell/query-view';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { useAdmissions } from './queries';

export const seatTones = { available: 'success', few: 'warning', full: 'neutral' } as const;
const stateTones = {
  open: 'success',
  upcoming: 'info',
  paused: 'warning',
  closed: 'neutral',
} as const;

/** The start of every admission: what is offered, until when, and what to have at hand. */
export function AdmissionPage({ institutionId }: { institutionId: string }) {
  const t = useTranslations('Apply');
  const common = useTranslations('Common');
  const query = useAdmissions(institutionId);
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={4} label={common('loading')} />
        </Card>
      }
    >
      {(admissions) =>
        admissions.length === 0 ? (
          <>
            <Text as="h1" variant="title">
              {t('title')}
            </Text>
            <Card className="mt-5">
              <StateMessage
                icon={CalendarX2}
                title={t('noneTitle')}
                description={t('noneBody')}
                action={<CheckLink />}
              />
            </Card>
          </>
        ) : (
          <div className="grid gap-12">
            {admissions.map((admission, index) => (
              <Admission key={admission.id} admission={admission} first={index === 0} />
            ))}
          </div>
        )
      }
    </QueryView>
  );
}

const CheckLink = () => {
  const t = useTranslations('Apply');
  return (
    <Button asChild variant="secondary" size="lg">
      <Link href="/admission/progress">{t('check')}</Link>
    </Button>
  );
};

export function useStateText() {
  const t = useTranslations('Apply');
  const dates = useDates();
  return ({ state, opensOn, closesOn }: PublicAdmission) =>
    t(`stateBody_${state}`, { date: dates.date(state === 'upcoming' ? opensOn : closesOn) });
}

function Admission({ admission, first }: { admission: PublicAdmission; first: boolean }) {
  const t = useTranslations('Apply');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const words = useRecordWords();
  const stateText = useStateText();
  const { id, state, documents, offers } = admission;
  return (
    <article>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Text as={first ? 'h1' : 'h2'} variant="title">
          {localized(admission.name)}
        </Text>
        <Badge tone={stateTones[state]}>{t(`state_${state}`)}</Badge>
      </div>
      <p className="mt-1.5 text-lead text-ink-secondary">{stateText(admission)}</p>
      <p className="mt-4 max-w-[65ch] text-lead whitespace-pre-line">
        {localized(admission.instructions)}
      </p>
      <div className="mt-6 flex flex-wrap gap-3 max-sm:grid">
        {state === 'open' ? (
          <Button asChild size="lg">
            <Link href={{ pathname: '/admission/apply', query: { for: id } }}>{t('start')}</Link>
          </Button>
        ) : null}
        {first ? <CheckLink /> : null}
      </div>
      <div className="mt-8 grid items-start gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <Card>
          <CardHeader title={t('haveReady')} />
          {documents.length === 0 ? (
            <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noDocuments')}</p>
          ) : (
            <ul className="mx-4 mb-3 divide-y divide-line border-t border-line md:mx-6">
              {documents.map(({ kind, required }) => (
                <li
                  key={kind}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"
                >
                  <span>{words.document(kind)}</span>
                  <span className="text-label text-ink-secondary">
                    {records(required ? 'required' : 'ifAny')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title={t('classes')} />
          <ul className="mx-4 mb-3 divide-y divide-line border-t border-line md:mx-6">
            {offers.map((offer) => (
              <Offer key={offer.class.id} offer={offer} />
            ))}
          </ul>
        </Card>
      </div>
    </article>
  );
}

/** Seats in a group are free as soon as one of its shifts has some. */
const best = (states: readonly SeatState[]): SeatState =>
  states.includes('available') ? 'available' : states.includes('few') ? 'few' : 'full';

function Offer({ offer }: { offer: PublicOffer }) {
  const t = useTranslations('Apply');
  const localized = useLocalized();
  // A class can have many combinations. One line for each group and shift says enough here.
  const lines = new Map<string, PublicOffer['choices']>();
  for (const item of offer.choices) {
    const key = `${item.group?.id ?? ''} ${item.shift.id}`;
    lines.set(key, [...(lines.get(key) ?? []), item]);
  }
  return (
    <li className="py-3">
      <p className="font-semibold">{localized(offer.class.name)}</p>
      <ul className="mt-1 grid gap-1">
        {[...lines].map(([key, items]) => {
          const { group, shift } = items[0]!;
          const seats = best(items.map((item) => item.seats));
          return (
            <li
              key={key}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 text-label"
            >
              <span className="text-ink-secondary">
                {group ? `${localized(group.name)}, ` : ''}
                {localized(shift.name)}
              </span>
              <Badge tone={seatTones[seats]}>{t(`seats_${seats}`)}</Badge>
            </li>
          );
        })}
      </ul>
    </li>
  );
}
