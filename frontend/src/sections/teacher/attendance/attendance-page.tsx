'use client';

import { CircleCheck, ClipboardList } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useRegisters } from '@/shared/attendance/queries';
import { RegisterRows } from '@/shared/attendance/register-list';
import { PageHeader } from '@/shared/records/page-header';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { missingRegisters, registersOf } from './views';

/** Today's registers first, then those of earlier days that nobody has submitted. */
export function AttendancePage() {
  const t = useTranslations('Teaching.attendance');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <WithReference>
        {(reference) => (
          <div className="grid grid-cols-1 gap-4">
            <Today today={reference.today} />
            <Missing today={reference.today} />
          </div>
        )}
      </WithReference>
    </>
  );
}

function Today({ today }: { today: string }) {
  const t = useTranslations('Teaching.attendance');
  const common = useTranslations('Common');
  const query = useRegisters(registersOf(today));
  return (
    <Card aria-labelledby="registers-today">
      <CardHeader title={t('today')} titleId="registers-today" />
      <div className="border-t border-line">
        <QueryView query={query} loading={<SkeletonRows rows={3} label={common('loading')} />}>
          {({ items }) =>
            items.length === 0 ? (
              <StateMessage
                icon={ClipboardList}
                title={t('noneToday')}
                description={t('noneTodayBody')}
              />
            ) : (
              <RegisterRows registers={items} base="/teacher/attendance" />
            )
          }
        </QueryView>
      </div>
    </Card>
  );
}

function Missing({ today }: { today: string }) {
  const t = useTranslations('Teaching.attendance');
  const common = useTranslations('Common');
  const query = useRegisters(missingRegisters(today));
  return (
    <Card aria-labelledby="registers-missing">
      <CardHeader title={t('missing')} titleId="registers-missing" description={t('missingBody')} />
      <div className="border-t border-line">
        <QueryView query={query} loading={<SkeletonRows rows={2} label={common('loading')} />}>
          {({ items }) =>
            items.length === 0 ? (
              <p className="flex items-center gap-3 px-4 py-5 text-ink-secondary md:px-6">
                <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
                {t('noneMissing')}
              </p>
            ) : (
              <RegisterRows registers={items} base="/teacher/attendance" />
            )
          }
        </QueryView>
      </div>
    </Card>
  );
}
