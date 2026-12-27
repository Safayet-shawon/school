'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { toProblem } from '@/api/problem';
import { dashboardService } from '@/api/services/dashboard';
import type { ShiftFilter } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { saveTextFile } from '@/shared/records/csv';
import { attendanceCsv } from './attendance-csv';
import { useQueryKeys } from '@/platform/workspace-context';

export function useAttendanceDownload() {
  const t = useTranslations('Dashboard.attendance');
  const problems = useTranslations('Problems');
  const locale = useLocale();
  const client = useQueryClient();
  const keys = useQueryKeys();
  return useMutation({
    mutationFn: (shift: ShiftFilter) =>
      client.fetchQuery({
        queryKey: keys.dashboard.attendance(shift),
        queryFn: ({ signal }) => dashboardService.attendance(shift, signal),
      }),
    onSuccess: (report, shift) => {
      const headers = {
        group: t('date'),
        present: t('present'),
        enrolled: t('enrolled'),
        rate: t('rate'),
      };
      saveTextFile(
        `attendance-${shift}-${report.days.at(-1)?.date ?? 'empty'}.csv`,
        attendanceCsv(report, headers, locale),
      );
      toast.success(t('downloaded'));
    },
    onError: (error) => toast.error(problems(toProblem(error).code)),
  });
}
