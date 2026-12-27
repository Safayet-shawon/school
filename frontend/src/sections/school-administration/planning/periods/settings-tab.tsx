'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { periodsService } from '@/api/services/planning';
import type { SchedulingSettings } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { useChange, useSchedulingSettings } from '@/shared/academic-planning/queries';
import { CheckField, NumberField } from '@/shared/forms/fields';
import { whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { QueryView } from '@/shared/shell/query-view';

const schema = z.object({
  requireReview: z.boolean(),
  separateReviewer: z.boolean(),
  examinationsPauseLessons: z.boolean(),
  maxLessonsPerDay: whole(1, 12),
  maxLessonsInRow: whole(1, 12),
  maxLessonsPerWeek: whole(1, 60),
});
type Values = z.infer<typeof schema>;

const rules = ['requireReview', 'separateReviewer', 'examinationsPauseLessons'] as const;
const limits = ['maxLessonsPerDay', 'maxLessonsInRow', 'maxLessonsPerWeek'] as const;

/** The school's own choices. Rules are kept, limits only advise, and the page says which is which. */
export function SettingsTab() {
  const common = useTranslations('Common');
  const query = useSchedulingSettings();
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={6} label={common('loading')} />
        </Card>
      }
    >
      {(settings) => <Settings key={settings.version} settings={settings} />}
    </QueryView>
  );
}

function Settings({ settings }: { settings: SchedulingSettings }) {
  const t = useTranslations('Planning.periods');
  const words = useTranslations('Admin.common');
  const format = useFormat();
  const mayPublish = useCan()('timetables.publish');
  const [open, setOpen] = useState(false);
  const save = useChange((values: Values) =>
    periodsService.saveSettings({ ...values, version: settings.version }),
  );
  const facts = [
    {
      title: t('rules'),
      body: t('rulesHint'),
      rows: rules.map((key) => [t(key), t(settings[key] ? 'yes' : 'no')] as const),
    },
    {
      title: t('limits'),
      body: t('limitsHint'),
      rows: limits.map((key) => [t(key), format.number(settings[key])] as const),
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-4">
      {settings.sample ? (
        <Alert tone="info" title={t('sample')}>
          {t('sampleBody')}
        </Alert>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {facts.map(({ title, body, rows }) => (
          <Card key={title} aria-label={title}>
            <CardHeader title={title} description={body} />
            <dl className="divide-y divide-line border-t border-line">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 px-4 py-3 md:px-6">
                  <dt className="text-ink-secondary">{label}</dt>
                  <dd className="shrink-0 font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ))}
      </div>
      <Button onClick={() => setOpen(true)} className="justify-self-start max-sm:w-full">
        {t('changeSettings')}
      </Button>
      <FormDrawer<Values>
        key={String(open)}
        open={open}
        onOpenChange={setOpen}
        title={t('settings')}
        description={t('settingsBody')}
        submitLabel={words('saveChanges')}
        schema={schema}
        values={Object.fromEntries([...rules, ...limits].map((key) => [key, settings[key]]))}
        onSubmit={async (values) => {
          await save.mutateAsync(values);
          toast.success(words('saved'));
        }}
      >
        <fieldset>
          <legend className="font-semibold">{t('rules')}</legend>
          {rules
            // Whoever may not publish cannot decide that nobody has to review either.
            .filter((key) => mayPublish || key === 'examinationsPauseLessons')
            .map((key) => (
              <CheckField key={key} name={key} label={t(key)} hint={t(`${key}Hint`)} />
            ))}
        </fieldset>
        <fieldset className="grid gap-5">
          <legend className="mb-3 font-semibold">{t('limits')}</legend>
          {limits.map((key) => (
            <NumberField
              key={key}
              name={key}
              label={t(key)}
              min={1}
              max={key === 'maxLessonsPerWeek' ? 60 : 12}
            />
          ))}
        </fieldset>
      </FormDrawer>
    </div>
  );
}
