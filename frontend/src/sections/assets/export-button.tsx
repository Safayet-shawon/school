'use client';

import { Download } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { assetsService as service } from '@/api/services/assets';
import type { AssetReportKind } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { csvOf, saveTextFile } from '@/shared/records/csv';

/** Saves what the filters show as a file. The API leaves out what this person may not see. */
export function ExportButton({ report, query = {} }: { report: AssetReportKind; query?: object }) {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const refusal = useRefusal('Assets.errors');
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
      onClick={() =>
        save.mutate(undefined, {
          onSuccess: ({ fileName, columns, rows }) => {
            saveTextFile(fileName, csvOf([columns.map(localized), ...rows]));
            toast.success(t('reports.saved', { name: t(`reports.names.${report}`) }));
          },
          onError: (error) => toast.error(refusal(error) ?? ''),
        })
      }
    >
      <Download aria-hidden />
      {t('common.export')}
      <span className="sr-only">: {t(`reports.names.${report}`)}</span>
    </Button>
  );
}
