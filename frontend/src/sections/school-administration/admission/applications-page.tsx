'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { admissionsService, type ApplicationQuery } from '@/api/services/admissions';
import type { ApplicationSummary } from '@/api/types';
import { DataTable } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { applicationKeys } from '../kit/first-view';
import { ListPanel } from '../kit/list-panel';
import { PageHeader } from '../kit/page-header';
import { useReferenceQuery } from '../kit/queries';
import { StatusBadge } from '../kit/status-badge';
import { useUrlList } from '../kit/use-url-list';

const statuses = [
  'submitted',
  'under_review',
  'needs_information',
  'assessment_pending',
  'accepted',
  'waitlisted',
  'rejected',
  'enrolled',
] as const;

export function ApplicationsPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admission.list');
  const words = useTranslations('Admin.common');
  const states = useTranslations('Admin.status');
  const localized = useLocalized();
  const keys = useQueryKeys();
  const list = useUrlList(applicationKeys);
  const request = list.query as unknown as ApplicationQuery;
  const query = useQuery({
    queryKey: keys.admin.applications(request),
    queryFn: ({ signal }) => admissionsService.applications(request, signal),
    placeholderData: keepPreviousData,
  });
  const reference = useReferenceQuery().data;
  const named = (items: readonly { id: string; name: { en: string; bn: string } }[] = []) =>
    items.map((item) => ({ value: item.id, label: localized(item.name) }));
  const campuses = named(reference?.campuses);

  return (
    <>
      <PageHeader title={nav('nav_applications')} description={t('description')} />
      <ListPanel
        title={nav('nav_applications')}
        icon={Inbox}
        empty={t('empty')}
        emptyBody={t('emptyBody')}
        searchLabel={t('search')}
        list={list}
        query={query}
        filters={[
          {
            key: 'status',
            label: words('status'),
            all: words('allStatuses'),
            options: statuses.map((value) => ({ value, label: states(value) })),
          },
          {
            key: 'classId',
            label: t('wants'),
            all: words('allClasses'),
            options: named(reference?.classes),
          },
          {
            key: 'shiftId',
            label: nav('nav_shifts'),
            all: words('allShifts'),
            options: named(reference?.shifts),
          },
          {
            key: 'yearId',
            label: words('year'),
            all: words('allYears'),
            options: named(reference?.years),
          },
          ...(campuses.length > 1
            ? [
                {
                  key: 'campusId',
                  label: nav('nav_campuses'),
                  all: words('allCampuses'),
                  options: campuses,
                },
              ]
            : []),
          {
            key: 'sort',
            label: t('sort'),
            all: t('sort_newest'),
            options: (['oldest', 'name'] as const).map((value) => ({
              value,
              label: t(`sort_${value}`),
            })),
          },
          { key: 'from', kind: 'day', label: t('from') },
          { key: 'to', kind: 'day', label: t('to') },
        ]}
      >
        {(rows) => <Table rows={rows} />}
      </ListPanel>
    </>
  );
}

function Table({ rows }: { rows: readonly ApplicationSummary[] }) {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admission.list');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  return (
    <DataTable
      caption={nav('nav_applications')}
      rows={rows}
      getKey={(row) => row.id}
      columns={[
        {
          key: 'applicant',
          header: t('applicant'),
          role: 'lead',
          cell: (row) => (
            <span>
              <Link
                href={`/admin/admission/applications/${row.id}`}
                className="block font-semibold hover:text-primary hover:underline"
              >
                {localized(row.name)}
              </Link>
              <span className="block text-label text-ink-muted">{row.reference}</span>
            </span>
          ),
        },
        {
          key: 'wants',
          header: t('wants'),
          cell: (row) => (
            <div>
              <span className="block">{localized(row.class.name)}</span>
              <span className="block text-label text-ink-muted">
                {[row.group, row.shift]
                  .flatMap((item) => (item ? [localized(item.name)] : []))
                  .join(', ')}
              </span>
            </div>
          ),
        },
        {
          key: 'sent',
          header: t('sent'),
          cell: (row) => format.dateTime(new Date(row.submittedAt), 'date'),
        },
        {
          key: 'documents',
          header: t('documents'),
          cell: (row) =>
            row.documents
              ? t('documentsOf', {
                  verified: format.number(row.documents.verified),
                  required: format.number(row.documents.required),
                })
              : '–',
        },
        {
          key: 'status',
          header: words('status'),
          cell: (row) => (
            <div>
              <StatusBadge status={row.status} />
              <span className="mt-1 hidden text-label text-ink-secondary md:max-xl:block">
                <span className="sr-only">{t('next')}: </span>
                {t(`step_${row.nextStep}`)}
              </span>
            </div>
          ),
        },
        {
          key: 'next',
          header: t('next'),
          // Six columns need a wide screen. Below that the step stands under the status it follows from.
          className: 'md:max-xl:hidden',
          cell: (row) => t(`step_${row.nextStep}`),
        },
      ]}
    />
  );
}
