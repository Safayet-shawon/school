'use client';

import { ArrowRight, Check, ListRestart, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { attendanceService } from '@/api/services/teaching';
import type { AttendanceCorrection } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { firstPage } from '@/shared/records/first-view';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { ReasonDialog } from '@/shared/records/reason-dialog';
import { useRefreshAdmin } from '@/shared/records/reference';
import { StatusBadge } from '@/shared/records/status-badge';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { useCorrections } from './queries';
import type { AttendanceBase } from './register-page';
import { StatusMark } from './status';
import { useRegisterWords } from './use-register-words';

const statuses = ['requested', 'approved', 'rejected'] as const;

/** Asked, agreed and refused changes. Whoever may decide does it here, everybody else reads. */
export function CorrectionsPage({ base }: { base: AttendanceBase }) {
  const t = useTranslations('Teaching.corrections');
  const admin = useTranslations('Admin');
  const common = useTranslations('Common');
  const list = useUrlList(['status']);
  const query = useCorrections({
    ...firstPage(),
    page: list.query.page,
    status: statuses.find((item) => item === list.values.status),
  });
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t(base === '/admin/attendance' ? 'descriptionOffice' : 'description')}
      />
      <Card aria-label={t('title')}>
        <ListToolbar
          filters={[
            {
              key: 'status',
              label: admin('common.status'),
              all: admin('common.allStatuses'),
              options: statuses.map((value) => ({ value, label: admin(`status.${value}`) })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={ListRestart}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div
                aria-busy={query.isPlaceholderData}
                className="transition-opacity aria-busy:opacity-60"
              >
                <ul className="divide-y divide-line">
                  {data.items.map((row) => (
                    <Correction key={row.id} row={row} base={base} />
                  ))}
                </ul>
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}

function Correction({ row, base }: { row: AttendanceCorrection; base: AttendanceBase }) {
  const t = useTranslations('Teaching.corrections');
  const localized = useLocalized();
  const moment = useMoment();
  const words = useRegisterWords();
  const title = `${words.title(row.session)}, ${words.when(row.session)}`;
  return (
    <li className="grid gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 className="font-semibold">
            <Link href={`${base}/${row.session.id}`} className="hover:text-primary hover:underline">
              {words.title(row.session)}
            </Link>
          </h2>
          <StatusBadge status={row.status} />
        </div>
        <p className="text-label text-ink-secondary">
          {words.when(row.session)} · {words.check(row.session)}
        </p>
        <ul className="mt-2.5 grid gap-2">
          {row.changes.map((change) => (
            <li key={change.student.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium">{localized(change.student.name)}</span>
              <StatusMark status={change.before.status} />
              <ArrowRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
              <span className="sr-only">{t('becomes')}</span>
              <StatusMark status={change.after.status} />
              <span className="text-label text-ink-secondary empty:hidden">
                {words.extras(change.after)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2.5 break-words">{row.reason}</p>
        <p className="mt-0.5 text-label text-ink-secondary">
          {t('askedBy', { name: localized(row.requestedBy), at: moment(row.requestedAt) })}
        </p>
        {row.decidedBy && row.decidedAt ? (
          <p className="mt-1.5 border-l-2 border-line pl-3 text-label text-ink-secondary">
            {t(row.status === 'approved' ? 'approvedBy' : 'rejectedBy', {
              name: localized(row.decidedBy),
              at: moment(row.decidedAt),
            })}
            {row.note ? <span className="block text-ink">{row.note}</span> : null}
          </p>
        ) : null}
      </div>
      {row.mayDecide ? <Decide row={row} title={title} /> : null}
    </li>
  );
}

function Decide({ row, title }: { row: AttendanceCorrection; title: string }) {
  const t = useTranslations('Teaching.corrections');
  const refusal = useRefusal();
  const refresh = useRefreshAdmin();
  const [asking, setAsking] = useState<'approved' | 'rejected' | null>(null);
  // Keeps the words of the dialog while it closes.
  const [last, setLast] = useState<'approved' | 'rejected'>('approved');
  const decide = useChange((body: { decision: 'approved' | 'rejected'; note: string }) =>
    attendanceService.decide(row.id, { version: row.version, ...body }),
  );
  const ask = (decision: 'approved' | 'rejected') => {
    decide.reset();
    setLast(decision);
    setAsking(decision);
  };
  return (
    <div className="flex gap-2 lg:flex-col">
      <Button className="max-lg:flex-1" onClick={() => ask('approved')}>
        <Check aria-hidden />
        {t('approve')}
        <span className="sr-only">: {title}</span>
      </Button>
      <Button variant="secondary" className="max-lg:flex-1" onClick={() => ask('rejected')}>
        <X aria-hidden />
        {t('reject')}
        <span className="sr-only">: {title}</span>
      </Button>
      <ReasonDialog
        key={last}
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null);
        }}
        title={t(last === 'approved' ? 'approveTitle' : 'rejectTitle')}
        description={`${title}. ${t(last === 'approved' ? 'approveBody' : 'rejectBody')}`}
        confirmLabel={t(last === 'approved' ? 'approve' : 'reject')}
        tone={last === 'approved' ? 'primary' : 'danger'}
        reason={last === 'approved' ? 'optional' : 'required'}
        loading={decide.isPending}
        problem={refusal(decide.error)}
        onConfirm={(note) =>
          decide.mutate(
            { decision: last, note },
            {
              onSuccess: () => {
                setAsking(null);
                toast.success(t(last === 'approved' ? 'approvedNow' : 'rejectedNow'));
              },
              onError: (error) => {
                // Somebody else was faster. The list then shows what they decided.
                if (['conflict', 'stale_record'].includes(toProblem(error).code)) void refresh();
              },
            },
          )
        }
      />
    </div>
  );
}
