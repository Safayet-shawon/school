'use client';

import { useTranslations } from 'next-intl';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { WithReference } from '@/shared/records/with-reference';
import { AvailabilityTab } from './availability-tab';
import { NeedsTab } from './needs-tab';
import { SettingsTab } from './settings-tab';
import { TemplatesTab } from './templates-tab';

export function PeriodsPage() {
  const t = useTranslations('Planning.periods');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <WithReference>
        {(reference, lookup) => (
          <PageTabs
            label={t('title')}
            tabs={[
              {
                value: 'templates',
                label: t('templates'),
                content: <TemplatesTab reference={reference} lookup={lookup} />,
              },
              {
                value: 'needs',
                label: t('needs'),
                content: <NeedsTab reference={reference} lookup={lookup} />,
              },
              {
                value: 'availability',
                label: t('availability'),
                content: <AvailabilityTab lookup={lookup} />,
              },
              { value: 'settings', label: t('settings'), content: <SettingsTab /> },
            ]}
          />
        )}
      </WithReference>
    </>
  );
}
