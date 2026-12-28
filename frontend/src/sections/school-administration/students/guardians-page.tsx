'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MessageSquareText, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { guardiansService, type GuardianQuery } from '@/api/services/students';
import type { GuardianLink } from '@/api/types';

import { Button } from '@/design-system/components/button';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useDigits, useFormat } from '@/i18n/use-format';
import { useCanAnywhere, useQueryKeys } from '@/platform/workspace-context';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { guardianKeys } from '../kit/first-view';
import { ListPanel } from '../kit/list-panel';
import { PageHeader } from '../kit/page-header';
import { StatusBadge } from '../kit/status-badge';
import { useUrlList } from '../kit/use-url-list';
import { useGuardianSteps } from './use-guardian-steps';

/** Every link between a guardian and a student, with the ones that wait for a decision. */
export function GuardiansPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Students.guardians');
  const words = useTranslations('Admin.common');
  const states = useTranslations('Admin.status');
  const keys = useQueryKeys();
  const list = useUrlList(guardianKeys);
  const request = list.query as unknown as GuardianQuery;
  const query = useQuery({
    queryKey: keys.admin.guardianLinks(request),
    queryFn: ({ signal }) => guardiansService.list(request, signal),
    placeholderData: keepPreviousData,
  });
  const steps = useGuardianSteps();
  const requests = useTranslations('Portal.requests');
  const answers = useCanAnywhere()('guardians.manage');
  return (
    <>
      <PageHeader
        title={nav('nav_guardian_links')}
        description={t('description')}
        action={
          answers ? (
            <Button asChild variant="secondary" className="max-sm:w-full">
              <Link href="/admin/guardians/requests">
                <MessageSquareText aria-hidden />
                {requests('officeTitle')}
              </Link>
            </Button>
          ) : undefined
        }
      />
      <ListPanel
        title={nav('nav_guardian_links')}
        icon={UsersRound}
        empty={t('empty')}
        emptyBody={t('emptyBody')}
        searchLabel={t('search')}
        list={list}
        query={query}
        filters={[
          {
            key: 'status',
            label: words('status'),
            all: t('allStates'),
            options: (['pending', 'verified', 'rejected', 'revoked'] as const).map((value) => ({
              value,
              label: states(value),
            })),
          },
        ]}
        after={steps.element}
      >
        {(rows) => <Table rows={rows} buttons={steps.buttons} />}
      </ListPanel>
    </>
  );
}

function Table({
  rows,
  buttons,
}: {
  rows: readonly GuardianLink[];
  buttons: ReturnType<typeof useGuardianSteps>['buttons'];
}) {
  const nav = useTranslations('Shell');
  const t = useTranslations('Students.guardians');

  const words = useTranslations('Admin.common');
  const { relationship } = useRecordWords();
  const localized = useLocalized();
  const format = useFormat();
  const digits = useDigits();
  const can = useCanAnywhere();
  const opensProfile = can('students.view');
  const columns: Column<GuardianLink>[] = [
    {
      key: 'guardian',
      header: t('guardian'),
      role: 'lead',
      cell: (link) => (
        <div>
          <span className="block font-semibold">{localized(link.name)}</span>
          <span className="block text-label text-ink-muted">{digits(link.phone)}</span>
        </div>
      ),
    },
    {
      key: 'student',
      header: t('student'),
      cell: (link) => (
        <div>
          {opensProfile ? (
            <Link
              href={`/admin/students/${link.student.id}?tab=guardians`}
              className="font-semibold hover:text-primary hover:underline"
            >
              {localized(link.student.name)}
            </Link>
          ) : (
            <span className="font-semibold">{localized(link.student.name)}</span>
          )}
          <span className="block text-label text-ink-muted">{relationship(link.relationship)}</span>
        </div>
      ),
    },
    {
      key: 'asked',
      header: t('asked'),
      cell: (link) => format.dateTime(new Date(link.requestedAt), 'date'),
    },
    {
      key: 'status',
      header: words('status'),
      cell: (link) => <StatusBadge status={link.status} />,
    },
    ...(can('guardians.manage')
      ? [
          {
            key: 'actions',
            header: words('actions'),
            role: 'action' as const,
            cell: (link: GuardianLink) => (
              <div className="flex flex-wrap gap-2 empty:hidden">{buttons(link)}</div>
            ),
          },
        ]
      : []),
  ];
  return (
    <DataTable
      caption={nav('nav_guardian_links')}
      rows={rows}
      getKey={(link) => link.id}
      columns={columns}
    />
  );
}
