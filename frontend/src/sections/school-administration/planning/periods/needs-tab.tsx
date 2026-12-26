'use client';

import { ListChecks } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { periodsService } from '@/api/services/planning';
import type { AcademicReference, WeeklyNeed } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange, useWeeklyNeeds } from '@/shared/academic-planning/queries';
import { NumberField } from '@/shared/forms/fields';
import { whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { EmptyList, ListToolbar, type FilterValues } from '@/shared/records/list-tools';
import type { Lookup } from '@/shared/records/reference';
import { useYearFilter } from '@/shared/records/use-year-filter';
import { QueryView } from '@/shared/shell/query-view';

/** An empty box means that the school recommends nothing beyond what is required. */
const schema = z
  .object({
    requiredPeriods: whole(0, 30),
    recommendedPeriods: z.union([z.nan(), whole(0, 30)]),
  })
  .check(
    z.refine(
      (value) =>
        Number.isNaN(value.recommendedPeriods) || value.recommendedPeriods >= value.requiredPeriods,
      { error: 'below_required', path: ['recommendedPeriods'] },
    ),
  );
type Values = z.infer<typeof schema>;

/** How many lessons a week each subject must have, and how many the school would like. */
export function NeedsTab({ reference, lookup }: { reference: AcademicReference; lookup: Lookup }) {
  const t = useTranslations('Planning.periods');
  const words = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const { filter, initial } = useYearFilter(reference);
  const [values, setValues] = useState<FilterValues>(initial);
  const [editing, setEditing] = useState<WeeklyNeed | null>(null);
  const [open, setOpen] = useState(false);
  const query = useWeeklyNeeds(values.yearId);
  const save = useChange(({ need, next }: { need: WeeklyNeed; next: Values }) =>
    periodsService.saveNeed(need.mappingId, {
      version: need.version,
      requiredPeriods: next.requiredPeriods,
      recommendedPeriods: Number.isNaN(next.recommendedPeriods) ? null : next.recommendedPeriods,
    }),
  );
  const name = editing
    ? `${localized(editing.class.name)}, ${localized(editing.subject.name)}`
    : '';
  return (
    <Card aria-label={t('needs')}>
      <p className="max-w-3xl px-4 pt-4 text-label text-ink-secondary md:px-6">{t('needsHint')}</p>
      <ListToolbar
        filters={[
          filter,
          {
            key: 'classId',
            label: t('class'),
            all: words('allClasses'),
            options: lookup.options('classes'),
          },
        ]}
        values={values}
        onChange={(key, value) => setValues((now) => ({ ...now, [key]: value }))}
      />
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(needs) => {
          const rows = needs.filter((row) => !values.classId || row.class.id === values.classId);
          return rows.length === 0 ? (
            <EmptyList
              filtered={Boolean(values.classId)}
              onClear={() => setValues((now) => ({ ...now, classId: undefined }))}
              icon={ListChecks}
              title={t('noNeeds')}
              description={t('noNeedsBody')}
            />
          ) : (
            <DataTable
              caption={t('needs')}
              rows={rows}
              getKey={(row) => row.mappingId}
              columns={[
                {
                  key: 'subject',
                  header: t('subject'),
                  role: 'lead',
                  cell: (row) => (
                    <>
                      <span className="block font-semibold">{localized(row.subject.name)}</span>
                      <span className="block text-caption text-ink-muted">
                        {localized(row.class.name)}
                      </span>
                    </>
                  ),
                },
                {
                  key: 'required',
                  header: t('required'),
                  align: 'end',
                  cell: (row) => format.number(row.requiredPeriods),
                },
                {
                  key: 'recommended',
                  header: t('recommended'),
                  align: 'end',
                  cell: (row) =>
                    row.recommendedPeriods === null ? (
                      <span className="text-ink-muted">{words('notSet')}</span>
                    ) : (
                      format.number(row.recommendedPeriods)
                    ),
                },
                {
                  key: 'action',
                  header: words('actions'),
                  role: 'action',
                  align: 'end',
                  cell: (row) =>
                    row.mayChange ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="max-md:w-full"
                        onClick={() => {
                          setEditing(row);
                          setOpen(true);
                        }}
                      >
                        {words('edit')}
                        <span className="sr-only">
                          : {localized(row.class.name)}, {localized(row.subject.name)}
                        </span>
                      </Button>
                    ) : null,
                },
              ]}
            />
          );
        }}
      </QueryView>
      {editing ? (
        <FormDrawer<Values>
          key={`${editing.mappingId} ${editing.version} ${open}`}
          open={open}
          onOpenChange={setOpen}
          title={name}
          description={t('needsBody')}
          schema={schema}
          values={{
            requiredPeriods: editing.requiredPeriods,
            recommendedPeriods: editing.recommendedPeriods ?? NaN,
          }}
          onSubmit={async (next) => {
            await save.mutateAsync({ need: editing, next });
            toast.success(words('savedNamed', { name }));
          }}
        >
          <NumberField
            name="requiredPeriods"
            label={t('required')}
            hint={t('requiredHint')}
            min={0}
            max={30}
          />
          <NumberField
            name="recommendedPeriods"
            label={t('recommended')}
            hint={t('recommendedHint')}
            min={0}
            max={30}
          />
        </FormDrawer>
      ) : null}
    </Card>
  );
}
