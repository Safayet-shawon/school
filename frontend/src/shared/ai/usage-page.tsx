'use client';

import { Save } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { aiService } from '@/api/services/ai';
import type { AiAllowance, AiScenario, AiSettings, AiUsage } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { RadioCards } from '@/design-system/components/choice';
import { DataTable } from '@/design-system/components/data-table';
import { Field } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useErrorText } from '@/shared/forms/use-error-text';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { DemoNotice } from './parts';
import { useAiKeys, useAiSettings, useAiUsage } from './queries';

/** How much of a limit is gone. What running work holds back counts as gone. */
export function AllowanceMeter({ label, allowance }: { label: string; allowance: AiAllowance }) {
  const t = useTranslations('Ai.usage');
  const format = useFormat();
  const { used, reserved, limit, remaining } = allowance;
  const taken = limit === 0 ? 100 : Math.min(100, ((used + reserved) / limit) * 100);
  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-label text-ink-secondary">{label}</span>
        <span className="font-semibold tabular-nums">
          {t('left', { remaining: format.number(remaining), limit: format.number(limit) })}
        </span>
      </p>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.max(1, limit)}
        aria-valuenow={Math.min(used + reserved, Math.max(1, limit))}
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-sunken"
      >
        <span
          className={`block h-full rounded-full ${remaining === 0 ? 'bg-warning' : 'bg-primary'}`}
          style={{ width: `${taken}%` }}
        />
      </div>
      <p className="mt-1.5 text-label text-ink-secondary">
        {t('usedOf', { used: format.number(used) })}
        {reserved > 0 ? ` · ${t('reserved', { reserved: format.number(reserved) })}` : ''}
      </p>
    </div>
  );
}

const costNames = [
  'questionPaper',
  'question',
  'lessonPlan',
  'guardianReport',
  'assistant',
] as const;

export function UsagePage() {
  const t = useTranslations('Ai.usage');
  const common = useTranslations('Common');
  const configures = useCan()('ai.configure');
  const usage = useAiUsage();
  const settings = useAiSettings(configures);
  const loading = (
    <Card className="p-5">
      <SkeletonRows rows={4} label={common('loading')} />
    </Card>
  );
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <DemoNotice />
      <div className="grid max-w-5xl gap-4">
        <QueryView query={usage} loading={loading}>
          {(data) => <Numbers usage={data} />}
        </QueryView>
        {configures ? (
          <QueryView query={settings} loading={loading} name={t('settings')}>
            {(data) => <SettingsForm key={data.version} settings={data} />}
          </QueryView>
        ) : null}
      </div>
    </>
  );
}

function Numbers({ usage }: { usage: AiUsage }) {
  const t = useTranslations('Ai.usage');
  const format = useFormat();
  const localized = useLocalized();
  const month = format.dateTime(new Date(`${usage.month}-15T12:00:00Z`), {
    month: 'long',
    year: 'numeric',
  });
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Card>
        <CardHeader title={month} description={t('simulated')} />
        <div className="grid gap-5 px-4 pb-5 md:px-6">
          <AllowanceMeter label={t('mine')} allowance={usage.personal} />
          {usage.institution ? (
            <AllowanceMeter label={t('school')} allowance={usage.institution} />
          ) : null}
          <p className="text-label text-ink-secondary">
            {t('running', {
              running: format.number(usage.running),
              most: format.number(usage.mostRunning),
            })}
          </p>
        </div>
      </Card>
      <Card>
        <CardHeader title={t('costs')} description={t('costsBody')} />
        <dl className="divide-y divide-line border-t border-line">
          {costNames.map((name) => (
            <div key={name} className="flex justify-between gap-4 px-4 py-2.5 md:px-6">
              <dt>{t(`cost.${name}`)}</dt>
              <dd className="font-semibold tabular-nums">{format.number(usage.costs[name])}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {usage.people ? (
        <Card className="lg:col-span-2">
          <CardHeader title={t('people')} description={t('peopleBody')} />
          {usage.people.length === 0 ? (
            <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('nobody')}</p>
          ) : (
            <DataTable
              caption={t('people')}
              rows={usage.people}
              getKey={(row) => row.person.en}
              columns={[
                {
                  key: 'person',
                  header: t('person'),
                  role: 'lead',
                  cell: (row) => localized(row.person),
                },
                {
                  key: 'used',
                  header: t('credits'),
                  align: 'end',
                  cell: (row) => format.number(row.used),
                },
              ]}
            />
          )}
        </Card>
      ) : null}
    </div>
  );
}

const scenarios = [
  'normal',
  'failure_first',
  'timeout_first',
] as const satisfies readonly AiScenario[];

function SettingsForm({ settings }: { settings: AiSettings }) {
  const t = useTranslations('Ai.usage');
  const words = useErrorText('Ai.errors');
  const refusal = useRefusal('Ai.errors');
  const keys = useAiKeys();
  const [value, setValue] = useState(settings);
  const save = useChange(aiService.saveSettings, keys.settings);
  const fields = save.error ? toProblem(save.error).fields : {};
  const set = (change: Partial<AiSettings>) => setValue((now) => ({ ...now, ...change }));
  const number = (name: 'personalLimit' | 'institutionLimit') => (
    <Field label={t(name)} hint={t(`${name}Hint`)} required error={words(fields[name])}>
      <Input
        type="number"
        inputMode="numeric"
        min={0}
        value={Number.isFinite(value[name]) ? value[name] : ''}
        onChange={(event) => set({ [name]: event.target.valueAsNumber })}
      />
    </Field>
  );
  return (
    <Card>
      <CardHeader title={t('settings')} description={t('settingsBody')} />
      <form
        noValidate
        className="grid gap-5 px-4 pb-5 md:px-6"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(value, { onSuccess: () => toast.success(t('settingsSaved')) });
        }}
      >
        {save.error ? <Alert live tone="danger" title={refusal(save.error) ?? ''} /> : null}
        <div className="grid gap-5 sm:grid-cols-2">
          {number('personalLimit')}
          {number('institutionLimit')}
        </div>
        <fieldset>
          <legend className="text-label font-semibold">{t('scenario')}</legend>
          <p className="mb-2 text-label text-ink-secondary">{t('scenarioBody')}</p>
          <RadioCards
            aria-label={t('scenario')}
            value={value.scenario}
            onValueChange={(scenario) => set({ scenario: scenario as AiScenario })}
            options={scenarios.map((item) => ({
              value: item,
              label: t(`scenarios.${item}.label`),
              hint: t(`scenarios.${item}.hint`),
            }))}
          />
        </fieldset>
        <Button type="submit" loading={save.isPending} className="justify-self-start">
          <Save aria-hidden />
          {t('save')}
        </Button>
      </form>
    </Card>
  );
}
