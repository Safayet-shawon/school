'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { Controller, get, useFormContext, type FieldValues } from 'react-hook-form';
import { Checkbox, RadioCards, type RadioOption } from '@/design-system/components/choice';
import { Field, FieldError } from '@/design-system/components/field';
import { DateInput, Input, Textarea } from '@/design-system/components/input';
import { Select, type SelectOption } from '@/design-system/components/select';
import { useFormat } from '@/i18n/use-format';
import { FieldLetters } from './field-letters';
import { useErrorText } from './use-error-text';

interface Common {
  name: string;
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
}

function useControl(name: string, most?: number) {
  const form = useFormContext<FieldValues>();
  const words = useErrorText();
  const found = get(form.formState.errors, name) as { message?: string } | undefined;
  return { ...form, error: words(found?.message, most), words };
}

interface MostLetters {
  /** The most letters the records can hold. Shows how many are used. */
  most?: number;
}

export function TextField({
  name,
  label,
  hint,
  required,
  className,
  most,
  ...props
}: Common & MostLetters & Omit<ComponentProps<'input'>, 'name'>) {
  const common = useTranslations('Common');
  const { register, error } = useControl(name, most);
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      required={required}
      optionalText={required ? undefined : common('optional')}
      count={most ? <FieldLetters name={name} most={most} /> : undefined}
      className={className}
    >
      <Input autoComplete="off" {...props} {...register(name)} />
    </Field>
  );
}

export function NumberField({
  name,
  label,
  hint,
  className,
  ...props
}: Common & Omit<ComponentProps<'input'>, 'name'>) {
  const { register, error } = useControl(name);
  return (
    <Field label={label} hint={hint} error={error} required className={className}>
      <Input
        type="number"
        inputMode="numeric"
        {...props}
        {...register(name, { valueAsNumber: true })}
      />
    </Field>
  );
}

export function TextAreaField({
  name,
  label,
  hint,
  required,
  className,
  most,
}: Common & MostLetters) {
  const common = useTranslations('Common');
  const { register, error } = useControl(name, most);
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      required={required}
      optionalText={required ? undefined : common('optional')}
      count={most ? <FieldLetters name={name} most={most} /> : undefined}
      className={className}
    >
      <Textarea rows={3} {...register(name)} />
    </Field>
  );
}

/** One name in both languages. The school's records always keep the two together. */
export function BothLanguages({
  name,
  label,
  hint,
  required = true,
  ownFirst,
  className,
}: Common & {
  /** Asks for the reader's own language first. For families, who read only one of them. */
  ownFirst?: boolean;
}) {
  const locale = useLocale();
  const languages = ownFirst && locale === 'bn' ? (['bn', 'en'] as const) : (['en', 'bn'] as const);
  const common = useTranslations('Common');
  const { register, formState, words } = useControl(name);
  const errors = get(formState.errors, name) as
    { message?: string; en?: { message?: string }; bn?: { message?: string } } | undefined;
  return (
    <fieldset className={className}>
      <legend className="mb-1.5 text-label font-semibold">
        {label}
        {required ? null : (
          <span className="ml-1.5 font-normal text-ink-muted">{common('optional')}</span>
        )}
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {languages.map((language) => (
          <Field
            key={language}
            label={
              <span className="font-medium text-ink-secondary">
                {common(language === 'en' ? 'inEnglish' : 'inBangla')}
              </span>
            }
            error={words(errors?.[language]?.message)}
            required={required}
          >
            <Input autoComplete="off" lang={language} {...register(`${name}.${language}`)} />
          </Field>
        ))}
      </div>
      {hint ? <p className="mt-1.5 text-caption text-ink-muted">{hint}</p> : null}
      <FieldError message={words(errors?.message)} />
    </fieldset>
  );
}

export function DateField({
  name,
  label,
  hint,
  required = true,
  className,
  ...props
}: Common & Omit<ComponentProps<'input'>, 'name' | 'type'>) {
  const common = useTranslations('Common');
  const format = useFormat();
  const { register, watch, error } = useControl(name);
  const value = watch(name) as string;
  return (
    <Field
      label={label}
      // The browser draws the date box in its own order, so the date is also spelled out.
      hint={
        /^\d{4}-\d{2}-\d{2}$/.test(value)
          ? format.dateTime(new Date(`${value}T12:00:00Z`), 'fullDate')
          : hint
      }
      error={error}
      required={required}
      optionalText={required ? undefined : common('optional')}
      className={className}
    >
      <DateInput {...props} {...register(name)} />
    </Field>
  );
}

