'use client';

import { MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { PageHeader } from '../kit/page-header';
import { RecordName, RecordsPanel } from '../kit/records-panel';

const CampusForm = whenOpened(() => import('./campus-form').then((module) => module.CampusForm));

export function CampusesPage() {
  const t = useTranslations('Admin.campuses');
  const localized = useLocalized();
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <RecordsPanel
        resource="campuses"
        title={t('title')}
        icon={MapPin}
        addLabel={t('add')}
        searchLabel={t('search')}
        empty={t('empty')}
        nameOf={(row) => localized(row.name)}
        Form={CampusForm}
        columns={[
          {
            key: 'name',
            header: t('name'),
            role: 'lead',
            cell: (row) => <RecordName name={localized(row.name)} code={row.code} />,
          },
          { key: 'address', header: t('address'), cell: (row) => localized(row.address) },
        ]}
      />
    </>
  );
}
