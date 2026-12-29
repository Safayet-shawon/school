'use client';

import { Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { stockService as service } from '@/api/services/inventory';
import type { RecordStatus, StockListEntry, StockLocation } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { BothLanguages, RadioField } from '@/shared/forms/fields';
import { bothLanguages } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { StatusBadge } from './badges';
import { LoadingCard } from './parts';
import { useStockSetup } from './queries';

type Kind = 'locations' | 'categories' | 'units';
type Entry = StockListEntry & Partial<Pick<StockLocation, 'kind' | 'status'>>;

/** The short lists behind every item: where it stands, what it belongs to and how it is counted. */
export function SetupPage() {
  const t = useTranslations('Inventory.setup');
  const localized = useLocalized();
  const can = useCan();
  const query = useStockSetup();
  const [editing, setEditing] = useState<{ kind: Kind; entry?: Entry } | null>(null);
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView query={query} loading={<LoadingCard />}>
        {(data) => (
          <div className="grid items-start gap-4 lg:grid-cols-3">
            {(['locations', 'categories', 'units'] as const).map((kind) => (
              <Card key={kind}>
                <CardHeader
                  title={t(kind)}
                  description={t(`${kind}Body`)}
                  action={
                    can('inventory.manage') ? (
                      <Button size="sm" variant="secondary" onClick={() => setEditing({ kind })}>
                        <Plus aria-hidden />
                        {t('add')}
                        <span className="sr-only">: {t(kind)}</span>
                      </Button>
                    ) : null
                  }
                />
                <ul className="divide-y divide-line border-t border-line">
                  {(data[kind] as Entry[]).map((entry) => (
                    <li
                      key={entry.id}
                      className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 md:px-6"
                    >
                      <span>
                        <span className="block font-semibold">{localized(entry.name)}</span>
                        {entry.kind ? (
                          <span className="block text-label text-ink-secondary">
                            {t(`kinds.${entry.kind}`)}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex items-center gap-2">
                        {entry.status === 'archived' ? <StatusBadge status="archived" /> : null}
                        {can('inventory.manage') ? (
                          <IconButton
                            label={t('change', { name: localized(entry.name) })}
                            onClick={() => setEditing({ kind, entry })}
                          >
                            <Pencil aria-hidden />
                          </IconButton>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </QueryView>
      {editing ? <EntryForm {...editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

interface Values {
  name: { en: string; bn: string };
  kind: StockLocation['kind'];
  status: RecordStatus;
}
const schema = z.object({
  name: bothLanguages(),
  kind: z.enum(['warehouse', 'shop']),
  status: z.enum(['active', 'archived']),
});

function EntryForm({ kind, entry, onClose }: { kind: Kind; entry?: Entry; onClose: () => void }) {
  const t = useTranslations('Inventory.setup');
  const states = useTranslations('Inventory.status');
  const save = useChange(({ name, ...place }: Values) => {
    if (kind === 'locations') {
      return entry
        ? service.changeLocation(entry.id, { name, ...place, version: entry.version })
        : service.addLocation({ name, kind: place.kind });
    }
    if (kind === 'categories') {
      return entry
        ? service.changeCategory(entry.id, { name, version: entry.version })
        : service.addCategory({ name });
    }
    return entry
      ? service.changeUnit(entry.id, { name, version: entry.version })
      : service.addUnit({ name });
  });
  return (
    <FormDrawer<Values>
      open
      onOpenChange={onClose}
      title={t(entry ? 'changeOf' : 'addTo', { list: t(kind) })}
      schema={schema}
      values={{
        name: entry?.name ?? { en: '', bn: '' },
        kind: entry?.kind ?? 'warehouse',
        status: entry?.status ?? 'active',
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('saved'));
      }}
    >
      <BothLanguages name="name" label={t('name')} />
      {kind === 'locations' ? (
        <RadioField
          name="kind"
          label={t('kind')}
          required
          options={(['warehouse', 'shop'] as const).map((value) => ({
            value,
            label: t(`kinds.${value}`),
            hint: t(`kindHints.${value}`),
          }))}
        />
      ) : null}
      {kind === 'locations' && entry ? (
        <RadioField
          name="status"
          label={t('status')}
          required
          columns="sm:grid-cols-2"
          options={(['active', 'archived'] as const).map((value) => ({
            value,
            label: states(value),
          }))}
        />
      ) : null}
    </FormDrawer>
  );
}
