'use client';

import { CircleCheck, ImageUp, RotateCcw, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState, type ChangeEvent } from 'react';
import { toProblem } from '@/api/problem';
import { settingsService } from '@/api/services/administration';
import type { InstitutionSettings, Theme } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Field, FieldError } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { Emblem } from '@/platform/tenancy/emblem';
import { contrastRatio, themeIssues, themeStyle } from '@/platform/tenancy/theme';
import { useCan } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { PageHeader } from '../kit/page-header';
import { ProblemAlert } from '../kit/form-drawer';
import { useSaveSettings, useSettings } from './queries';

const colours = ['primary', 'signature', 'secondary', 'sun'] as const satisfies (keyof Theme)[];
const isHex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);

export function BrandingPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.branding');
  const common = useTranslations('Common');
  const query = useSettings();
  return (
    <>
      <PageHeader title={nav('nav_branding')} description={t('description')} />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={5} label={common('loading')} />
          </Card>
        }
      >
        {(settings) => <BrandingForm key={settings.version} settings={settings} />}
      </QueryView>
    </>
  );
}

function BrandingForm({ settings }: { settings: InstitutionSettings }) {
  const t = useTranslations('Admin.branding');
  const words = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const mayManage = useCan()('settings.manage');
  const save = useSaveSettings(settingsService.saveBranding);
  const [theme, setTheme] = useState<Theme>(settings.theme);
  const [logo, setLogo] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const complete = colours.every((key) => isHex(theme[key]));
  const pale = complete ? themeIssues(theme) : [];
  const changed = colours.some((key) => theme[key] !== settings.theme[key]);
  const original = colours.every((key) => settings.theme[key] === settings.defaultTheme[key]);
  /** While a colour is half typed the preview keeps the last complete one. */
  const shown = Object.fromEntries(
    colours.map((key) => [key, isHex(theme[key]) ? theme[key] : settings.theme[key]]),
  ) as unknown as Theme;

  const apply = (next: Theme) =>
    save.mutate(
      { version: settings.version, theme: next },
      {
        onSuccess: () => toast.success(t('applied')),
        onSettled: () => setAsking(false),
      },
    );

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="grid gap-4">
        <Card>
          <CardHeader title={t('colours')} description={t('coloursBody')} />
          <div className="px-4 pb-5 md:px-6">
            {mayManage ? null : <Alert tone="info" title={words('readOnly')} className="mb-4" />}
            {save.error ? (
              <div className="mb-4">
                <ProblemAlert problem={toProblem(save.error)} />
              </div>
            ) : null}
            <fieldset disabled={!mayManage} className="grid gap-5">
              {colours.map((key) => (
                <ColourField
                  key={key}
                  name={key}
                  value={theme[key]}
                  pale={(pale as string[]).includes(key)}
                  onChange={(value) => setTheme((current) => ({ ...current, [key]: value }))}
                />
              ))}
            </fieldset>
          </div>
          {mayManage ? (
            <div className="flex flex-wrap justify-between gap-2 border-t border-line px-4 py-4 max-sm:flex-col-reverse md:px-6">
              <Button variant="ghost" disabled={original} onClick={() => setAsking(true)}>
                <RotateCcw aria-hidden />
                {t('restoreDefault')}
              </Button>
              <div className="flex gap-2 max-sm:*:flex-1">
                {changed ? (
                  <Button variant="secondary" onClick={() => setTheme(settings.theme)}>
                    {words('discard')}
                  </Button>
                ) : null}
                <Button
                  disabled={!changed || !complete || pale.length > 0}
                  loading={save.isPending && !asking}
                  onClick={() => apply(theme)}
                >
                  {t('apply')}
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
        <LogoCard logo={logo} onChange={setLogo} />
      </div>
      <Preview theme={shown} logo={logo} settings={settings} />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('restoreTitle')}
        description={t('restoreBody')}
        confirmLabel={words('restore')}
        cancelLabel={common('cancel')}
        loading={save.isPending}
        onConfirm={() => apply(settings.defaultTheme)}
      />
    </div>
  );
}

