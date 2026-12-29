'use client';

import { Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { staffService as service } from '@/api/services/staff';
import type { LocalizedText, PayComponent } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BothLanguages, RadioField, SelectField } from '@/shared/forms/fields';
import { bothLanguages } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard } from '@/shared/staff/parts';
import { usePayComponents } from '@/shared/staff/queries';

interface Values {
  name: LocalizedText;
  kind: 'allowance' | 'deduction';
  status: 'active' | 'archived';
}
const schema = z.object({
  name: bothLanguages(),
  kind: z.enum(['allowance', 'deduction']),
  status: z.enum(['active', 'archived']),
});

/** What a salary can be made of. The amounts stand with each person, not here. */
export function SalarySetupPage() {
  const t = useTranslations('Hr.setup');
  const admin = useTranslations('Admin.common');
  const status = useTranslations('Admin.status');
  const localized = useLocalized();
  const keyFor = useSubmissionKey();
  const query = usePayComponents();
  const [form, setForm] = useState<{ round: number; open: boolean; row: PayComponent | null }>({
    round: 0,
    open: false,
    row: null,
  });
  const edit = (row: PayComponent | null) =>
    setForm(({ round }) => ({ round: round + 1, open: true, row }));
  const { row } = form;
  const save = useChange((values: Values) => {
    if (!row) {
      const facts = { name: values.name, kind: values.kind };
      return service.addComponent({ ...facts, submissionKey: keyFor(facts) });
    }
    const facts = { name: values.name, status: values.status, version: row.version };
    return service.changeComponent(row.id, { ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          query.data?.may.edit ? (
            <Button size="lg" className="max-sm:w-full" onClick={() => edit(null)}>
              <Plus aria-hidden />
              {t('add')}
            </Button>
          ) : null
        }
      />
      <QueryView query={query} loading={<LoadingCard />}>
        {({ items, may }) => (
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {(['allowance', 'deduction'] as const).map((kind) => (
              <Card key={kind}>
                <CardHeader title={t(`${kind}s`)} description={t(`${kind}sBody`)} />
                <ul className="divide-y divide-line border-t border-line">
                  {items
                    .filter((item) => item.kind === kind)
                    .map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6"
                      >
                        <span className="flex flex-wrap items-center gap-2 font-semibold">
                          {localized(item.name)}
                          {item.status === 'archived' ? <Badge>{status('archived')}</Badge> : null}
                        </span>
                        {may.edit ? (
                          <Button size="sm" variant="secondary" onClick={() => edit(item)}>
                            <Pencil aria-hidden />
                            {admin('edit')}
                            <span className="sr-only">: {localized(item.name)}</span>
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  {items.some((item) => item.kind === kind) ? null : (
                    <li className="px-4 py-4 text-ink-secondary md:px-6">{t('none')}</li>
                  )}
                </ul>
              </Card>
            ))}
          </div>
        )}
      </QueryView>
      {form.round > 0 ? (
        <FormDrawer<Values>
          key={form.round}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          title={t(row ? 'edit' : 'add')}
          description={t('formBody')}
          schema={schema}
          values={{
            name: row?.name ?? { en: '', bn: '' },
            kind: row?.kind ?? 'allowance',
            status: row?.status ?? 'active',
          }}
          onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('saved')))}
        >
          <BothLanguages name="name" label={admin('name')} />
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
          ) : (
            <RadioField
              name="kind"
              label={t('kind')}
              required
              columns="sm:grid-cols-2"
              options={(['allowance', 'deduction'] as const).map((value) => ({
                value,
                label: t(value),
                hint: t(`${value}sBody`),
              }))}
            />
          )}
        </FormDrawer>
      ) : null}
    </>
  );
}
