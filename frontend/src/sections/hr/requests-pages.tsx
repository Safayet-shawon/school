'use client';

import { ListRestart, Pencil, Plane, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { staffService as service } from '@/api/services/staff';
import type { LeaveType, LocalizedText } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BothLanguages, CheckField, SelectField, TextField } from '@/shared/forms/fields';
import { bothLanguages } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { useCorrections, useLeaveTypes, useStaffLeaves } from '@/shared/staff/queries';
import { requestKeys, requestQueryOf } from '@/shared/staff/query';
import { CorrectionItem, LeaveItem } from '@/shared/staff/request-items';
import { ExportButton } from './export-button';

const statuses = ['pending', 'approved', 'rejected', 'cancelled'] as const;

function useRequestList() {
  const words = useTranslations('Hr.requestStatus');
  const request = useTranslations('Hr.request');
  const admin = useTranslations('Admin.common');
  const list = useUrlList(requestKeys);
  const toolbar = {
    search: { value: list.search, onChange: list.setSearch, label: request('search') },
    filters: [
      {
        key: 'status',
        label: admin('status'),
        all: admin('allStatuses'),
        options: statuses.map((value) => ({ value, label: words(value) })),
      },
    ],
    values: list.values,
    onChange: list.setValue,
    onClear: list.filtered ? list.clear : undefined,
  };
  return { list, toolbar };
}

/** Requests to put a punch right. Whoever decides sees the day as it is and as it would be. */
export function CorrectionsPage() {
  const t = useTranslations('Hr.correction');
  const common = useTranslations('Common');
  const { list, toolbar } = useRequestList();
  const query = useCorrections(requestQueryOf(list.query));
  return (
    <>
      <PageHeader title={t('inbox')} description={t('inboxBody')} />
      <Card>
        <ListToolbar {...toolbar} />
        <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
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
              <>
                <ul className="divide-y divide-line">
                  {data.items.map((row) => (
                    <CorrectionItem key={row.id} row={row} />
                  ))}
                </ul>
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}

/** Leave of staff. Leave of students is another matter and is not kept here. */
export function LeavePage() {
  const t = useTranslations('Hr.leave');
  const can = useCan();
  const requests = <LeaveRequests />;
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      {can('staff_leave.manage') ? (
        <PageTabs
          label={t('title')}
          tabs={[
            { value: 'requests', label: t('requests'), content: requests },
            { value: 'types', label: t('types'), content: <LeaveTypes /> },
          ]}
        />
      ) : (
        requests
      )}
    </>
  );
}

function LeaveRequests() {
  const t = useTranslations('Hr.leave');
  const common = useTranslations('Common');
  const { list, toolbar } = useRequestList();
  const query = useStaffLeaves(requestQueryOf(list.query));
  return (
    <Card>
      <ListToolbar {...toolbar}>
        <ExportButton report="leave" query={list.query} />
      </ListToolbar>
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={Plane}
              title={t('none')}
              description={t('noneBody')}
            />
          ) : (
            <>
              <ul className="divide-y divide-line">
                {data.items.map((row) => (
                  <LeaveItem key={row.id} row={row} />
                ))}
              </ul>
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </>
          )
        }
      </QueryView>
    </Card>
  );
}

interface TypeValues {
  name: LocalizedText;
  paid: boolean;
  yearlyDays: string;
  status: 'active' | 'archived';
}
const typeSchema = z.object({
  name: bothLanguages(),
  paid: z.boolean(),
  // Empty means that no number is set, which is something else than none at all.
  yearlyDays: z
    .string()
    .check(
      z.refine(
        (value) => value === '' || (/^\d+$/.test(value) && Number(value) >= 1 && +value <= 366),
        'number',
      ),
    ),
  status: z.enum(['active', 'archived']),
});

function LeaveTypes() {
  const t = useTranslations('Hr.leave');
  const admin = useTranslations('Admin.common');
  const status = useTranslations('Admin.status');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const keyFor = useSubmissionKey();
  const query = useLeaveTypes();
  const [form, setForm] = useState<{ round: number; open: boolean; row: LeaveType | null }>({
    round: 0,
    open: false,
    row: null,
  });
  const edit = (row: LeaveType | null) =>
    setForm(({ round }) => ({ round: round + 1, open: true, row }));
  const { row } = form;
  const save = useChange((values: TypeValues) => {
    const facts = {
      name: values.name,
      paid: values.paid,
      yearlyDays: values.yearlyDays === '' ? null : Number(values.yearlyDays),
    };
    if (!row) return service.addLeaveType({ ...facts, submissionKey: keyFor(facts) });
    const change = { ...facts, status: values.status, version: row.version };
    return service.changeLeaveType(row.id, { ...change, submissionKey: keyFor(change) });
  });
  return (
    <Card>
      <CardHeader
        title={t('types')}
        description={t('typesBody')}
        action={
          <Button onClick={() => edit(null)}>
            <Plus aria-hidden />
            {t('addType')}
          </Button>
        }
      />
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {({ items }) => (
          <ul className="divide-y divide-line border-t border-line">
            {items.map((type) => (
              <li
                key={type.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 md:px-6"
              >
                <span>
                  <span className="flex flex-wrap items-center gap-2 font-semibold">
                    {localized(type.name)}
                    {type.status === 'archived' ? <Badge>{status('archived')}</Badge> : null}
                  </span>
                  <span className="text-label text-ink-secondary">
                    {t(type.paid ? 'paid' : 'unpaid')} ·{' '}
                    {type.yearlyDays === null
                      ? t('noLimit')
                      : t('perYear', { count: type.yearlyDays })}
                  </span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => edit(type)}>
                  <Pencil aria-hidden />
                  {admin('edit')}
                  <span className="sr-only">: {localized(type.name)}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryView>
      {form.round > 0 ? (
        <FormDrawer<TypeValues>
          key={form.round}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          title={t(row ? 'editType' : 'addType')}
          description={t('typesBody')}
          schema={typeSchema}
          values={{
            name: row?.name ?? { en: '', bn: '' },
            paid: row?.paid ?? true,
            yearlyDays: row?.yearlyDays ? String(row.yearlyDays) : '',
            status: row?.status ?? 'active',
          }}
          onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('typeSaved')))}
        >
          <BothLanguages name="name" label={admin('name')} />
          <CheckField name="paid" label={t('paid')} hint={t('paidHint')} />
          <TextField
            name="yearlyDays"
            label={t('yearlyDays')}
            hint={t('yearlyHint')}
            inputMode="numeric"
          />
          {row ? (
            <SelectField
              name="status"
              label={admin('status')}
              required
              options={(['active', 'archived'] as const).map((value) => ({
                value,
                label: status(value),
              }))}
            />
          ) : null}
        </FormDrawer>
      ) : null}
    </Card>
  );
}
