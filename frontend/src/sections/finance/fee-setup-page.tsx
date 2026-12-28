'use client';

import { Archive, CircleCheck, Layers, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { financeService as service } from '@/api/services/finance';
import type {
  BillingSchedule,
  FeeCategory,
  FeeCategoryKind,
  FeeStructure,
  FinanceOptions,
  LocalizedText,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { parseTaka, plainTaka } from '@/platform/finance/money';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { MoneyField, taka } from '@/shared/finance/money-field';
import { MoneyStep } from '@/shared/finance/parts';
import {
  useFeeCategories,
  useFinanceOptions,
  useLedgerAccounts,
  useStructures,
} from '@/shared/finance/queries';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { BothLanguages, NumberField, SelectField, TextField } from '@/shared/forms/fields';
import { bothLanguages, shortCode, whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { EmptyList, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { schedules } from './batch-page';

/** What the school charges for, and how much each class pays. Everything billed comes from here. */
export function FeeSetupPage() {
  const t = useTranslations('Finance.setup');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'structures', label: t('structures'), content: <Structures /> },
          { value: 'categories', label: t('categories'), content: <Categories /> },
        ]}
      />
    </>
  );
}

/* ------------------------------------------------------------- Structures */

const structureKeys = ['yearId', 'classId', 'status'] as const;
const structureStates = ['draft', 'active', 'archived'] as const;
const structureTone = { draft: 'warning', active: 'success', archived: 'neutral' } as const;

interface Line {
  categoryId: string;
  amountMinor: string;
  schedule: BillingSchedule;
  dueDay: number;
}
interface StructureValues {
  name: LocalizedText;
  yearId: string;
  classId: string;
  campusId: string | null;
  groupId: string | null;
  items: Line[];
}

const chosen = () => z.string().check(z.minLength(1, 'required'));
const structureSchema = z.object({
  name: bothLanguages(),
  yearId: chosen(),
  classId: chosen(),
  campusId: z.nullable(z.string()),
  groupId: z.nullable(z.string()),
  items: z
    .array(
      z.object({
        categoryId: chosen(),
        amountMinor: taka(),
        schedule: z.enum(schedules),
        dueDay: whole(1, 28),
      }),
    )
    .check(z.minLength(1, 'required')),
});

const emptyLine: Line = { categoryId: '', amountMinor: '', schedule: 'monthly', dueDay: 10 };

function Structures() {
  const t = useTranslations('Finance.setup');
  const words = useTranslations('Finance');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const named = useNamed();
  const can = useCan();
  const options = useFinanceOptions().data;
  const list = useUrlList(structureKeys);
  const query = useStructures(list.values);
  const [form, setForm] = useState<{ round: number; open: boolean; row: FeeStructure | null }>({
    round: 0,
    open: false,
    row: null,
  });
  const edit = (row: FeeStructure | null) =>
    setForm(({ round }) => ({ round: round + 1, open: true, row }));
  const save = useChange((values: StructureValues) => {
    const body = {
      ...values,
      items: values.items.map((item) => ({ ...item, amountMinor: parseTaka(item.amountMinor)! })),
    };
    return form.row
      ? service.changeStructure(form.row.id, { ...body, version: form.row.version })
      : service.addStructure(body);
  });
  return (
    <Card>
      <ListToolbar
        filters={[
          {
            key: 'classId',
            label: words('common.class'),
            all: admin('allClasses'),
            options: named(options?.classes),
          },
          {
            key: 'yearId',
            label: admin('year'),
            all: admin('allYears'),
            options: named(options?.years),
          },
          {
            key: 'status',
            label: admin('status'),
            all: admin('allStatuses'),
            options: structureStates.map((value) => ({ value, label: t(`status.${value}`) })),
          },
        ]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      >
        {can('finance.configure') ? (
          <Button disabled={!options} onClick={() => edit(null)}>
            <Plus aria-hidden />
            {t('addStructure')}
          </Button>
        ) : null}
      </ListToolbar>
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(items) =>
          items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={Layers}
              title={t('noStructures')}
              description={t('noStructuresBody')}
            />
          ) : (
            <ul className="divide-y divide-line">
              {items.map((row) => (
                <StructureItem key={row.id} row={row} onEdit={() => edit(row)} />
              ))}
            </ul>
          )
        }
      </QueryView>
      {form.round > 0 && options ? (
        <FormDrawer<StructureValues>
          key={form.round}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          title={t(form.row ? 'editStructure' : 'addStructure')}
          description={t('structureBody')}
          schema={structureSchema}
          submitLabel={t('saveDraft')}
          values={
            form.row
              ? {
                  name: form.row.name,
                  yearId: form.row.year.id,
                  classId: form.row.class.id,
                  campusId: form.row.campus?.id ?? null,
                  groupId: form.row.group?.id ?? null,
                  items: form.row.items.map((item) => ({
                    categoryId: item.category.id,
                    amountMinor: plainTaka(item.amountMinor),
                    schedule: item.schedule,
                    dueDay: item.dueDay,
                  })),
                }
              : {
                  name: { en: '', bn: '' },
                  yearId: options.years.find(({ status }) => status === 'active')?.id ?? '',
                  classId: '',
                  campusId: null,
                  groupId: null,
                  items: [emptyLine],
                }
          }
          onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('saved')))}
        >
          <StructureFields options={options} />
        </FormDrawer>
      ) : null}
    </Card>
  );
}

