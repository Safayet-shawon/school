'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { promotionsService } from '@/api/services/students';
import type { Promotion } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { usePlaceText } from '@/shared/student-records/use-place-text';
import { Facts } from '../kit/facts';
import { StatusBadge } from '../kit/status-badge';
import { useMoment } from '../kit/use-moment';
import { Draft } from './promotion-draft';
import { useCountWords } from './use-count-words';

export function PromotionPage({ promotionId }: { promotionId: string }) {
  const t = useTranslations('Students.promotion');
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.admin.promotion(promotionId),
    queryFn: ({ signal }) => promotionsService.get(promotionId, signal),
  });
  return (
    <>
      <Link
        href="/admin/promotions"
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('all')}
      </Link>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(promotion) => (
          <>
            <Header promotion={promotion} />
            {promotion.status === 'draft' ? (
              // A saved draft starts again from what was saved.
              <Draft key={promotion.version} promotion={promotion} />
            ) : (
              <Outcome promotion={promotion} />
            )}
          </>
        )}
      </QueryView>
    </>
  );
}

function Header({ promotion }: { promotion: Promotion }) {
  const t = useTranslations('Students.promotion');
  const localized = useLocalized();
  const moment = useMoment();
  const counted = useCountWords();
  return (
    <header className="mb-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-title font-semibold">
          {t('yearsNamed', {
            from: localized(promotion.fromYear.name),
            to: localized(promotion.toYear.name),
          })}
        </h1>
        <StatusBadge status={promotion.status} />
      </div>
      <p className="text-ink-secondary">{counted(promotion.counts)}</p>
      <p className="text-label text-ink-muted">
        {t('prepared')}:{' '}
        {t('whoWhen', {
          name: localized(promotion.createdBy),
          when: moment(promotion.createdAt),
        })}
      </p>
    </header>
  );
}

/** What a finished promotion did, read from the enrollments it made. */
function Outcome({ promotion }: { promotion: Promotion }) {
  const t = useTranslations('Students.promotion');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const place = usePlaceText();
  const { closedBy, closedAt, reason } = promotion;
  return (
    <div className="grid gap-4">
      {closedBy && closedAt ? (
        <Card className="max-w-3xl">
          <div className="px-4 py-3 md:px-6">
            <Facts
              items={[
                [t('closed'), t('whoWhen', { name: localized(closedBy), when: moment(closedAt) })],
                ...(reason ? ([[words('reason'), reason]] as const) : []),
              ]}
            />
          </div>
        </Card>
      ) : null}
      <Card>
        <CardHeader
          title={t('students')}
          description={t(promotion.status === 'confirmed' ? 'result' : 'resultCancelled')}
        />
        <DataTable
          caption={t('students')}
          className="border-t border-line"
          rows={promotion.lines}
          getKey={(line) => line.studentId}
          columns={[
            {
              key: 'student',
              header: t('student'),
              role: 'lead',
              cell: (line) => (
                <div>
                  <Link
                    href={`/admin/students/${line.studentId}?tab=enrollment`}
                    className="font-semibold hover:text-primary hover:underline"
                  >
                    {localized(line.name)}
                  </Link>
                  <span className="block text-label text-ink-muted">{line.institutionalId}</span>
                </div>
              ),
            },
            {
              key: 'from',
              header: t('from'),
              cell: (line) =>
                line.from && line.fromRoll !== null
                  ? `${place.class(line.from)}, ${t('rollNow', { roll: format.number(line.fromRoll) })}`
                  : '–',
            },
            {
              key: 'decision',
              header: t('decision'),
              cell: (line) => (
                <div>
                  {t(`decision_${line.decision}`)}
                  {line.note ? (
                    <span className="block text-label text-ink-muted">{line.note}</span>
                  ) : null}
                </div>
              ),
            },
            {
              key: 'to',
              header: t('to'),
              cell: (line) =>
                line.decision === 'complete'
                  ? t('left')
                  : line.to && line.roll !== null
                    ? `${place.class(line.to)}, ${t('rollNow', { roll: format.number(line.roll) })}`
                    : '–',
            },
          ]}
        />
      </Card>
    </div>
  );
}
