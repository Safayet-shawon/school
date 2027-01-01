'use client';

import { useTranslations } from 'next-intl';
import { Card } from '@/design-system/components/card';
import { PageHeader } from '@/shared/records/page-header';
import { ExportButton } from './export-button';

const reports = [
  'register',
  'custody',
  'maintenance',
  'verification',
  'disposals',
  'history',
] as const;

export function ReportsPage() {
  const t = useTranslations('Assets.reports');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <Card>
        <ul className="divide-y divide-line">
          {reports.map((report) => (
            <li
              key={report}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 md:px-6"
            >
              <div className="min-w-0 flex-1 basis-64">
                <h2 className="font-semibold">{t(`names.${report}`)}</h2>
                <p className="text-label text-ink-secondary">{t(`bodies.${report}`)}</p>
              </div>
              <ExportButton report={report} />
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
