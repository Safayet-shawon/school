'use client';

import { ReceiptText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, CardHeader } from '@/design-system/components/card';

/**
 * The place for the fee summary, which Phase 08 fills. Until then it says that there is nothing
 * to read yet. It asks no API, knows no amount and links to no page.
 *
 * Phase 08 replaces the body with the answer of GET /me/fees or
 * GET /me/children/{studentId}/fees and links to the page of fees.
 * See docs/PHASE_LOG.md.
 */
export function FeeSlot() {
  const t = useTranslations('Portal.fees');
  return (
    <Card aria-labelledby="fees-title" data-slot="fee-summary">
      <CardHeader title={t('title')} titleId="fees-title" />
      <div className="flex items-start gap-3 border-t border-line px-4 py-4 md:px-6">
        <ReceiptText className="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden />
        <div>
          <p className="font-semibold">{t('notYet')}</p>
          <p className="text-label text-ink-secondary">{t('notYetBody')}</p>
        </div>
      </div>
    </Card>
  );
}
