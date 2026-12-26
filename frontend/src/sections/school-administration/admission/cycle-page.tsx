'use client';

import { ArrowLeft, SearchX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { QueryView } from '@/shared/shell/query-view';
import { PageHeader } from '../kit/page-header';
import { StatusBadge } from '../kit/status-badge';
import { WithReference } from '../kit/with-reference';
import { CycleActions } from './cycle-actions';
import { CycleForm } from './cycle-form';
import { useCycles } from './queries';

export function CyclePage({ cycleId }: { cycleId: string | null }) {
  const t = useTranslations('Admission.settings');
  const common = useTranslations('Common');
  const problems = useTranslations('Problems');
  const localized = useLocalized();
  const query = useCycles();
  return (
    <div className="max-w-4xl">
      <Link
        href="/admin/admission/settings"
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('back')}
      </Link>
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {({ items }) => {
          const cycle = items.find((item) => item.id === cycleId) ?? null;
          if (cycleId && !cycle) {
            return (
              <Card>
                <StateMessage icon={SearchX} title={problems('not_found')} />
              </Card>
            );
          }
          return (
            <>
              <PageHeader
                title={
                  cycle ? (
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {localized(cycle.name)}
                      <StatusBadge status={cycle.status} />
                    </span>
                  ) : (
                    t('newTitle')
                  )
                }
                description={cycle ? undefined : t('newBody')}
                action={cycle ? <CycleActions cycle={cycle} editing /> : null}
              />
              <WithReference>
                {(reference, lookup) => (
                  <CycleForm
                    key={cycle?.version ?? 0}
                    cycle={cycle}
                    reference={reference}
                    lookup={lookup}
                  />
                )}
              </WithReference>
            </>
          );
        }}
      </QueryView>
    </div>
  );
}
