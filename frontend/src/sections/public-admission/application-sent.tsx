'use client';

import { CircleCheck, Copy, Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import type { ApplicationReceipt } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { Text } from '@/design-system/components/typography';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';

/** The reference is the only way back to the application, so it is the largest thing here. */
export function ApplicationSent({
  receipt,
  onAnother,
}: {
  receipt: ApplicationReceipt;
  onAnother: () => void;
}) {
  const t = useTranslations('Apply');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const format = useFormat();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <div className="flex items-start gap-3">
        <CircleCheck className="mt-1 size-7 shrink-0 text-success" aria-hidden />
        <div>
          <Text as="h1" variant="title" ref={heading} tabIndex={-1} className="outline-none">
            {t('sentTitle')}
          </Text>
          <p className="mt-1 max-w-[60ch] text-lead text-ink-secondary">{t('sentBody')}</p>
        </div>
      </div>
      <Card className="mt-5 px-4 py-6 text-center md:px-6">
        <p className="text-label font-semibold text-ink-secondary">{t('yourReference')}</p>
        <p className="mt-1 text-figure font-semibold tabular-nums select-all sm:text-display">
          {receipt.reference}
        </p>
        <p className="mt-2 text-ink-secondary">
          {localized(receipt.class.name)}, {localized(receipt.year.name)}
          <span className="block text-label">
            {t('sentOn', { date: format.dateTime(new Date(receipt.submittedAt), 'date') })}
          </span>
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3 max-sm:grid print:hidden">
          <Button
            size="lg"
            onClick={() =>
              void navigator.clipboard
                ?.writeText(receipt.reference)
                .then(() => toast.success(t('copied')))
            }
          >
            <Copy aria-hidden />
            {t('copy')}
          </Button>
          <Button size="lg" variant="secondary" onClick={() => window.print()}>
            <Printer aria-hidden />
            {records('print')}
          </Button>
        </div>
      </Card>
      <section className="mt-8">
        <h2 className="text-heading font-semibold">{t('whatNext')}</h2>
        <ol className="mt-3 grid gap-3">
          {(['next_1', 'next_2', 'next_3'] as const).map((key, index) => (
            <li key={key} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-label font-semibold text-primary">
                {format.number(index + 1)}
              </span>
              <span className="pt-0.5">{t(key)}</span>
            </li>
          ))}
        </ol>
      </section>
      <div className="mt-7 flex flex-wrap gap-3 max-sm:grid print:hidden">
        <Button asChild variant="secondary" size="lg">
          <Link href="/admission/progress">{t('check')}</Link>
        </Button>
        <Button variant="ghost" size="lg" onClick={onAnother}>
          {t('another')}
        </Button>
      </div>
    </>
  );
}