function ColourField({
  name,
  value,
  pale,
  onChange,
}: {
  name: (typeof colours)[number];
  value: string;
  pale: boolean;
  onChange: (value: string) => void;
}) {
  const t = useTranslations('Admin.branding');
  const errors = useTranslations('Admin.errors');
  const format = useFormat();
  const valid = isHex(value);
  return (
    <div className="grid grid-cols-[1fr_auto] items-start gap-x-3">
      <Field label={t(name)} error={valid ? undefined : errors('colour')} required>
        <Input
          value={value}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value.trim())}
          className="font-medium tabular-nums"
        />
      </Field>
      <input
        type="color"
        aria-label={t('pick', { name: t(name) })}
        value={valid ? value : '#000000'}
        onChange={(event) => onChange(event.target.value.toUpperCase())}
        className="mt-7 size-12 rounded-control border border-line-strong bg-surface p-1 disabled:opacity-55 md:size-11 bn:mt-8"
      />
      <p className="col-span-2 mt-1.5 flex flex-wrap items-center gap-x-3 text-caption text-ink-muted">
        {t(`${name}Hint`)}
        {valid && name !== 'sun' ? (
          <span
            role="status"
            className={`flex items-center gap-1 font-medium ${pale ? 'text-danger' : 'text-success'}`}
          >
            {pale ? (
              <TriangleAlert className="size-3.5" aria-hidden />
            ) : (
              <CircleCheck className="size-3.5" aria-hidden />
            )}
            {t(pale ? 'tooPale' : 'readable')}
            <span className="font-normal text-ink-muted">
              {t('ratio', {
                ratio: format.number(contrastRatio(value, '#FFFFFF'), { maximumFractionDigits: 1 }),
              })}
            </span>
          </span>
        ) : null}
      </p>
    </div>
  );
}

/** Draws the main pieces of the product with the chosen colours, inside this box only. */
function Preview({
  theme,
  logo,
  settings,
}: {
  theme: Theme;
  logo: string | null;
  settings: InstitutionSettings;
}) {
  const t = useTranslations('Admin.branding');
  const localized = useLocalized();
  return (
    <section
      aria-label={t('preview')}
      style={themeStyle(theme)}
      className="overflow-hidden rounded-card border border-line bg-canvas shadow-card xl:sticky xl:top-24"
    >
      <h2 className="border-b border-line bg-surface px-5 py-3 text-label font-semibold text-ink-secondary">
        {t('preview')}
      </h2>
      <div className="grid grid-cols-[8.5rem_1fr] sm:grid-cols-[11rem_1fr]">
        <div className="border-r border-line bg-surface p-3">
          <div className="mb-4 flex h-16 items-center">
            {logo ? (
              // A local file the person just chose. It never leaves this browser.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="max-h-14 max-w-full object-contain" />
            ) : (
              <Emblem emblem={settings.emblem} height={56} className="h-14 w-auto" />
            )}
          </div>
          <p className="mb-4 text-caption font-semibold">{localized(settings.profile.shortName)}</p>
          <p className="rounded-control bg-primary-soft px-3 py-2 text-label font-semibold text-primary">
            {t('sampleOpen')}
          </p>
          <p className="px-3 py-2 text-label font-medium text-ink-secondary">{t('sampleOther')}</p>
        </div>
        <div className="grid content-start gap-4 p-4">
          <div className="meridian-field rounded-card p-5 text-white [--sun-x:92%] [--sun-y:0%]">
            <p className="text-heading font-semibold">{t('sampleHeading')}</p>
            <p className="text-label text-signature-ink">{t('sampleBody')}</p>
            <span className="mt-4 flex h-1.5 items-center rounded-full bg-signature-line">
              <span className="ml-[45%] size-3 rounded-full bg-sun ring-2 ring-white" />
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 rounded-card border border-line bg-surface p-4">
            <span className="rounded-control bg-primary px-4 py-2 text-label font-semibold text-white">
              {t('sampleButton')}
            </span>
            <span className="text-label font-semibold text-primary">{t('sampleLink')}</span>
          </div>
          <div
            aria-hidden
            className="flex h-24 items-end gap-2 rounded-card border border-line bg-surface p-4"
          >
            {[52, 70, 61, 84, 76, 92].map((height, index) => (
              <span
                key={height}
                style={{ height: `${height}%` }}
                className={`flex-1 rounded-t-xs ${index % 2 ? 'bg-secondary' : 'bg-primary'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function LogoCard({
  logo,
  onChange,
}: {
  logo: string | null;
  onChange: (logo: string | null) => void;
}) {
  const t = useTranslations('Admin.branding');
  const id = useId();
  const [wrong, setWrong] = useState(false);

  useEffect(
    () => () => {
      if (logo) URL.revokeObjectURL(logo);
    },
    [logo],
  );

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const fits =
      ['image/png', 'image/svg+xml', 'image/jpeg'].includes(file.type) && file.size <= 1_048_576;
    setWrong(!fits);
    if (fits) onChange(URL.createObjectURL(file));
  };

  return (
    <Card>
      <CardHeader title={t('logo')} description={t('logoBody')} />
      <div className="grid gap-2 px-4 pb-5 md:px-6">
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <label
              htmlFor={id}
              className="has-focus-visible:outline-2 has-focus-visible:outline-primary"
            >
              <ImageUp aria-hidden />
              {t('logoChoose')}
              <input
                id={id}
                type="file"
                accept="image/png,image/svg+xml,image/jpeg"
                onChange={choose}
                className="sr-only"
              />
            </label>
          </Button>
          {logo ? (
            <Button variant="ghost" onClick={() => onChange(null)}>
              {t('logoClear')}
            </Button>
          ) : null}
        </div>
        <FieldError message={wrong ? t('logoWrong') : undefined} />
      </div>
    </Card>
  );
}
