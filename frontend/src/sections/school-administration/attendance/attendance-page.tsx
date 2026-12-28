'use client';

import { useTranslations } from 'next-intl';
import { RegistersTab } from '@/shared/attendance/registers-tab';
import { ReportsTab } from '@/shared/attendance/reports-tab';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { WithReference } from '@/shared/records/with-reference';
import { DayTab } from './day-tab';

/** The whole school's attendance, counted from the registers and from nothing else. */
export function AttendancePage() {
  const t = useTranslations('Teaching.office');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <WithReference>
        {(reference, lookup) => {
          const props = {
            courses: lookup.options('sections').map(({ value, label }) => ({
              value,
              label,
              sectionId: value,
            })),
            today: reference.today,
            base: '/admin/attendance',
          } as const;
          return (
            <PageTabs
              label={t('title')}
              tabs={[
                { value: 'day', label: t('day'), content: <DayTab today={reference.today} /> },
                { value: 'reports', label: t('reports'), content: <ReportsTab {...props} /> },
                {
                  value: 'registers',
                  label: t('registers'),
                  content: <RegistersTab {...props} />,
                },
              ]}
            />
          );
        }}
      </WithReference>
    </>
  );
}
