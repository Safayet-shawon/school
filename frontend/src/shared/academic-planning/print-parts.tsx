'use client';

import { Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/design-system/components/button';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { useDates } from '@/shared/forms/use-dates';

export function PrintButton() {
  const t = useTranslations('Planning.routines');
  return (
    <Button variant="secondary" onClick={() => window.print()}>
      <Printer aria-hidden />
      {t('print')}
    </Button>
  );
}

/** The head of the printed page: whose school, which routine, for when. Not shown on screen. */
export function PrintHead({
  title,
  facts,
  today,
}: {
  title: string;
  facts: readonly ReactNode[];
  today: string;
}) {
  const t = useTranslations('Planning.routines');
  const localized = useLocalized();
  const dates = useDates();
  const { institution } = useWorkspace();
  return (
    <div aria-hidden className="mb-3 hidden border-b-2 border-signature pb-2 print:block">
      <div className="flex items-end justify-between gap-6">
        <div>
          <p className="text-heading font-semibold text-signature">{localized(institution.name)}</p>
          <p className="text-caption text-ink-muted">{localized(institution.address)}</p>
        </div>
        <p className="text-caption text-ink-muted">{t('printedOn', { date: dates.date(today) })}</p>
      </div>
      <p className="mt-2 text-title font-semibold">{title}</p>
      <p className="text-label text-ink-secondary">
        {facts.filter(Boolean).map((fact, index) => (
          <span key={index}>
            {index > 0 ? ' · ' : ''}
            {fact}
          </span>
        ))}
      </p>
    </div>
  );
}
