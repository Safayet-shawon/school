'use client';

import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import type { LocalizedText, Theme } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { Field } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { useErrorText } from '@/shared/forms/use-error-text';
import { Controller, get, useFormContext, type FieldValues } from 'react-hook-form';

/** Colours of an institution stand here only. The control plane keeps its own. */
export function BrandPreview({
  name,
  shortName,
  theme,
  emblem,
  whiteLabel,
}: {
  name: LocalizedText;
  shortName: LocalizedText;
  theme: Theme;
  emblem?: string | null;
  whiteLabel: boolean;
}) {
  const t = useTranslations('Platform.brand');
  const localized = useLocalized();
  const initial = [...localized(shortName).trim()][0] ?? '·';
  const colour = (value: string, fallback: string) =>
    /^#[0-9A-Fa-f]{6}$/.test(value) ? value : fallback;
  const signature: CSSProperties = { backgroundColor: colour(theme.signature, '#333333') };
  const primary: CSSProperties = { backgroundColor: colour(theme.primary, '#555555') };
  return (
    <figure aria-label={t('preview')}>
      <div className="overflow-hidden rounded-card border border-line shadow-card">
        <div className="flex items-center gap-3 px-4 py-4 text-white" style={signature}>
          <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-white text-heading font-semibold text-ink">
            {emblem ? (
              // eslint-disable-next-line @next/next/no-img-element -- a small static emblem
              <img src={emblem} alt="" className="size-8 object-contain" />
            ) : (
              <span aria-hidden>{initial}</span>
            )}
          </span>
          <p className="min-w-0 font-semibold wrap-anywhere">{localized(name) || t('noName')}</p>
        </div>
        <div className="h-1" style={{ backgroundColor: colour(theme.sun, '#999999') }} />
        <div className="grid gap-3 bg-surface p-4" aria-hidden>
          <span className="h-9 rounded-control border border-line" />
          <span
            className="grid h-9 place-items-center rounded-control text-label font-semibold text-white"
            style={primary}
          >
            {t('signIn')}
          </span>
        </div>
        <p className="min-h-9 bg-surface px-4 pb-3 text-center text-caption text-ink-muted">
          {whiteLabel ? null : t('poweredBy')}
        </p>
      </div>
      <figcaption className="mt-2 text-caption text-ink-muted">
        {whiteLabel ? t('whiteLabelOn') : t('whiteLabelOff')}
      </figcaption>
    </figure>
  );
}

const colours = ['primary', 'signature', 'secondary', 'sun'] as const;

/** The four colours of an institution: picked from the palette, or typed as a code. */
export function ThemeFields({ disabled }: { disabled?: boolean }) {
  const t = useTranslations('Platform.brand');
  const words = useErrorText('Platform.errors');
  const { control, formState } = useFormContext<FieldValues>();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {colours.map((key) => (
        <Controller
          key={key}
          control={control}
          name={`theme.${key}`}
          render={({ field }) => {
            const value = String(field.value ?? '');
            const found = get(formState.errors, `theme.${key}`) as { message?: string } | undefined;
            return (
              <div className="flex items-start gap-2">
                <Field
                  label={t(key)}
                  required
                  error={words(found?.message)}
                  className="min-w-0 flex-1"
                >
                  <Input
                    {...field}
                    value={value}
                    disabled={disabled}
                    spellCheck={false}
                    autoComplete="off"
                    maxLength={7}
                  />
                </Field>
                <input
                  type="color"
                  aria-label={t('pick', { name: t(key) })}
                  disabled={disabled}
                  value={/^#[0-9A-Fa-f]{6}$/.test(value) ? value : '#000000'}
                  onChange={(event) => field.onChange(event.target.value.toUpperCase())}
                  className="mt-6.5 size-11 shrink-0 cursor-pointer rounded-control border border-line-strong bg-surface p-1 disabled:opacity-55"
                />
              </div>
            );
          }}
        />
      ))}
    </div>
  );
}
