'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';
import { get, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import type { ItemKind, ItemRef, StockItem } from '@/api/types';
import { IconButton } from '@/design-system/components/button';
import { FieldError } from '@/design-system/components/field';
import { SearchInput } from '@/design-system/components/input';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { parseTaka } from '@/platform/finance/money';
import { NumberField } from '@/shared/forms/fields';
import { useErrorText } from '@/shared/forms/use-error-text';
import { useSettled } from '@/shared/records/use-settled';
import { ItemName, refOf } from './parts';
import { useStockItems } from './queries';

export const most = 1_000_000;

/** What a form remembers of an item: enough to show it. Only its ID is sent. */
export type LineItem = ItemRef;
export const lineItem = z.custom<LineItem>();
/** Taka that may stay empty. What is typed has to be an amount. */
export const maybeTaka = () =>
  z.string().check(z.refine((text) => !text.trim() || parseTaka(text) !== null, 'amount'));

/** Finds an item by name, code or barcode. Choosing one hands it over and empties the box. */
export function ItemSearch({
  label,
  hint,
  kind,
  taken = [],
  onChoose,
}: {
  label: string;
  hint?: string;
  kind?: ItemKind;
  /** Already on the paper, so not offered again. */
  taken?: readonly string[];
  onChoose: (item: StockItem) => void;
}) {
  const t = useTranslations('Inventory.lines');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const [typed, setTyped] = useState('');
  const q = useSettled(typed.trim());
  const query = useStockItems(
    { q, page: 1, pageSize: 8, status: 'active', ...(kind ? { kind } : {}) },
    q.length > 0,
  );
  const id = useId();
  const found = q ? (query.data?.items ?? []).filter((item) => !taken.includes(item.id)) : [];
  const choose = (item: StockItem) => {
    onChoose(item);
    setTyped('');
  };
  return (
    <div>
      <p id={id} className="mb-1.5 text-label font-semibold">
        {label}
      </p>
      <SearchInput
        value={typed}
        onValueChange={setTyped}
        label={label}
        placeholder={t('searchHint')}
        clearLabel={admin('clearSearch')}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          // Enter chooses here. It must not send the whole form.
          event.preventDefault();
          if (found[0] && typed.trim() === q) choose(found[0]);
        }}
      />
      {hint ? <p className="mt-1.5 text-caption text-ink-muted">{hint}</p> : null}
      <div role="status" className="text-label text-ink-secondary">
        {q && query.isSuccess && !query.isPlaceholderData && found.length === 0 ? (
          <p className="pt-2">{t('nothingFound')}</p>
        ) : null}
      </div>
      {found.length > 0 ? (
        <ul
          aria-labelledby={id}
          className="mt-2 divide-y divide-line rounded-control border border-line"
        >
          {found.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => choose(item)}
                className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-primary-soft"
              >
                <span className="min-w-0">
                  <span className="block font-semibold">{localized(item.name)}</span>
                  <span className="block text-caption text-ink-secondary">
                    {item.sku} · {t('available', { count: format.number(item.available) })}
                  </span>
                </span>
                <Plus className="size-5 shrink-0 text-primary" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

interface LineFieldsProps<Line> {
  /** What a line starts with, next to its item. */
  start: (item: StockItem) => Omit<Line, 'item'>;
  hint?: string;
  /** Everything after the name. Left out, a line only asks how many. */
  children?: (index: number) => ReactNode;
}

/** The lines of a paper. The form keeps them under `lines`, each with the item it is about. */
export function LineFields<Line extends { item: LineItem }>({
  start,
  hint,
  children,
}: LineFieldsProps<Line>) {
  const t = useTranslations('Inventory.lines');
  const localized = useLocalized();
  const words = useErrorText();
  const { control, formState } = useFormContext<{ lines: { item: LineItem }[] }>();
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const lines = useWatch({ control, name: 'lines' });
  const found = get(formState.errors, 'lines') as
    { message?: string; root?: { message?: string } } | undefined;
  return (
    <fieldset className="grid gap-4">
      <legend className="mb-2 text-label font-semibold">{t('title')}</legend>
      <ItemSearch
        label={t('add')}
        hint={hint}
        taken={lines.map(({ item }) => item.id)}
        onChoose={(item) => append({ item: refOf(item), ...start(item) })}
      />
      {fields.length > 0 ? (
        <ul className="grid gap-3">
          {fields.map((field, index) => (
            <li key={field.id} className="rounded-control border border-line p-3">
              <div className="mb-2 flex items-start justify-between gap-2">
                <ItemName item={field.item} />
                <IconButton
                  label={t('remove', { name: localized(field.item.name) })}
                  onClick={() => remove(index)}
                >
                  <Trash2 aria-hidden />
                </IconButton>
              </div>
              {children ? (
                children(index)
              ) : (
                <NumberField name={`lines.${index}.quantity`} label={t('quantity')} min={1} />
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <FieldError message={words(found?.message ?? found?.root?.message)} />
    </fieldset>
  );
}
