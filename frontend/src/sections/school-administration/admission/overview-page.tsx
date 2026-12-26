'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, ClipboardList } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { admissionsService } from '@/api/services/admissions';
import type { AdmissionOverview, ApplicationStatus } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { Select } from '@/design-system/components/select';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { Facts } from '../kit/facts';
import { PageHeader } from '../kit/page-header';
import { useReferenceQuery } from '../kit/queries';

export function AdmissionOverviewPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admission.overview');
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const yearId = useSearchParams().get('yearId') ?? undefined;
  const query = useQuery({
    queryKey: keys.admin.admissionOverview(yearId),
    queryFn: ({ signal }) => admissionsService.overview(yearId, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader
        title={nav('nav_admission')}
        description={t('description')}
        action={
          <>
            <YearChoice value={yearId ?? query.data?.year?.id} />
            <Button asChild className="max-sm:w-full">
              <Link href="/admin/admission/applications">{t('openAll')}</Link>
            </Button>
          </>
        }
      />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(overview) => (
          <div className="grid gap-4">
            <Waiting overview={overview} />
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
              <Classes overview={overview} />
              <Results overview={overview} />
            </div>
          </div>
        )}
      </QueryView>
    </>
  );
}

function YearChoice({ value }: { value: string | undefined }) {
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const years = useReferenceQuery().data?.years ?? [];
  if (years.length === 0 || !value) return null;
  return (
    <Select
      aria-label={words('year')}
      value={value}
      onValueChange={(next) => {
        const address = new URL(window.location.href);
        address.searchParams.set('yearId', next);
        window.history.replaceState(window.history.state, '', address);
      }}
      options={years.map((item) => ({ value: item.id, label: localized(item.name) }))}
      className="sm:w-auto sm:min-w-52"
    />
  );
}

const listOf = (overview: AdmissionOverview, status?: ApplicationStatus) =>
  `/admin/admission/applications?${new URLSearchParams({
    ...(overview.year ? { yearId: overview.year.id } : {}),
    ...(status ? { status } : {}),
  }).toString()}`;

/** The work that is left, in the order it happens. Each number opens its own list. */
function Waiting({ overview }: { overview: AdmissionOverview }) {
  const t = useTranslations('Admission.overview');
  const format = useFormat();
  const queues = [
    ['new', overview.submitted, 'submitted'],
    ['review', overview.underReview, 'under_review'],
    ['family', overview.incomplete, 'needs_information'],
    ['assessment', overview.assessmentPending, 'assessment_pending'],
    ['enroll', overview.enrollmentPending, 'accepted'],
  ] as const;
  return (
    <Card>
      <CardHeader title={t('waiting')} />
      <ol className="grid border-t border-line max-lg:divide-y max-lg:divide-line lg:grid-cols-5 lg:divide-x lg:divide-line">
        {queues.map(([key, count, status]) => (
          <li key={key}>
            <Link
              href={listOf(overview, status)}
              className="group flex h-full items-center gap-4 px-4 py-3.5 transition-colors hover:bg-canvas md:px-6 lg:block lg:py-5"
            >
              <span className="min-w-12 text-figure font-semibold tabular-nums lg:block">
                {format.number(count, 'integer')}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold group-hover:text-primary group-hover:underline">
                  {t(key)}
                </span>
                <span className="block text-label text-ink-muted">{t(`${key}Note`)}</span>
              </span>
              <ArrowRight className="size-4.5 shrink-0 text-ink-muted lg:hidden" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Results({ overview }: { overview: AdmissionOverview }) {
  const t = useTranslations('Admission.overview');
  const format = useFormat();
  const count = (value: number, status?: ApplicationStatus) => (
    <Link
      href={listOf(overview, status)}
      className="tabular-nums underline-offset-4 hover:text-primary hover:underline"
    >
      {format.number(value, 'integer')}
    </Link>
  );
  return (
    <Card>
      <CardHeader title={t('results')} />
      <div className="px-4 pb-4 md:px-6">
        <Facts
          items={[
            [t('total'), count(overview.total)],
            [t('accepted'), count(overview.accepted, 'accepted')],
            [t('enrolled'), count(overview.enrolled, 'enrolled')],
            [t('waitlisted'), count(overview.waitlisted, 'waitlisted')],
            [t('rejected'), count(overview.rejected, 'rejected')],
            [t('seats'), format.number(overview.availableSeats, 'integer')],
          ]}
        />
      </div>
    </Card>
  );
}

function Classes({ overview }: { overview: AdmissionOverview }) {
  const t = useTranslations('Admission.overview');
  const localized = useLocalized();
  const format = useFormat();
  return (
    <Card>
      <CardHeader title={t('classes')} />
      {overview.classes.length === 0 ? (
        <StateMessage icon={ClipboardList} title={t('classesEmpty')} />
      ) : (
        <DataTable
          caption={t('classes')}
          rows={overview.classes}
          getKey={(row) => row.class.id}
          className="border-t border-line"
          columns={[
            {
              key: 'class',
              header: t('class'),
              role: 'lead',
              cell: (row) => <span className="font-semibold">{localized(row.class.name)}</span>,
            },
            {
              key: 'applications',
              header: t('applications'),
              align: 'end',
              cell: (row) => format.number(row.applications),
            },
            {
              key: 'accepted',
              header: t('accepted'),
              align: 'end',
              cell: (row) => format.number(row.accepted),
            },
            {
              key: 'enrolled',
              header: t('enrolled'),
              align: 'end',
              cell: (row) => format.number(row.enrolled),
            },
            {
              key: 'seats',
              header: t('seats'),
              align: 'end',
              cell: (row) =>
                t('seatsLeft', {
                  free: format.number(row.available),
                  capacity: format.number(row.capacity),
                }),
            },
          ]}
        />
      )}
    </Card>
  );
}
