'use client';

import { CalendarPlus, FilePen, Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { examinationService } from '@/api/services/examinations';
import type { ExamSummary, ExamType } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { ExamBadge } from '@/shared/examinations/badges';
import { useExamOptions, useExams, useExamTypes } from '@/shared/examinations/queries';
import { examKeys, examQueryOf } from '@/shared/examinations/query';
import { BothLanguages, CheckField, SelectField } from '@/shared/forms/fields';
import { bothLanguages } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';

const stages = [
  'draft',
  'scheduled',
  'marks_entry',
  'verification',
  'approval',
  'ready',
  'published',
  'cancelled',
] as const;
const categories = [
  'class_test',
  'continuous',
  'midterm',
  'half_yearly',
  'annual',
  'practical',
  'subject_specific',
] as const;

export function ExamsPage() {
  const t = useTranslations('Examinations.exams');
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          <Button asChild size="lg" className="max-sm:w-full">
            <Link href="/examinations/exams/new">
              <CalendarPlus aria-hidden />
              {t('create')}
            </Link>
          </Button>
        }
      />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'exams', label: t('title'), content: <ExamList /> },
          { value: 'types', label: t('types'), content: <TypeList /> },
        ]}
      />
    </>
  );
}

function ExamList() {
  const t = useTranslations('Examinations.exams');
  const words = useTranslations('Examinations');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const list = useUrlList(examKeys);
  const query = useExams(examQueryOf(list.query));
  const options = useExamOptions().data;
  const named = (rows: readonly { id: string; name: Parameters<typeof localized>[0] }[] = []) =>
    rows.map(({ id, name }) => ({ value: id, label: localized(name) }));
  const columns: Column<ExamSummary>[] = [
    {
      key: 'exam',
      header: words('exam'),
      role: 'lead',
      cell: (row) => (
        <>
          <span className="block font-semibold">{localized(row.name)}</span>
          <span className="block text-label text-ink-secondary">
            {row.reference} · {localized(row.type.name)}
          </span>
        </>
      ),
    },
    {
      key: 'classes',
      header: words('classes'),
      cell: (row) => row.classes.map(({ name }) => localized(name)).join(', '),
    },
    { key: 'days', header: t('days'), cell: (row) => dates.range(row.startsOn, row.endsOn) },
    {
      key: 'sessions',
      header: t('sessions'),
      align: 'end',
      cell: (row) => format.number(row.sessions),
    },
    {
      key: 'stage',
      header: admin('status'),
      cell: (row) => (
        <span className="flex flex-wrap gap-1.5">
          <ExamBadge kind="stage" value={row.stage} />
          {row.scheduleChanged ? <Badge tone="warning">{t('scheduleChanged')}</Badge> : null}
        </span>
      ),
    },
    {
      key: 'open',
      header: t('action'),
      role: 'action',
      align: 'end',
      cell: (row) => (
        <Button asChild size="sm" variant="secondary" className="max-md:w-full">
          <Link href={`/examinations/exams/${row.id}`}>
            {t('open')}
            <span className="sr-only">: {localized(row.name)}</span>
          </Link>
        </Button>
      ),
    },
  ];
  return (
    <Card>
      <ListToolbar
        search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
        filters={[
          {
            key: 'stage',
            label: admin('status'),
            all: admin('allStatuses'),
            options: stages.map((value) => ({ value, label: words(`stage.${value}`) })),
          },
          {
            key: 'classId',
            label: words('class'),
            all: admin('allClasses'),
            options: named(options?.classes),
          },
          {
            key: 'typeId',
            label: t('type'),
            all: t('allTypes'),
            options: named(options?.types),
            later: true,
          },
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
              icon={FilePen}
              title={t('none')}
              description={t('noneBody')}
            />
          ) : (
            <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
              <DataTable
                caption={t('title')}
                columns={columns}
                rows={data.items}
                getKey={(row) => row.id}
              />
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </div>
          )
        }
      </QueryView>
    </Card>
  );
}

const typeSchema = z.object({
  name: bothLanguages(),
  category: z.enum(categories),
  active: z.boolean(),
});
type TypeValues = Pick<ExamType, 'name' | 'category' | 'active'>;

/** The school names its own kinds of examination. The group only sorts them in reports. */
function TypeList() {
  const t = useTranslations('Examinations.exams');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const query = useExamTypes();
  const [form, setForm] = useState<{ key: number; open: boolean; type: ExamType | null }>({
    key: 0,
    open: false,
    type: null,
  });
  const edit = (type: ExamType | null) =>
    setForm(({ key }) => ({ key: key + 1, open: true, type }));
  const save = useChange((values: TypeValues) =>
    form.type
      ? examinationService.changeType(form.type.id, { ...values, version: form.type.version })
      : examinationService.addType(values),
  );
  return (
    <Card>
      <CardHeader
        title={t('types')}
        description={t('typesBody')}
        action={
          <Button variant="secondary" onClick={() => edit(null)}>
            <Plus aria-hidden />
            {t('addType')}
          </Button>
        }
      />
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {(types) => (
          <DataTable<ExamType>
            caption={t('types')}
            rows={types}
            getKey={(row) => row.id}
            columns={[
              {
                key: 'name',
                header: t('type'),
                role: 'lead',
                cell: (row) => <span className="font-semibold">{localized(row.name)}</span>,
              },
              { key: 'group', header: t('group'), cell: (row) => t(`category.${row.category}`) },
              {
                key: 'status',
                header: admin('status'),
                cell: (row) => (
                  <Badge tone={row.active ? 'success' : 'neutral'}>
                    {t(row.active ? 'inUse' : 'notInUse')}
                  </Badge>
                ),
              },
              {
                key: 'edit',
                header: t('action'),
                role: 'action',
                align: 'end',
                cell: (row) => (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="max-md:w-full"
                    onClick={() => edit(row)}
                  >
                    <Pencil aria-hidden />
                    {t('change')}
                    <span className="sr-only">: {localized(row.name)}</span>
                  </Button>
                ),
              },
            ]}
          />
        )}
      </QueryView>
      {form.key > 0 ? (
        <FormDrawer<TypeValues>
          key={form.key}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          title={t(form.type ? 'changeType' : 'addType')}
          description={t('typesBody')}
          schema={typeSchema}
          values={
            form.type
              ? { name: form.type.name, category: form.type.category, active: form.type.active }
              : { name: { en: '', bn: '' }, category: 'class_test', active: true }
          }
          onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('typeSaved')))}
        >
          <BothLanguages name="name" label={t('typeName')} />
          <SelectField
            name="category"
            label={t('group')}
            required
            options={categories.map((value) => ({ value, label: t(`category.${value}`) }))}
          />
          <CheckField name="active" label={t('inUse')} hint={t('inUseHint')} />
        </FormDrawer>
      ) : null}
    </Card>
  );
}
