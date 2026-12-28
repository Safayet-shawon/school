'use client';

import { useTranslations } from 'next-intl';
import type { AttendanceTally } from '@/api/types';
import type { Column } from '@/design-system/components/data-table';
import { useFormat } from '@/i18n/use-format';
import { markable } from './status';

/** Four columns of counts. On a phone they are one line, so that a long list stays short. */
export function useTallyColumns<Row>(tallyOf: (row: Row) => AttendanceTally | null): Column<Row>[] {
  const t = useTranslations('Teaching');
  const format = useFormat();
  return [
    ...markable.map((key): Column<Row> => ({
      key,
      header: t(`status.${key}`),
      align: 'end',
      className: 'max-md:hidden lg:px-2 xl:px-4',
      cell: (row) => {
        const tally = tallyOf(row);
        return tally ? format.number(tally[key]) : '–';
      },
    })),
    {
      key: 'counts',
      header: t('reports.counts'),
      className: 'md:hidden',
      cell: (row) => {
        const tally = tallyOf(row);
        return tally
          ? markable
              .filter((key) => tally[key] > 0)
              .map((key) => `${t(`status.${key}`)} ${format.number(tally[key])}`)
              .join(' · ') || '–'
          : '–';
      },
    },
  ];
}
