'use client';

import { CalendarDays } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AcademicReference } from '@/api/types';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { PageHeader } from '../kit/page-header';
import { RecordName, RecordsPanel } from '../kit/records-panel';
import { useDates } from '../kit/use-dates';
import { useYearFilter } from '../kit/use-year-filter';
import { WithReference } from '../kit/with-reference';
import { CategoryLabel, EventForm, useEventActions } from './event-parts';
import { eventCategories } from './event-rules';
import { MonthView } from './month-view';

export function CalendarPage() {
  const t = useTranslations('Admin.calendar');
  const [view, setView] = useState<'month' | 'list'>('month');
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('description')}
        action={
          <Segmented
            label={t('view')}
            value={view}
            onValueChange={setView}
            options={[
              { value: 'month', label: t('month') },
              { value: 'list', label: t('list') },
            ]}
          />
        }
      />
      <WithReference>
        {(reference) =>
          view === 'month' ? <MonthView reference={reference} /> : <List reference={reference} />
        }
      </WithReference>
    </>
  );
}

function List({ reference }: { reference: AcademicReference }) {
  const t = useTranslations('Admin.calendar');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const dates = useDates();
  const year = useYearFilter(reference);
  const actions = useEventActions();
  return (
    <>
      <RecordsPanel
        resource="events"
        title={t('title')}
        icon={CalendarDays}
        addLabel={t('add')}
        searchLabel={t('search')}
        empty={t('empty')}
        nameOf={(row) => localized(row.title)}
        initial={year.initial}
        mayAdd={year.isOpen}
        Form={EventForm}
        statuses={{
          initial: undefined,
          all: t('notCancelled'),
          options: ['scheduled', 'cancelled', 'archived'],
        }}
        extraActions={actions.items}
        filters={[
          year.filter,
          {
            key: 'category',
            label: words('category'),
            all: words('allCategories'),
            options: eventCategories.map((value) => ({ value, label: t(`cat_${value}`) })),
          },
        ]}
        columns={[
          {
            key: 'title',
            header: t('name'),
            role: 'lead',
            cell: (row) => (
              <RecordName name={localized(row.title)} code={row.cancelReason ?? row.details} />
            ),
          },
          {
            key: 'dates',
            header: words('dates'),
            cell: (row) => dates.range(row.startsOn, row.endsOn),
          },
          {
            key: 'category',
            header: words('category'),
            cell: (row) => <CategoryLabel category={row.category} />,
          },
        ]}
      />
      {actions.dialog}
    </>
  );
}