export function TimeField({ name, label, hint, className }: Common) {
  const { register, error } = useControl(name);
  return (
    <Field label={label} hint={hint} error={error} required className={className}>
      <Input type="time" {...register(name)} />
    </Field>
  );
}

/** The list cannot hold an empty value, so "none" travels under a name of its own. */
const nothing = '—';

export function SelectField({
  name,
  label,
  hint,
  required,
  className,
  options,
  noneLabel,
  disabled,
  onChoose,
}: Common & {
  options: readonly SelectOption[];
  /** Offers an empty choice under this name. */
  noneLabel?: string;
  disabled?: boolean;
  onChoose?: (value: string | null) => void;
}) {
  const common = useTranslations('Common');
  const { control, error } = useControl(name);
  return (
    <Field label={label} hint={hint} error={error} required={required} className={className}>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <Select
            value={(field.value as string | null) ?? (noneLabel ? nothing : '')}
            placeholder={common('choose')}
            disabled={disabled}
            onValueChange={(value) => {
              const next = value === nothing ? null : value;
              field.onChange(next);
              onChoose?.(next);
            }}
            options={noneLabel ? [{ value: nothing, label: noneLabel }, ...options] : options}
          />
        )}
      />
    </Field>
  );
}

/** One answer from a short list, all visible at once. Easier than a menu for a few choices. */
export function RadioField({
  name,
  label,
  hint,
  required,
  className,
  options,
  columns,
  onChoose,
}: Common & {
  options: readonly RadioOption[];
  /** Classes for the grid the answers stand in. */
  columns?: string;
  onChoose?: (value: string) => void;
}) {
  const common = useTranslations('Common');
  const { control, error } = useControl(name);
  const id = useId();
  return (
    <fieldset className={className}>
      <legend id={id} className="mb-1.5 text-label font-semibold">
        {label}
        {required ? null : (
          <span className="ml-1.5 font-normal text-ink-muted">{common('optional')}</span>
        )}
      </legend>
      {hint ? <p className="mb-2 text-caption text-ink-muted">{hint}</p> : null}
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <RadioCards
            aria-labelledby={id}
            aria-describedby={error ? `${id}-error` : undefined}
            aria-required={required || undefined}
            className={columns}
            options={options}
            value={(field.value as string | null) ?? ''}
            onValueChange={(value) => {
              field.onChange(value);
              onChoose?.(value);
            }}
          />
        )}
      />
      <div className="mt-1.5 empty:hidden">
        <FieldError id={`${id}-error`} message={error} />
      </div>
    </fieldset>
  );
}

/** Several choices from a short list, all visible at once. */
export function ChecksField({
  name,
  label,
  hint,
  options,
  className,
  empty,
  quiet,
}: Common & {
  options: readonly { value: string; label: string; hint?: string; disabled?: boolean }[];
  empty?: ReactNode;
  /** Several groups can share one value. Then only the last one shows the message. */
  quiet?: boolean;
}) {
  const { control, error } = useControl(name);
  return (
    <fieldset className={className}>
      <legend className="text-label font-semibold">{label}</legend>
      {hint ? <p className="text-caption text-ink-muted">{hint}</p> : null}
      <Controller
        control={control}
        name={name}
        render={({ field }) => {
          const chosen = (field.value ?? []) as string[];
          return (
            <div className="grid gap-x-4 sm:grid-cols-2">
              {options.length === 0 ? (
                <p className="py-2 text-label text-ink-muted">{empty}</p>
              ) : null}
              {options.map((option) => (
                <Checkbox
                  key={option.value}
                  label={option.label}
                  hint={option.hint}
                  disabled={option.disabled}
                  checked={chosen.includes(option.value)}
                  onCheckedChange={(checked) =>
                    field.onChange(
                      checked
                        ? [...chosen, option.value]
                        : chosen.filter((value) => value !== option.value),
                    )
                  }
                />
              ))}
            </div>
          );
        }}
      />
      {quiet ? null : <FieldError message={error} />}
    </fieldset>
  );
}

export function CheckField({
  name,
  label,
  hint,
  errorId,
}: Common & {
  /** Where the message stands that explains a refused box. Several boxes may share one. */
  errorId?: string;
}) {
  const { control, error } = useControl(name);
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Checkbox
          // Lets the form lead people to a box that still needs an answer.
          ref={field.ref}
          label={label}
          hint={hint}
          invalid={Boolean(error)}
          errorId={errorId}
          checked={Boolean(field.value)}
          onCheckedChange={(checked) => field.onChange(checked === true)}
        />
      )}
    />
  );
}

export function TwoColumns({ children }: { children: ReactNode }) {
  return <div className="grid items-start gap-5 sm:grid-cols-2">{children}</div>;
}
