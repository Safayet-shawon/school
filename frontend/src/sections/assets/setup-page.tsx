'use client';

import { Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { assetsService as service } from '@/api/services/assets';
import type { AssetCategory, AssetSettings, LocalizedText, RecordStatus } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { Facts } from '@/shared/forms/facts';
import {
  BothLanguages,
  NumberField,
  RadioField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { bothLanguages, text, whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard } from './parts';
import { useAssetSetup } from './queries';

/** What the school decides for itself: its categories, its tags and how often it looks. */
export function SetupPage() {
  const t = useTranslations('Assets.setup');
  const localized = useLocalized();
  const can = useCan();
  const query = useAssetSetup();
  const [editing, setEditing] = useState<AssetCategory | 'new' | 'rules' | null>(null);
  const manages = can('assets.manage') && can('assets.view');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView query={query} loading={<LoadingCard />}>
        {({ settings, categories, campuses, rooms }) => (
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <Card>
              <CardHeader
                title={t('categories')}
                description={t('categoriesBody')}
                action={
                  manages ? (
                    <Button variant="secondary" onClick={() => setEditing('new')}>
                      <Plus aria-hidden />
                      {t('add')}
                    </Button>
                  ) : null
                }
              />
              <ul className="divide-y divide-line border-t border-line">
                {categories.map((row) => (
                  <li
                    key={row.id}
                    className="flex min-h-16 items-center justify-between gap-3 px-4 py-2 md:px-6"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">{localized(row.name)}</p>
                      <p className="text-label text-ink-secondary">
                        {t('count', { count: row.assets })} ·{' '}
                        {row.usefulLifeMonths === null
                          ? t('noLife')
                          : t('lifeOf', {
                              count: row.usefulLifeMonths,
                              percent: row.residualPercent,
                            })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {row.status === 'archived' ? <Badge>{t('states.archived')}</Badge> : null}
                      {manages ? (
                        <IconButton
                          label={t('edit', { name: localized(row.name) })}
                          onClick={() => setEditing(row)}
                        >
                          <Pencil aria-hidden />
                        </IconButton>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
            <div className="grid gap-6">
              <Card>
                <CardHeader
                  title={t('rules')}
                  action={
                    manages ? (
                      <Button variant="secondary" onClick={() => setEditing('rules')}>
                        {t('change')}
                        <span className="sr-only">: {t('rules')}</span>
                      </Button>
                    ) : null
                  }
                />
                <div className="px-4 pb-4 md:px-6">
                  <Facts
                    items={[
                      [t('prefix'), settings.tagPrefix],
                      [t('every'), t('everyValue', { count: settings.verifyEveryMonths })],
                    ]}
                  />
                </div>
              </Card>
              <Card>
                <CardHeader title={t('places')} description={t('placesBody')} />
                <div className="px-4 pb-4 md:px-6">
                  <Facts
                    items={campuses.map((campus) => [
                      localized(campus.name),
                      t('roomCount', {
                        count: rooms.filter(({ campusId }) => campusId === campus.id).length,
                      }),
                    ])}
                  />
                </div>
              </Card>
            </div>
            {editing === 'rules' ? (
              <RulesForm settings={settings} onClose={() => setEditing(null)} />
            ) : editing ? (
              <CategoryForm
                category={editing === 'new' ? undefined : editing}
                onClose={() => setEditing(null)}
              />
            ) : null}
          </div>
        )}
      </QueryView>
    </>
  );
}

interface CategoryValues {
  name: LocalizedText;
  life: string;
  residualPercent: number;
  status: RecordStatus;
}

function CategoryForm({ category, onClose }: { category?: AssetCategory; onClose: () => void }) {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const keyFor = useSubmissionKey();
  const save = useChange(({ name, life, residualPercent, status }: CategoryValues) => {
    const values = {
      name,
      residualPercent,
      usefulLifeMonths: life.trim() === '' ? null : Number(life),
    };
    const submissionKey = keyFor([category?.version, values, status]);
    return category
      ? service.changeCategory(category.id, {
          ...values,
          status,
          version: category.version,
          submissionKey,
        })
      : service.addCategory({ ...values, submissionKey });
  });
  return (
    <FormDrawer<CategoryValues>
      open
      onOpenChange={onClose}
      title={category ? t('setup.edit', { name: localized(category.name) }) : t('setup.add')}
      description={t('setup.categoriesBody')}
      schema={z.object({
        name: bothLanguages(),
        life: z
          .string()
          .check(
            z.refine(
              (value) =>
                value.trim() === '' ||
                (/^\d{1,3}$/.test(value.trim()) && Number(value) >= 1 && Number(value) <= 600),
              'number',
            ),
          ),
        residualPercent: whole(0, 100),
        status: z.enum(['active', 'archived']),
      })}
      values={{
        name: category?.name ?? { en: '', bn: '' },
        life: category?.usefulLifeMonths ? String(category.usefulLifeMonths) : '',
        residualPercent: category?.residualPercent ?? 0,
        status: category?.status ?? 'active',
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('form.saved'));
      }}
    >
      <BothLanguages name="name" label={t('setup.name')} />
      <TwoColumns>
        <TextField
          name="life"
          label={t('setup.life')}
          hint={t('setup.lifeHint')}
          inputMode="numeric"
        />
        <NumberField name="residualPercent" label={t('setup.residual')} min={0} max={100} />
      </TwoColumns>
      {category ? (
        <RadioField
          name="status"
          label={t('setup.state')}
          required
          columns="sm:grid-cols-2"
          options={(['active', 'archived'] as const).map((value) => ({
            value,
            label: t(`setup.states.${value}`),
          }))}
        />
      ) : null}
    </FormDrawer>
  );
}

interface RulesValues {
  tagPrefix: string;
  verifyEveryMonths: number;
}

function RulesForm({ settings, onClose }: { settings: AssetSettings; onClose: () => void }) {
  const t = useTranslations('Assets');
  const keyFor = useSubmissionKey();
  const save = useChange((values: RulesValues) =>
    service.changeSettings({
      ...values,
      version: settings.version,
      submissionKey: keyFor([settings.version, values]),
    }),
  );
  return (
    <FormDrawer<RulesValues>
      open
      onOpenChange={onClose}
      title={t('setup.rules')}
      schema={z.object({ tagPrefix: text(10), verifyEveryMonths: whole(1, 60) })}
      values={{
        tagPrefix: settings.tagPrefix,
        verifyEveryMonths: settings.verifyEveryMonths,
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('form.saved'));
      }}
    >
      <TextField
        name="tagPrefix"
        label={t('setup.prefix')}
        hint={t('setup.prefixHint')}
        required
        most={10}
      />
      <NumberField name="verifyEveryMonths" label={t('setup.every')} min={1} max={60} />
    </FormDrawer>
  );
}