function StructureItem({ row, onEdit }: { row: FeeStructure; onEdit: () => void }) {
  const t = useTranslations('Finance.setup');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  const can = useCan();
  const name = localized(row.name);
  const place = [row.year, row.class, row.campus, row.group]
    .filter((item) => item !== null)
    .map((item) => localized(item.name))
    .join(' · ');
  const move = (status: 'active' | 'archived') => () =>
    service.setStructureStatus(row.id, { version: row.version, status });
  return (
    <li className="px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">{name}</h2>
            <Badge tone={structureTone[row.status]}>{t(`status.${row.status}`)}</Badge>
          </div>
          <p className="text-label text-ink-secondary">{place}</p>
          <p className="text-label text-ink-secondary">{t('students', { count: row.students })}</p>
        </div>
        <p className="text-right max-sm:text-left">
          <span className="block text-caption text-ink-muted">{t('yearly')}</span>
          <span className="block text-lead font-semibold tabular-nums">
            {money(row.yearlyMinor)}
          </span>
        </p>
      </div>
      <ul className="mt-3 grid gap-x-8 gap-y-1 lg:grid-cols-2">
        {row.items.map((item) => (
          <li
            key={`${item.category.id}-${item.schedule}`}
            className="flex items-baseline justify-between gap-4 border-b border-line py-1.5"
          >
            <span>
              {localized(item.category.name)}
              <span className="block text-caption text-ink-muted">
                {words(`schedule.${item.schedule}`)} ·{' '}
                {t('dueDayIs', { day: format.number(item.dueDay) })}
              </span>
            </span>
            <span className="tabular-nums">{money(item.amountMinor)}</span>
          </li>
        ))}
      </ul>
      {can('finance.configure') && row.status !== 'archived' ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {row.status === 'draft' ? (
            <>
              <Button size="sm" variant="secondary" onClick={onEdit}>
                <Pencil aria-hidden />
                {t('edit')}
                <span className="sr-only">: {name}</span>
              </Button>
              <MoneyStep
                size="sm"
                label={t('activate')}
                about={name}
                icon={<CircleCheck aria-hidden />}
                title={t('activateTitle', { name })}
                description={t('activateBody')}
                facts={[row.id, row.version, 'active']}
                send={move('active')}
                done={t('activated')}
              />
            </>
          ) : null}
          <MoneyStep
            size="sm"
            variant="ghost"
            label={t('archive')}
            about={name}
            icon={<Archive aria-hidden />}
            title={t('archiveTitle', { name })}
            description={t('archiveBody')}
            facts={[row.id, row.version, 'archived']}
            send={move('archived')}
            done={t('archived')}
          />
        </div>
      ) : null}
    </li>
  );
}

