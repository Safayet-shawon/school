'use client';

import { ClipboardList } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { RegisterListQuery } from '@/api/services/examinations';
import type { ExamSummary, MarksRegisterSummary } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { ExamBadge } from './badges';
import { useExamOverview, useRegisters } from './queries';
import { registerKeys, registerQueryOf, type ExamBase } from './query';

const states = ['not_started', 'draft', 'submitted', 'verified', 'approved', 'published'] as const;

/** Where a register opens: the word of the step stays in the address of the page it came from. */
export const registerPath = (base: ExamBase, id: string) => `${base}/marks/${id}`;

/** Registers with their state. `view` narrows them down to the ones that wait for one step. */
export function RegisterList({ base, view }: { base: ExamBase; view?: RegisterListQuery['view'] }) {
  const t = useTranslations('Examinations');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const list = useUrlList(registerKeys);
  const query = useRegisters(registerQueryOf(list.query, view));
  const exams = useExamOverview().data?.exams ?? [];
  return (
    <Card>
      <ListToolbar
        search={{ value: list.search, onChange: list.setSearch, label: t('marks.search') }}
        filters={[
          {
            key: 'examId',
            label: t('exam'),
            all: t('allExams'),
            options: exams
              .filter((exam: ExamSummary) => exam.stage !== 'draft')
              .map(({ id, name }) => ({ value: id, label: localized(name) })),
          },
          ...(view
            ? []
            : [
                {
                  key: 'state',
                  label: admin('status'),
                  all: admin('allStatuses'),
                  options: states.map((value) => ({ value, label: t(`registerState.${value}`) })),
                },
              ]),
        ]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      />
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={ClipboardList}
              title={t(`marks.none_${view ?? 'all'}`)}
              description={t(`marks.noneBody_${view ?? 'all'}`)}
            />
          ) : (
            <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
              <RegisterTable items={data.items} base={base} caption={t('marks.registers')} />
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </div>
          )
        }
      </QueryView>
    </Card>
  );
}

export function RegisterTable({
  items,
  base,
  caption,
}: {
  items: readonly MarksRegisterSummary[];
  base: ExamBase;
  caption: string;
}) {
  const t = useTranslations('Examinations.marks');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const next = ({ may }: MarksRegisterSummary) =>
    may.enter ? 'enter' : may.verify ? 'check' : may.approve ? 'decideNow' : 'open';
  const columns: Column<MarksRegisterSummary>[] = [
    {
      key: 'register',
      header: t('register'),
      role: 'lead',
      cell: (row) => (
        <>
          <span className="block font-semibold">
            {localized(row.subject.name)}, {localized(row.section.name)}
          </span>
          <span className="block text-label text-ink-secondary">{localized(row.exam.name)}</span>
        </>
      ),
    },
    {
      key: 'teacher',
      header: t('teacher'),
      cell: (row) => (row.teacher ? localized(row.teacher.name) : t('nobodyAssigned')),
    },
    {
      key: 'done',
      header: t('complete'),
      align: 'end',
      cell: ({ counts }) =>
        t('ofStudents', {
          done: format.number(counts.complete),
          all: format.number(counts.students),
        }),
    },
    { key: 'due', header: t('due'), cell: (row) => dates.date(row.closesOn) },
    {
      key: 'state',
      header: t('stateHeader'),
      cell: (row) => (
        <span className="flex flex-wrap gap-1.5">
          <ExamBadge kind="registerState" value={row.state} />
          {row.returned !== null ? <Badge tone="warning">{t('returnedShort')}</Badge> : null}
          {row.counts.invalid > 0 ? (
            <Badge tone="danger">{t('invalidShort', { count: row.counts.invalid })}</Badge>
          ) : null}
          {row.openAdjustments > 0 ? (
            <Badge tone="warning">{t('adjustmentShort', { count: row.openAdjustments })}</Badge>
          ) : null}
        </span>
      ),
    },
    {
      key: 'open',
      header: t('action'),
      role: 'action',
      align: 'end',
      cell: (row) => (
        <Button
          asChild
          size="sm"
          variant={next(row) === 'open' ? 'secondary' : 'primary'}
          className="max-md:w-full"
        >
          <Link href={registerPath(base, row.id)}>
            {t(next(row))}
            <span className="sr-only">
              : {localized(row.subject.name)}, {localized(row.section.name)}
            </span>
          </Link>
        </Button>
      ),
    },
  ];
  return <DataTable caption={caption} columns={columns} rows={items} getKey={(row) => row.id} />;
}
