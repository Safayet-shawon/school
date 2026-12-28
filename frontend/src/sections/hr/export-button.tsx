'use client';

import { Download } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { staffService as service } from '@/api/services/staff';
import type { HrExportInput } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { csvOf, saveTextFile } from '@/shared/records/csv';

/** Saves what the filters show as a file. Every list needs the permission of its own page. */
export function ExportButton({
  report,
  query,
}: {
  report: HrExportInput['report'];
  query: object;
}) {
  const t = useTranslations('Hr.common');
  const localized = useLocalized();
  const refusal = useRefusal('Hr.errors');
  const filters = Object.fromEntries(
    Object.entries(query)
      .filter(([key, value]) => key !== 'page' && key !== 'pageSize' && value !== undefined)
      .map(([key, value]) => [key, String(value)]),
  );
  const save = useChange(() => service.exportReport({ report, filters }));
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
      {t('export')}
    </Button>
  );
}
