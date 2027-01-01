'use client';

import { useTranslations } from 'next-intl';
import type { AiFigure, AiReportSection, LocalizedText } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { useDates } from '@/shared/forms/use-dates';
import { Figures } from '../parts';

export interface SheetReport {
  title: LocalizedText;
  name: LocalizedText | null;
  from: string;
  to: string;
  sections: readonly AiReportSection[];
  figures: readonly AiFigure[];
}

/** One report as its reader sees it, on the screen and on paper. Every text is shown as text. */
export function ReportSheet({ report, label }: { report: SheetReport; label?: string }) {
  const t = useTranslations('Ai.reportPart');
  const localized = useLocalized();
  const dates = useDates();
  const { institution } = useWorkspace();
  return (
    <Card className="tall-sheet mx-auto max-w-[210mm] p-5 md:p-10 print:max-w-none print:border-0 print:p-0 print:shadow-none">
      <header className="mb-5 border-b-2 border-signature pb-3">
        <p className="text-heading font-semibold text-signature">{localized(institution.name)}</p>
        <p className="text-label text-ink-secondary">{localized(institution.address)}</p>
        <h2 className="mt-3 text-title font-semibold">{localized(report.title)}</h2>
        <p>
          {report.name ? `${localized(report.name)} · ` : ''}
          {dates.range(report.from, report.to)}
        </p>
        {label ? <p className="mt-1 text-label font-semibold text-danger">{label}</p> : null}
      </header>
      <Figures figures={report.figures} />
      <div className="mt-5 grid gap-4">
        {report.sections
          .filter(({ text }) => text.en || text.bn)
          .map(({ key, text }) => (
            <section key={key} className="break-inside-avoid">
              <h3 className="font-semibold">{t(key)}</h3>
              <p className="max-w-[70ch] break-words whitespace-pre-line">{localized(text)}</p>
            </section>
          ))}
      </div>
    </Card>
  );
}
