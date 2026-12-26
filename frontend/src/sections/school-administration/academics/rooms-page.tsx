'use client';

import { DoorOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/design-system/components/badge';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useDigits, useFormat } from '@/i18n/use-format';
import { PageHeader } from '../kit/page-header';
import { RecordName, RecordsPanel } from '../kit/records-panel';
import { WithReference } from '../kit/with-reference';
import { roomCategories } from './room-rules';

const RoomForm = whenOpened(() => import('./room-form').then((module) => module.RoomForm));

const tones = { available: 'success', reserved: 'info', maintenance: 'warning' } as const;

export function RoomsPage() {
  const t = useTranslations('Admin.rooms');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const digits = useDigits();
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <WithReference>
        {(_, lookup) => {
          const campuses = lookup.options('campuses');
          return (
            <RecordsPanel
              resource="rooms"
              title={t('title')}
              icon={DoorOpen}
              addLabel={t('add')}
              searchLabel={t('search')}
              empty={t('empty')}
              nameOf={(row) => digits(localized(row.name))}
              Form={RoomForm}
              filters={[
                {
                  key: 'category',
                  label: words('category'),
                  all: words('allCategories'),
                  options: roomCategories.map((value) => ({ value, label: t(`cat_${value}`) })),
                },
                ...(campuses.length > 1
                  ? [
                      {
                        key: 'campusId',
                        label: t('place'),
                        all: words('allCampuses'),
                        options: campuses,
                      },
                    ]
                  : []),
              ]}
              columns={[
                {
                  key: 'name',
                  header: t('name'),
                  role: 'lead',
                  cell: (row) => (
                    <RecordName
                      name={digits(localized(row.name))}
                      code={t(`cat_${row.category}`)}
                    />
                  ),
                },
                {
                  key: 'place',
                  header: t('place'),
                  cell: (row) => (
                    <>
                      {row.building}
                      {row.floor ? `, ${t('floor')} ${digits(row.floor)}` : ''}
                      {campuses.length > 1 ? (
                        <span className="block text-label text-ink-muted">
                          {lookup.name(row.campusId)}
                        </span>
                      ) : null}
                    </>
                  ),
                },
                {
                  key: 'capacity',
                  header: words('capacity'),
                  align: 'end',
                  cell: (row) => format.number(row.capacity),
                },
                {
                  key: 'uses',
                  header: words('usedBy'),
                  cell: (row) => words('usesCount', { count: row.dependents }),
                },
                {
                  key: 'availability',
                  header: t('availability'),
                  cell: (row) => (
                    <Badge tone={tones[row.availability]}>{t(row.availability)}</Badge>
                  ),
                },
              ]}
            />
          );
        }}
      </WithReference>
    </>
  );
}
