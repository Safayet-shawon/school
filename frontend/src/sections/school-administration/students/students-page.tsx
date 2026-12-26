'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { GraduationCap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { studentsService, type StudentQuery } from '@/api/services/students';
import type { AcademicReference, ReferenceItem, StudentSummary } from '@/api/types';
import { Avatar } from '@/design-system/components/avatar';
import { Badge } from '@/design-system/components/badge';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere, useQueryKeys } from '@/platform/workspace-context';
import { studentKeys } from '../kit/first-view';
import { ListPanel } from '../kit/list-panel';
import { PageHeader } from '../kit/page-header';
import { useReferenceQuery } from '../kit/queries';
import { StatusBadge } from '../kit/status-badge';
import { useUrlList } from '../kit/use-url-list';
import { usePlaceText } from '@/shared/student-records/use-place-text';

export function StudentsPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Students.list');
  const keys = useQueryKeys();
  const list = useUrlList(studentKeys);
  const request = list.query as unknown as StudentQuery;
  const query = useQuery({
    queryKey: keys.admin.students(request),
    queryFn: ({ signal }) => studentsService.list(request, signal),
    placeholderData: keepPreviousData,
  });
  const reference = useReferenceQuery().data;
  const filters = useStudentFilters(reference, list.values);

  return (
    <>
      <PageHeader title={nav('nav_students')} description={t('description')} />
      <ListPanel
        title={nav('nav_students')}
        icon={GraduationCap}
        empty={t('empty')}
        emptyBody={t('emptyBody')}
        searchLabel={t('search')}
        list={{
          ...list,
          setValue: (key, value) => {
            // A section belongs to one class in one year.
            if (key === 'classId' || key === 'yearId') list.setValue('sectionId', undefined);
            list.setValue(key, value);
          },
        }}
        query={query}
        filters={filters}
      >
        {(rows) => <Table rows={rows} />}
      </ListPanel>
    </>
  );
}

/** Sections are only offered inside a class, because "B" alone says nothing. */
function useStudentFilters(
  reference: AcademicReference | undefined,
  values: Record<string, string | undefined>,
) {
  const t = useTranslations('Students.list');
  const words = useTranslations('Admin.common');
  const states = useTranslations('Admin.status');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const seesGuardians = useCanAnywhere()('guardians.view');
  const named = (items: readonly ReferenceItem[] = []) =>
    items.map((item) => ({ value: item.id, label: localized(item.name) }));
  const year = values.yearId ?? reference?.activeYearId;
  const sections =
    reference?.sections.filter(
      (item) => item.classId === values.classId && (!year || item.yearId === year),
    ) ?? [];
  return [
    {
      key: 'classId',
      label: t('class'),
      all: words('allClasses'),
      options: named(reference?.classes),
    },
    ...(values.classId
      ? [
          {
            key: 'sectionId',
            label: records('section'),
            all: t('allSections'),
            options: named(sections),
          },
        ]
      : []),
    {
      key: 'groupId',
      later: true,
      label: records('group'),
      all: t('allGroups'),
      options: named(reference?.groups),
    },
    {
      key: 'shiftId',
      label: records('shift'),
      all: words('allShifts'),
      options: named(reference?.shifts),
    },
    {
      key: 'yearId',
      later: true,
      label: records('year'),
      all: words('allYears'),
      options: named(reference?.years),
    },
    ...((reference?.campuses.length ?? 0) > 1
      ? [
          {
            key: 'campusId',
            later: true,
            label: records('campus'),
            all: words('allCampuses'),
            options: named(reference?.campuses),
          },
        ]
      : []),
    {
      key: 'status',
      label: words('status'),
      all: words('allStatuses'),
      options: (['active', 'inactive', 'completed', 'alumni'] as const).map((value) => ({
        value,
        label: states(value),
      })),
    },
    {
      key: 'registration',
      later: true,
      label: t('registration'),
      all: t('anyRegistration'),
      options: (['complete', 'documents_due'] as const).map((value) => ({
        value,
        label: t(value),
      })),
    },
    ...(seesGuardians
      ? [
          {
            key: 'guardian',
            later: true,
            label: t('guardian'),
            all: t('anyGuardian'),
            options: (['verified', 'pending', 'none'] as const).map((value) => ({
              value,
              label: t(`guardian_${value}`),
            })),
          },
        ]
      : []),
    {
      key: 'sort',
      label: t('sort'),
      all: t('sort_name'),
      options: (['roll', 'newest'] as const).map((value) => ({ value, label: t(`sort_${value}`) })),
    },
  ];
}

const guardianTones = { verified: 'success', pending: 'warning', none: 'neutral' } as const;

function Table({ rows }: { rows: readonly StudentSummary[] }) {
  const nav = useTranslations('Shell');
  const t = useTranslations('Students.list');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const place = usePlaceText();
  const columns: Column<StudentSummary>[] = [
    {
      key: 'student',
      header: words('name'),
      role: 'lead',
      cell: (row) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={localized(row.name)} className="md:max-lg:hidden" />
          <span className="min-w-0">
            <Link
              href={`/admin/students/${row.id}`}
              className="block font-semibold hover:text-primary hover:underline"
            >
              {localized(row.name)}
            </Link>
            <span className="block text-label whitespace-nowrap text-ink-muted">
              {row.institutionalId}
            </span>
          </span>
        </div>
      ),
    },
    {
      key: 'class',
      header: t('class'),
      cell: ({ enrollment }) =>
        enrollment ? (
          <div>
            <span className="block">{place.class(enrollment.placement)}</span>
            <span className="block text-label text-ink-muted">
              {localized(enrollment.placement.shift.name)},{' '}
              {localized(enrollment.placement.year.name)}
            </span>
          </div>
        ) : (
          '–'
        ),
    },
    {
      key: 'roll',
      header: t('roll'),
      align: 'end',
      cell: ({ enrollment }) => (enrollment ? format.number(enrollment.roll) : '–'),
    },
    {
      key: 'enrollment',
      header: t('enrollment'),
      // Someone who has left or finished is shown as that, not by an old enrollment.
      cell: ({ status, enrollment }) =>
        status !== 'active' ? (
          <StatusBadge status={status} />
        ) : enrollment ? (
          <StatusBadge status={enrollment.status} />
        ) : (
          <Badge tone="warning">{t('noEnrollment')}</Badge>
        ),
    },
    {
      key: 'registration',
      header: t('registration'),
      cell: (row) => (
        <Badge tone={row.registration === 'complete' ? 'success' : 'warning'}>
          {t(`short_${row.registration}`)}
        </Badge>
      ),
    },
    ...(rows.some((row) => row.guardian)
      ? [
          {
            key: 'guardian',
            header: t('guardian'),
            cell: (row: StudentSummary) =>
              row.guardian ? (
                <Badge tone={guardianTones[row.guardian]}>{t(`short_${row.guardian}`)}</Badge>
              ) : (
                '–'
              ),
          },
        ]
      : []),
  ];
  return (
    <DataTable
      caption={nav('nav_students')}
      rows={rows}
      getKey={(row) => row.id}
      columns={columns}
    />
  );
}
