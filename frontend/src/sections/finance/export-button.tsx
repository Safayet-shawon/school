'use client';

import { Download } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { financeService as service } from '@/api/services/finance';
import type { FinanceExportInput } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { csvOf, saveTextFile } from '@/shared/records/csv';

/** Saves what the filters show as a file. The API writes down who took it. */
export function ExportButton({
  report,
  query,
  label,
}: {
  report: FinanceExportInput['report'];
  query: object;
  label?: string;
}) {
  const t = useTranslations('Finance.common');
  const localized = useLocalized();
  const refusal = useRefusal('Finance.errors');
  const can = useCan();
  const filters = Object.fromEntries(
    Object.entries(query)
      .filter(([key, value]) => key !== 'page' && key !== 'pageSize' && value !== undefined)
      .map(([key, value]) => [key, String(value)]),
  );
  const save = useChange(() => service.exportReport({ report, filters }));
  if (!can('finance.export')) return null;
  return (
    <Button
      variant="secondary"
      loading={save.isPending}
      className="print:hidden"
      onClick={() =>
        save.mutate(undefined, {
          onSuccess: ({ fileName, columns, rows }) =>
            saveTextFile(fileName, csvOf([columns.map(localized), ...rows])),
          onError: (error) => toast.error(refusal(error) ?? ''),
        })
      }
    >
      <Download aria-hidden />
      {label ?? t('export')}
    </Button>
  );
}
