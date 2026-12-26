'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import {
  FormProvider,
  useForm,
  type DefaultValues,
  type FieldValues,
  type Path,
  type Resolver,
} from 'react-hook-form';
import { toProblem, type ApiProblem } from '@/api/problem';
import type { Permission } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useCan, useQueryKeys } from '@/platform/workspace-context';
import { ProblemAlert } from '../kit/form-drawer';
import type { FormSchema } from '../kit/schemas';

interface SettingsFormProps<T extends FieldValues> {
  schema: FormSchema;
  values: DefaultValues<T>;
  onSubmit: (values: T) => Promise<unknown>;
  children: ReactNode;
  /** Who may change it. Whoever may not sees the same page, only for reading. */
  permission?: Permission;
  /** Closed for everyone, for example because its year is over. */
  locked?: boolean;
  /** For a record that does not exist yet. The button is there from the start. */
  createLabel?: string;
}

/** A form that lives on the page. The save bar appears once something has changed. */
export function SettingsForm<T extends FieldValues>({
  schema,
  values,
  onSubmit,
  children,
  permission = 'settings.manage',
  locked = false,
  createLabel,
}: SettingsFormProps<T>) {
  const t = useTranslations('Admin.common');
  const mayManage = useCan()(permission);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const client = useQueryClient();
  const keys = useQueryKeys();
  const form = useForm<T>({
    resolver: zodResolver(schema) as unknown as Resolver<T>,
    defaultValues: values,
  });
  const { isDirty, isSubmitting } = form.formState;

  const submit = form.handleSubmit(async (input) => {
    setProblem(null);
    try {
      await onSubmit(input);
      if (createLabel) return;
      form.reset(input);
      toast.success(t('saved'));
    } catch (error) {
      const found = toProblem(error);
      setProblem(found);
      for (const [field, code] of Object.entries(found.fields)) {
        form.setError(field as Path<T>, { type: 'server', message: code });
      }
    }
  });

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={submit}>
        {mayManage ? null : <Alert tone="info" title={t('readOnly')} className="mb-4" />}
        {problem ? (
          <div className="mb-4">
            <ProblemAlert
              problem={problem}
              onReload={() => client.invalidateQueries({ queryKey: keys.admin.all })}
            />
          </div>
        ) : null}
        <fieldset disabled={!mayManage || locked} className="grid min-w-0 gap-4">
          {children}
        </fieldset>
        {isDirty || createLabel ? (
          <div className="sticky bottom-20 z-30 mt-4 flex animate-page-in flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3 shadow-float md:bottom-4">
            <p role="status" className="text-label font-medium">
              {isDirty ? t('unsaved') : ''}
            </p>
            <div className="flex gap-2 max-sm:w-full max-sm:*:flex-1">
              <Button
                variant="secondary"
                disabled={!isDirty}
                onClick={() => {
                  setProblem(null);
                  form.reset();
                }}
              >
                {t('discard')}
              </Button>
              <Button type="submit" loading={isSubmitting}>
                {createLabel ?? t('saveChanges')}
              </Button>
            </div>
          </div>
        ) : null}
      </form>
    </FormProvider>
  );
}

export function FormCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="grid gap-5 px-4 pt-1 pb-6 md:px-6">{children}</div>
    </Card>
  );
}
