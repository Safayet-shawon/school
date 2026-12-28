'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueries } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FormProvider, useForm, useWatch, type Resolver } from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem, type ApiProblem } from '@/api/problem';
import { procurementService as service, stockService } from '@/api/services/inventory';
import type { Department, Requisition, StockItem, StockItemDetail } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { useRouter } from '@/i18n/navigation';
import { parseTaka, plainTaka, sumOf } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField, taka } from '@/shared/finance/money-field';
import { BackLink } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import {
  DateField,
  NumberField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { day, text, whole } from '@/shared/forms/schemas';
import { ProblemAlert } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { LineFields, lineItem, most, type LineItem } from './line-fields';
import { departments, useChoices } from './names';
import { LoadingCard, refOf, Trail } from './parts';
import { useInventoryKeys, useRequisition } from './queries';

interface Line {
  item: LineItem;
  quantity: number;
  estimate: string;
}
interface Values {
  department: string;
  costCentre: string;
  purpose: string;
  neededOn: string;
  lines: Line[];
}
const schema = z.object({
  department: z.enum(departments, 'required'),
  costCentre: text(40),
  purpose: text(500),
  neededOn: day(),
  lines: z
    .array(z.object({ item: lineItem, quantity: whole(1, most), estimate: taka() }))
    .check(z.minLength(1, 'nothing_chosen')),
});

const lineOf = ({ item, lastCostMinor }: StockItemDetail): Line => ({
  item: refOf(item),
  quantity: Math.max(1, item.reorderQuantity),
  estimate: lastCostMinor ? plainTaka(lastCostMinor) : '',
});

/** A new purchase request. Coming from a low-stock warning, the goods are already on it. */
export function NewRequisitionPage({ itemIds }: { itemIds: readonly string[] }) {
  const keys = useInventoryKeys();
  const items = useQueries({
    queries: itemIds.map((id) => ({
      queryKey: keys.one('items', id),
      queryFn: () => stockService.item(id),
    })),
  });
  // An item that cannot be read any more is left out. The person sees the list and can add to it.
  if (items.some((query) => query.isPending)) return <LoadingCard />;
  const lines = items.flatMap(({ data }) => (data ? [lineOf(data)] : []));
  return (
    <RequisitionForm
      values={{
        department: lines.length > 0 ? 'shop' : '',
        costCentre: '',
        purpose: '',
        neededOn: '',
        lines,
      }}
    />
  );
}

export function EditRequisitionPage({ requisitionId }: { requisitionId: string }) {
  const query = useRequisition(requisitionId);
  return (
    <QueryView page query={query} loading={<LoadingCard />}>
      {(row) => (
        <RequisitionForm
          key={row.version}
          row={row}
          values={{
            department: row.department,
            costCentre: row.costCentre,
            purpose: row.purpose,
            neededOn: row.neededOn,
            lines: row.lines.map(({ item, quantity, estimatedUnitMinor }) => ({
              item,
              quantity,
              estimate: plainTaka(estimatedUnitMinor),
            })),
          }}
        />
      )}
    </QueryView>
  );
}

function RequisitionForm({ row, values }: { row?: Requisition; values: Values }) {
  const t = useTranslations('Inventory.requisitions');
  const words = useTranslations('Inventory.lines');
  const common = useTranslations('Common');
  const choices = useChoices();
  const money = useMoney();
  const router = useRouter();
  const keys = useInventoryKeys();
  const keyFor = useSubmissionKey();
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema) as unknown as Resolver<Values>,
    defaultValues: values,
  });
  const lines = useWatch({ control: form.control, name: 'lines' });
  const total = sumOf(
    lines,
    ({ quantity, estimate }) =>
      (Number.isInteger(quantity) ? quantity : 0) * (parseTaka(estimate) ?? 0),
  );
  const save = useChange(
    (typed: Values) => {
      const facts = {
        department: typed.department as Department,
        costCentre: typed.costCentre,
        purpose: typed.purpose,
        neededOn: typed.neededOn,
        lines: typed.lines.map(({ item, quantity, estimate }) => ({
          itemId: item.id,
          quantity,
          estimatedUnitMinor: parseTaka(estimate) ?? 0,
        })),
      };
      const body = { ...facts, submissionKey: keyFor([facts, row?.version]) };
      return row
        ? service.changeRequisition(row.id, { ...body, version: row.version })
        : service.addRequisition(body);
    },
    (saved) => keys.one('requisitions', saved.id),
  );
  const submit = form.handleSubmit(async (typed) => {
    setProblem(null);
    try {
      const saved = await save.mutateAsync(typed);
      form.reset(typed);
      toast.success(t('saved', { number: saved.number }));
      router.push(`/inventory/requisitions/${saved.id}`);
    } catch (error) {
      const found = toProblem(error);
      setProblem(found);
      for (const [field, code] of Object.entries(found.fields)) {
        form.setError(field as 'purpose', { type: 'server', message: code });
      }
    }
  });
  const back = row ? `/inventory/requisitions/${row.id}` : '/inventory/requisitions';
  return (
    <>
      <BackLink href={back}>{t('back')}</BackLink>
      <PageHeader title={t(row ? 'edit' : 'add')} description={t('formBody')} />
      <Trail now="request" />
      <Card className="max-w-3xl px-4 py-5 md:px-6">
        <FormProvider {...form}>
          <LeaveGuard
            active={form.formState.isDirty && !save.isSuccess}
            onLeave={() => form.reset()}
          />
          <form noValidate onSubmit={submit} className="grid gap-5">
            {problem ? <ProblemAlert problem={problem} /> : null}
            <TwoColumns>
              <SelectField
                name="department"
                label={t('department')}
                required
                options={choices.departments}
              />
              <TextField
                name="costCentre"
                label={t('costCentre')}
                hint={t('costCentreHint')}
                required
              />
            </TwoColumns>
            <TextAreaField
              name="purpose"
              label={t('purpose')}
              hint={t('purposeHint')}
              required
              most={500}
            />
            <DateField name="neededOn" label={t('neededOn')} className="sm:max-w-64" />
            <LineFields<Line>
              start={(item: StockItem) => ({
                quantity: Math.max(1, item.reorderQuantity),
                estimate: '',
              })}
            >
              {(index) => (
                <TwoColumns>
                  <NumberField name={`lines.${index}.quantity`} label={words('quantity')} min={1} />
                  <MoneyField name={`lines.${index}.estimate`} label={t('unitEstimate')} required />
                </TwoColumns>
              )}
            </LineFields>
            <p className="flex flex-wrap justify-between gap-2 border-t border-line pt-4 text-lead font-semibold">
              {t('estimate')}
              <output className="tabular-nums">{money(total)}</output>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="lg" loading={save.isPending} className="max-sm:w-full">
                {t('save')}
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="max-sm:w-full"
                onClick={() => router.push(back)}
              >
                {common('cancel')}
              </Button>
            </div>
          </form>
        </FormProvider>
      </Card>
    </>
  );
}
