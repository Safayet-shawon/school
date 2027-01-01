'use client';

import { useQuery } from '@tanstack/react-query';
import { MailOpen, Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { aiService } from '@/api/services/ai';
import type { AiPublishedReport } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Field } from '@/design-system/components/field';
import { Select } from '@/design-system/components/select';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useQueryKeys } from '@/platform/workspace-context';
import { useDates } from '@/shared/forms/use-dates';
import { useWho } from '@/shared/portal/who';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { ReportSheet } from './sheet';

/** Reports a teacher wrote, checked and published about this one child. Only to read. */
export function PublishedReportsPage() {
  const t = useTranslations('Ai.family');
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const { studentId } = useWho();
  const query = useQuery({
    queryKey: keys.own.childAiReports(studentId),
    queryFn: ({ signal }) => aiService.published(studentId, signal),
  });
  return (
    <>
      <div className="print:hidden">
        <PageHeader title={t('title')} description={t('about')} />
      </div>
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {(reports) =>
          reports.length === 0 ? (
            <Card>
              <StateMessage icon={MailOpen} title={t('none')} description={t('noneBody')} />
            </Card>
          ) : (
            <Reports reports={reports} />
          )
        }
      </QueryView>
    </>
  );
}

function Reports({ reports }: { reports: readonly AiPublishedReport[] }) {
  const t = useTranslations('Ai.family');
  const localized = useLocalized();
  const dates = useDates();
  const moment = useMoment();
  const [chosen, setChosen] = useState(reports[0]!.id);
  const report = reports.find(({ id }) => id === chosen) ?? reports[0]!;
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 print:hidden">
        {reports.length > 1 ? (
          <Field label={t('choose')} className="w-full sm:w-72">
            <Select
              options={reports.map(({ id, from, to }) => ({
                value: id,
                label: dates.range(from, to),
              }))}
              value={report.id}
              onValueChange={setChosen}
            />
          </Field>
        ) : null}
        <p className="text-label text-ink-secondary">
          {t('from', { name: localized(report.by), when: moment(report.publishedAt) })}
        </p>
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer aria-hidden />
          {t('print')}
        </Button>
      </div>
      <ReportSheet report={{ ...report, name: null }} />
    </>
  );
}
