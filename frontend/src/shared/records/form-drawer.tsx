'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';
import {
  FormProvider,
  useForm,
  type DefaultValues,
  type FieldValues,
  type Path,
  type Resolver,
} from 'react-hook-form';
import { toProblem, type ApiProblem } from '@/api/problem';
import { Button } from '@/design-system/components/button';
import { ConfirmDialog, Drawer } from '@/design-system/components/overlay';
import { Alert } from '@/design-system/components/states';
import { useQueryKeys } from '@/platform/workspace-context';
import type { FormSchema } from '@/shared/forms/schemas';

interface FormDrawerProps<T extends FieldValues> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  schema: FormSchema;
  values: DefaultValues<T>;
  submitLabel?: string;
  /** Resolves once saved. A refusal from the API is shown beside the fields it names. */
  onSubmit: (values: T) => Promise<unknown>;
  children: ReactNode;
}

/** Editing beside the list, with the same rules for saving, refusals and leaving everywhere. */
export function FormDrawer<T extends FieldValues>(props: FormDrawerProps<T>) {
  const t = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const id = useId();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const client = useQueryClient();
  const keys = useQueryKeys();
  const form = useForm<T>({
    resolver: zodResolver(props.schema) as unknown as Resolver<T>,
    defaultValues: props.values,
  });
  const { isDirty, isSubmitting } = form.formState;

  const close = () => {
    setAsking(false);
    props.onOpenChange(false);
  };

  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    try {
      await props.onSubmit(values);
      close();
    } catch (error) {
      const found = toProblem(error);
      setProblem(found);
      for (const [field, code] of Object.entries(found.fields)) {
        form.setError(field as Path<T>, { type: 'server', message: code });
      }
    }
  });

  return (
    <>
      <Drawer
        open={props.open}
        onOpenChange={(open) => (open || !isDirty ? props.onOpenChange(open) : setAsking(true))}
        size="wide"
        title={props.title}
        description={props.description}
        closeLabel={common('close')}
        footer={
          <>
            <Button variant="secondary" onClick={() => (isDirty ? setAsking(true) : close())}>
              {common('cancel')}
            </Button>
            <Button type="submit" form={id} loading={isSubmitting}>
              {props.submitLabel ?? t('save')}
            </Button>
          </>
        }
      >
        <FormProvider {...form}>
          <form
            id={id}
            noValidate
            onSubmit={submit}
            className="grid content-start gap-5 px-5 pt-1 pb-8 sm:px-6"
          >
            {problem ? (
              <ProblemAlert
                problem={problem}
                onReload={() => {
                  close();
                  void client.invalidateQueries({ queryKey: keys.admin.all });
                }}
              />
            ) : null}
            {props.children}
          </form>
        </FormProvider>
      </Drawer>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('leaveTitle')}
        description={t('leaveBody')}
        confirmLabel={t('leave')}
        cancelLabel={t('stay')}
        tone="danger"
        onConfirm={close}
      />
    </>
  );
}

/** Says why something was refused. A newer version on the server comes with a way to load it. */
export function ProblemAlert({
  problem,
  onReload,
}: {
  problem: ApiProblem;
  onReload?: () => void;
}) {
  const t = useTranslations('Admin.common');
  const problems = useTranslations('Problems');
  const words = useTranslations();
  // A refusal of the whole step names no field of the form, so its reason stands here.
  const why = Object.values(problem.fields)
    .flatMap((code) => [
      `Platform.errors.${code}`,
      `Assets.errors.${code}`,
      `Inventory.errors.${code}`,
      `Hr.errors.${code}`,
      `Discipline.errors.${code}`,
      `Examinations.errors.${code}`,
      `Finance.errors.${code}`,
      `Leadership.errors.${code}`,
    ])
    .find((key) => words.has(key as 'Discipline.errors.resolved'));
  const marked =
    Object.keys(problem.fields).length > 0 &&
    (problem.code === 'validation_failed' || problem.code === 'duplicate');
  return (
    <Alert
      live
      tone={problem.code === 'stale_record' ? 'warning' : 'danger'}
      title={marked ? t('fixTitle') : problems(problem.code)}
    >
      {!marked && why ? words(why as 'Discipline.errors.resolved') : null}
      {problem.code === 'stale_record' && onReload ? (
        <Button variant="secondary" size="sm" className="mt-2" onClick={onReload}>
          {t('loadLatest')}
        </Button>
      ) : null}
    </Alert>
  );
}
