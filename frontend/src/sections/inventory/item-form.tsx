'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { stockService as service } from '@/api/services/inventory';
import type { ItemKind, RecordStatus, StockItem } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { parseTaka, plainTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { MoneyField } from '@/shared/finance/money-field';
import { useNamed } from '@/shared/finance/use-scope-filters';
import {
  BothLanguages,
  NumberField,
  RadioField,
  SelectField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { bothLanguages, choice, optionalText, text, whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { maybeTaka, most } from './line-fields';
import { itemKinds, useChoices } from './names';
import { useStockSetup } from './queries';

interface Values {
  name: { en: string; bn: string };
  sku: string;
  barcode: string;
  categoryId: string;
  unitId: string;
  kind: ItemKind;
  price: string;
  reorderLevel: number;
  reorderQuantity: number;
  status: RecordStatus;
}

const schema = z
  .object({
    name: bothLanguages(),
    sku: text(40),
    barcode: optionalText(40),
    categoryId: choice(),
    unitId: choice(),
    kind: z.enum(itemKinds),
    price: maybeTaka(),
    reorderLevel: whole(0, most),
    reorderQuantity: whole(0, most),
    status: z.enum(['active', 'archived']),
  })
  .check(
    z.refine((value) => value.kind !== 'resale' || Boolean(value.price.trim()), {
      error: 'required',
      path: ['price'],
    }),
  );

/** A new item, or a change to one. How many there are never changes here. */
export function ItemForm({
  item,
  open,
  onOpenChange,
}: {
  item?: StockItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Inventory.itemForm');
  const states = useTranslations('Inventory.status');
  const choices = useChoices();
  const named = useNamed();
  const setup = useStockSetup().data;
  const save = useChange((values: Values) => {
    const body = {
      name: values.name,
      sku: values.sku,
      barcode: values.barcode || null,
      categoryId: values.categoryId,
      unitId: values.unitId,
      kind: values.kind,
      priceMinor: values.price.trim() ? parseTaka(values.price) : null,
      reorderLevel: values.reorderLevel,
      reorderQuantity: values.reorderQuantity,
    };
    return item
      ? service.changeItem(item.id, { ...body, status: values.status, version: item.version })
      : service.addItem(body);
  });
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t(item ? 'edit' : 'add')}
      description={t('about')}
      schema={schema}
      values={{
        name: item?.name ?? { en: '', bn: '' },
        sku: item?.sku ?? '',
        barcode: item?.barcode ?? '',
        categoryId: item?.category.id ?? '',
        unitId: item?.unit.id ?? '',
        kind: item?.kind ?? 'supply',
        price: item?.priceMinor ? plainTaka(item.priceMinor) : '',
        reorderLevel: item?.reorderLevel ?? 0,
        reorderQuantity: item?.reorderQuantity ?? 0,
        status: item?.status ?? 'active',
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('saved'));
      }}
    >
      <BothLanguages name="name" label={t('name')} />
      <RadioField
        name="kind"
        label={t('kind')}
        required
        options={choices.itemKinds.map(({ value, label, detail }) => ({
          value,
          label,
          hint: detail,
        }))}
      />
      <TwoColumns>
        <TextField name="sku" label={t('sku')} hint={t('skuHint')} required />
        <TextField name="barcode" label={t('barcode')} hint={t('barcodeHint')} />
        <SelectField
          name="categoryId"
          label={t('category')}
          required
          options={named(setup?.categories)}
        />
        <SelectField name="unitId" label={t('unit')} required options={named(setup?.units)} />
        <MoneyField name="price" label={t('price')} hint={t('priceHint')} />
        <NumberField name="reorderLevel" label={t('level')} hint={t('levelHint')} min={0} />
        <NumberField name="reorderQuantity" label={t('reorder')} hint={t('reorderHint')} min={0} />
        {item ? (
          <SelectField
            name="status"
            label={t('status')}
            hint={t('statusHint')}
            required
            options={(['active', 'archived'] as const).map((value) => ({
              value,
              label: states(value),
            }))}
          />
        ) : null}
      </TwoColumns>
    </FormDrawer>
  );
}
