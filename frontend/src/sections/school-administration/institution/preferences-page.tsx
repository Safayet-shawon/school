'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem } from '@/api/problem';
import { settingsService } from '@/api/services/administration';
import type {
  InstitutionPreferences,
  InstitutionSettings,
  Weekday,
  WorkspaceId,
} from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Checkbox, Switch } from '@/design-system/components/choice';
import { Field, FieldError } from '@/design-system/components/field';
import { Select } from '@/design-system/components/select';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import { workspaces } from '@/platform/navigation/workspaces';
import { useCan } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { NumberField, SelectField, TwoColumns } from '../kit/fields';
import { ProblemAlert } from '../kit/form-drawer';
import { PageHeader } from '../kit/page-header';
import { whole } from '../kit/schemas';
import { useErrorText } from '../kit/use-error-text';
import { useWeekdays } from '../kit/use-weekdays';
import { useSaveSettings, useSettings } from './queries';
import { FormCard, SettingsForm } from './settings-form';

const zones = [
  'Asia/Dhaka',
  'Asia/Kolkata',
  'Asia/Karachi',
  'Asia/Dubai',
  'UTC',
] as const satisfies InstitutionPreferences['timeZone'][];

const schema = z.object({
  defaultLanguage: z.enum(['en', 'bn']),
  timeZone: z.enum(zones),
  weekStartsOn: z.int(),
  weekend: z.array(z.int()).check(z.maxLength(3, 'weekend')),
  defaultSectionCapacity: whole(1, 500),
});

export function PreferencesPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.preferences');
  const common = useTranslations('Common');
  const query = useSettings();
  return (
    <div className="max-w-4xl">
      <PageHeader title={nav('nav_preferences')} description={t('description')} />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={5} label={common('loading')} />
          </Card>
        }
      >
        {(settings) => (
          <div key={settings.version} className="grid gap-4">
            <PreferencesForm settings={settings} />
            <WorkspacesCard settings={settings} />
          </div>
        )}
      </QueryView>
    </div>
  );
}

function PreferencesForm({ settings }: { settings: InstitutionSettings }) {
  const t = useTranslations('Admin.preferences');
  const save = useSaveSettings(settingsService.savePreferences);
  return (
    <SettingsForm<InstitutionPreferences>
      schema={schema}
      values={settings.preferences}
      onSubmit={(preferences) => save.mutateAsync({ version: settings.version, preferences })}
    >
      <FormCard title={t('region')}>
        <TwoColumns>
          <SelectField
            name="defaultLanguage"
            label={t('defaultLanguage')}
            hint={t('defaultLanguageHint')}
            required
            options={(['en', 'bn'] as const).map((value) => ({
              value,
              label: t(`lang_${value}`),
            }))}
          />
          <SelectField
            name="timeZone"
            label={t('timeZone')}
            required
            options={zones.map((value) => ({
              value,
              label: t(`zone_${value.replace('/', '_') as 'Asia_Dhaka'}`),
            }))}
          />
        </TwoColumns>
      </FormCard>
      <FormCard title={t('week')}>
        <WeekFields />
      </FormCard>
      <FormCard title={t('academic')}>
        <NumberField
          name="defaultSectionCapacity"
          label={t('defaultSectionCapacity')}
          hint={t('defaultSectionCapacityHint')}
          min={1}
          max={500}
          className="sm:max-w-xs"
        />
      </FormCard>
    </SettingsForm>
  );
}

function WeekFields() {
  const t = useTranslations('Admin.preferences');
  const { control, formState } = useFormContext<InstitutionPreferences>();
  const days = useWeekdays();
  const words = useErrorText();
  return (
    <>
      <Field label={t('weekStartsOn')} required className="sm:max-w-xs">
        <Controller
          control={control}
          name="weekStartsOn"
          render={({ field }) => (
            <Select
              value={String(field.value)}
              onValueChange={(value) => field.onChange(Number(value))}
              options={days.map((label, day) => ({ value: String(day), label }))}
            />
          )}
        />
      </Field>
      <fieldset>
        <legend className="text-label font-semibold">{t('weekend')}</legend>
        <Controller
          control={control}
          name="weekend"
          render={({ field }) => (
            <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4">
              {days.map((label, day) => (
                <Checkbox
                  key={label}
                  label={label}
                  checked={field.value.includes(day as Weekday)}
                  onCheckedChange={(checked) =>
                    field.onChange(
                      checked
                        ? [...field.value, day].sort((a, b) => a - b)
                        : field.value.filter((item) => item !== day),
                    )
                  }
                />
              ))}
            </div>
          )}
        />
        <FieldError message={words(formState.errors.weekend?.message)} />
      </fieldset>
    </>
  );
}

function WorkspacesCard({ settings }: { settings: InstitutionSettings }) {
  const t = useTranslations('Admin.preferences');
  const names = useTranslations('WorkspaceNames');
  const words = useTranslations('Admin.common');
  const format = useFormat();
  const mayManage = useCan()('settings.manage');
  const save = useSaveSettings(settingsService.saveModules);
  const [enabled, setEnabled] = useState<readonly WorkspaceId[]>(settings.enabledWorkspaces);
  const own = workspaces.filter((item) => item.slug !== 'platform');
  const changed = [...enabled].sort().join() !== [...settings.enabledWorkspaces].sort().join();
  return (
    <Card>
      <CardHeader title={t('modules')} description={t('modulesBody')} />
      <div className="px-4 pb-4 md:px-6">
        {save.error ? <ProblemAlert problem={toProblem(save.error)} /> : null}
        <ul className="divide-y divide-line">
          {own.map(({ slug, ready, phase }) => {
            const id = slug as WorkspaceId;
            const note =
              id === 'admin'
                ? t('alwaysOn')
                : ready
                  ? ''
                  : t('opensIn', {
                      phase: format.number(Number(phase), { minimumIntegerDigits: 2 }),
                    });
            return (
              <li key={id} className="py-1.5">
                <Switch
                  label={
                    <span className="block py-1">
                      <span className="block font-medium">{names(id)}</span>
                      {note ? <span className="text-caption text-ink-muted">{note}</span> : null}
                    </span>
                  }
                  checked={enabled.includes(id)}
                  // Without this workspace nobody could turn anything on again.
                  disabled={!mayManage || id === 'admin'}
                  onCheckedChange={(on) =>
                    setEnabled(on ? [...enabled, id] : enabled.filter((item) => item !== id))
                  }
                />
              </li>
            );
          })}
        </ul>
        {mayManage ? (
          <Button
            className="mt-4 max-sm:w-full"
            disabled={!changed}
            loading={save.isPending}
            onClick={() =>
              save.mutate(
                { version: settings.version, enabledWorkspaces: [...enabled] },
                { onSuccess: () => toast.success(words('saved')) },
              )
            }
          >
            {t('saveModules')}
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