function StructureFields({ options }: { options: FinanceOptions }) {
  const t = useTranslations('Finance.setup');
  const words = useTranslations('Finance');
  const admin = useTranslations('Admin.common');
  const bill = useTranslations('Finance.newInvoice');
  const format = useFormat();
  const named = useNamed();
  const { control } = useFormContext<StructureValues>();
  const items = useFieldArray({ control, name: 'items' });
  return (
    <>
      <BothLanguages name="name" label={admin('name')} />
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <SelectField
          name="yearId"
          label={admin('year')}
          required
          options={named(
            options.years.filter(({ status }) => status === 'active' || status === 'upcoming'),
          )}
        />
        <SelectField
          name="classId"
          label={words('common.class')}
          required
          options={named(options.classes)}
        />
        <SelectField
          name="campusId"
          label={words('common.campus')}
          noneLabel={admin('allCampuses')}
          options={named(options.campuses)}
        />
        <SelectField
          name="groupId"
          label={t('group')}
          noneLabel={t('allGroups')}
          options={named(options.groups)}
        />
      </div>
      {items.fields.map((field, index) => (
        <fieldset
          key={field.id}
          className="grid items-start gap-4 rounded-control border border-line p-4 sm:grid-cols-2"
        >
          <legend className="px-1 text-label font-semibold">
            {bill('line', { number: format.number(index + 1) })}
          </legend>
          <SelectField
            name={`items.${index}.categoryId`}
            label={words('common.category')}
            required
            options={named(options.categories.filter(({ status }) => status === 'active'))}
          />
          <MoneyField name={`items.${index}.amountMinor`} label={bill('amount')} required />
          <SelectField
            name={`items.${index}.schedule`}
            label={t('howOften')}
            required
            options={schedules.map((value) => ({ value, label: words(`schedule.${value}`) }))}
          />
          <NumberField
            name={`items.${index}.dueDay`}
            label={t('dueDay')}
            hint={t('dueDayHint')}
            min={1}
            max={28}
          />
          {items.fields.length > 1 ? (
            <IconButton
              label={bill('removeLine', { number: format.number(index + 1) })}
              onClick={() => items.remove(index)}
            >
              <Trash2 aria-hidden />
            </IconButton>
          ) : null}
        </fieldset>
      ))}
      {items.fields.length < 20 ? (
        <Button
          variant="secondary"
          className="justify-self-start"
          onClick={() => items.append(emptyLine)}
        >
          <Plus aria-hidden />
          {bill('addLine')}
        </Button>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------- Categories */

const categoryKinds = ['admission', 'tuition', 'examination', 'other'] as const;

interface CategoryValues {
  name: LocalizedText;
  code: string;
  kind: FeeCategoryKind;
  incomeAccountId: string;
}

const categorySchema = z.object({
  name: bothLanguages(),
  code: shortCode(),
  kind: z.enum(categoryKinds),
  incomeAccountId: chosen(),
});

function Categories() {
  const t = useTranslations('Finance.setup');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const can = useCan();
  const query = useFeeCategories();
  const accounts = useLedgerAccounts().data?.accounts;
  const [form, setForm] = useState<{ round: number; open: boolean; row: FeeCategory | null }>({
    round: 0,
    open: false,
    row: null,
  });
  const edit = (row: FeeCategory | null) =>
    setForm(({ round }) => ({ round: round + 1, open: true, row }));
  const save = useChange((values: CategoryValues) =>
    form.row
      ? service.changeCategory(form.row.id, { ...values, version: form.row.version })
      : service.addCategory(values),
  );
  const mayChange = can('finance.configure');
  return (
    <Card>
      {mayChange ? (
        <div className="flex justify-end px-4 py-4 md:px-6">
          <Button disabled={!accounts} onClick={() => edit(null)}>
            <Plus aria-hidden />
            {t('addCategory')}
          </Button>
        </div>
      ) : null}
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {(items) =>
          items.length === 0 ? (
            <EmptyList
              filtered={false}
              onClear={() => undefined}
              icon={Tags}
              title={t('noCategories')}
              description={t('noCategoriesBody')}
            />
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {items.map((row) => {
                const name = localized(row.name);
                const next = row.status === 'active' ? 'archived' : 'active';
                return (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 md:px-6"
                  >
                    <div>
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {name}
                        {row.status === 'archived' ? (
                          <Badge tone="neutral">{t('status.archived')}</Badge>
                        ) : null}
                      </p>
                      <p className="text-label text-ink-secondary">
                        {row.code} · {t(`kind.${row.kind}`)} · {localized(row.incomeAccount.name)}
                      </p>
                    </div>
                    {mayChange ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!accounts}
                          onClick={() => edit(row)}
                        >
                          <Pencil aria-hidden />
                          {t('edit')}
                          <span className="sr-only">: {name}</span>
                        </Button>
                        <MoneyStep
                          size="sm"
                          variant="ghost"
                          label={t(next === 'archived' ? 'archive' : 'restore')}
                          about={name}
                          title={t(next === 'archived' ? 'archiveTitle' : 'restoreTitle', { name })}
                          description={t(
                            next === 'archived' ? 'archiveCategoryBody' : 'restoreBody',
                          )}
                          facts={[row.id, row.version, next]}
                          send={() =>
                            service.setCategoryStatus(row.id, {
                              version: row.version,
                              status: next,
                            })
                          }
                          done={t(next === 'archived' ? 'archived' : 'restored')}
                        />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryView>
      {form.round > 0 && accounts ? (
        <FormDrawer<CategoryValues>
          key={form.round}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          title={t(form.row ? 'editCategory' : 'addCategory')}
          description={t('categoryBody')}
          schema={categorySchema}
          submitLabel={admin('save')}
          values={
            form.row
              ? {
                  name: form.row.name,
                  code: form.row.code,
                  kind: form.row.kind,
                  incomeAccountId: form.row.incomeAccount.id,
                }
              : { name: { en: '', bn: '' }, code: '', kind: 'other', incomeAccountId: '' }
          }
          onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('saved')))}
        >
          <BothLanguages name="name" label={admin('name')} />
          <TextField name="code" label={t('code')} hint={t('codeHint')} required />
          <SelectField
            name="kind"
            label={t('kindLabel')}
            required
            options={categoryKinds.map((value) => ({ value, label: t(`kind.${value}`) }))}
          />
          <SelectField
            name="incomeAccountId"
            label={t('incomeAccount')}
            required
            options={accounts
              .filter(({ type }) => type === 'income')
              .map((row) => ({ value: row.id, label: `${row.code} ${localized(row.name)}` }))}
          />
        </FormDrawer>
      ) : null}
    </Card>
  );
}
