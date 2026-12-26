'use client';

import { CalendarRange, Layers, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AcademicYear } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useCan } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { yearsView, termsView } from '../kit/first-view';
import { PageHeader } from '../kit/page-header';
import { useRecords } from '../kit/queries';
import { RecordName, RecordsPanel, useRecordForm } from '../kit/records-panel';
import { StatusBadge } from '../kit/status-badge';
import { useDates } from '../kit/use-dates';
import { WithReference } from '../kit/with-reference';
import { YearActions } from './year-actions';
import { YearTimeline } from './year-timeline';

const YearForm = whenOpened(() => import('./year-form').then((module) => module.YearForm));
const TermForm = whenOpened(() => import('./term-form').then((module) => module.TermForm));
const SessionForm = whenOpened(() => import('./session-form').then((module) => module.SessionForm));

export function YearsPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.years');
  const common = useTranslations('Common');
  const mayManage = useCan()('academics.manage');
  const years = useRecords('years', yearsView);
  const form = useRecordForm<'years'>();
  const [chosen, setChosen] = useState<string | null>(null);

  return (
    <>
      <PageHeader
        title={nav('nav_years')}
        description={t('description')}
        action={
          mayManage ? (
            <Button onClick={() => form.show(null)} className="max-sm:w-full">
              <Plus aria-hidden />
              {t('add')}
            </Button>
          ) : null
        }
      />
      <QueryView
        query={years}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {({ items }) => {
          const year =
            items.find((item) => item.id === chosen) ??
            items.find((item) => item.status === 'active') ??
            items[0];
          return year ? (
            <div className="grid items-start gap-4 xl:grid-cols-[17rem_minmax(0,1fr)]">
              <YearList years={items} current={year.id} onChoose={setChosen} />
              <YearDetails key={year.id} year={year} onEdit={() => form.show(year)} />
            </div>
          ) : (
            <Card>
              <StateMessage icon={CalendarRange} title={t('empty')} description={t('emptyBody')} />
            </Card>
          );
        }}
      </QueryView>
      <YearForm key={form.key} {...form.props} filters={{}} />
    </>
  );
}

function YearList({
  years,
  current,
  onChoose,
}: {
  years: readonly AcademicYear[];
  current: string;
  onChoose: (id: string) => void;
}) {
  const t = useTranslations('Admin.years');
  const localized = useLocalized();
  const dates = useDates();
  return (
    <ul
      aria-label={t('list')}
      className="flex gap-2 max-xl:-mx-4 max-xl:snap-x max-xl:overflow-x-auto max-xl:px-4 max-xl:py-1 md:max-xl:-mx-6 md:max-xl:px-6 xl:flex-col"
    >
      {years.map((year) => (
        <li key={year.id} className="shrink-0 snap-start max-xl:w-60">
          <button
            type="button"
            aria-pressed={year.id === current}
            onClick={() => onChoose(year.id)}
            className="grid w-full gap-1.5 rounded-card border border-line bg-surface px-4 py-3.5 text-left transition-colors hover:border-line-strong aria-pressed:border-primary aria-pressed:shadow-[inset_0_0_0_1px_var(--primary)]"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-lead font-semibold">{localized(year.name)}</span>
              <StatusBadge status={year.status} />
            </span>
            <span className="text-label text-ink-muted">
              {dates.range(year.startsOn, year.endsOn)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function YearDetails({ year, onEdit }: { year: AcademicYear; onEdit: () => void }) {
  const t = useTranslations('Admin');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const terms = useRecords('terms', termsView(year.id));
  const open = () => !year.locked;
  return (
    <div className="grid min-w-0 gap-4">
      <Card>
        <CardHeader
          title={localized(year.name)}
          description={dates.range(year.startsOn, year.endsOn)}
          action={<YearActions year={year} onEdit={onEdit} />}
        />
        <div className="px-4 pb-5 md:px-6">
          {year.locked ? (
            <p className="mb-3 text-label text-ink-muted">{t('common.closedYear')}</p>
          ) : null}
          <QueryView query={terms} loading={<SkeletonRows rows={1} label={common('loading')} />}>
            {(data) => <YearTimeline year={year} terms={data.items} />}
          </QueryView>
        </div>
      </Card>
      <WithReference>
        {(_, lookup) => (
          <>
            <RecordsPanel
              resource="terms"
              title={t('terms.title')}
              heading={<CardHeader title={t('terms.title')} />}
              icon={CalendarRange}
              addLabel={t('terms.add')}
              empty={t('terms.empty')}
              nameOf={(row) => localized(row.name)}
              fixed={{ yearId: year.id }}
              mayAdd={open}
              Form={TermForm}
              columns={[
                {
                  key: 'name',
                  header: t('terms.name'),
                  role: 'lead',
                  cell: (row) => <RecordName name={localized(row.name)} code={row.code} />,
                },
                {
                  key: 'dates',
                  header: t('common.dates'),
                  cell: (row) => dates.range(row.startsOn, row.endsOn),
                },
                {
                  key: 'session',
                  header: t('terms.session'),
                  cell: (row) => lookup.name(row.sessionId) || t('terms.wholeYear'),
                },
              ]}
            />
            <RecordsPanel
              resource="sessions"
              title={t('sessions.title')}
              heading={
                <CardHeader title={t('sessions.title')} description={t('sessions.description')} />
              }
              icon={Layers}
              addLabel={t('sessions.add')}
              empty={t('sessions.empty')}
              nameOf={(row) => localized(row.name)}
              fixed={{ yearId: year.id }}
              mayAdd={open}
              Form={SessionForm}
              columns={[
                {
                  key: 'name',
                  header: t('sessions.name'),
                  role: 'lead',
                  cell: (row) => <RecordName name={localized(row.name)} code={row.code} />,
                },
                {
                  key: 'dates',
                  header: t('common.dates'),
                  cell: (row) => dates.range(row.startsOn, row.endsOn),
                },
                {
                  key: 'classes',
                  header: t('sessions.classes'),
                  cell: (row) => row.classIds.map(lookup.name).filter(Boolean).join(', '),
                },
              ]}
            />
          </>
        )}
      </WithReference>
    </div>
  );
}
