'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Controller, useForm, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem } from '@/api/problem';
import type { Audience, NoticeDraft } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Checkbox } from '@/design-system/components/choice';
import { Field } from '@/design-system/components/field';
import { DateInput, Input, Textarea } from '@/design-system/components/input';
import { Dialog } from '@/design-system/components/overlay';
import { Select } from '@/design-system/components/select';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import { useSchoolDay } from '../school-day';
import { usePublishNotice } from './queries';

const audiences = [
  'everyone',
  'students',
  'guardians',
  'staff',
] as const satisfies readonly Audience[];
const formId = 'notice-form';

export const noticeSchema = (t: ReturnType<typeof useTranslations<'Notices'>>, today: string) =>
  z.object({
    title: z
      .string()
      .check(z.trim(), z.minLength(1, t('titleRequired')), z.maxLength(90, t('titleTooLong'))),
    body: z.string().check(z.trim(), z.minLength(1, t('bodyRequired'))),
    audience: z.enum(audiences),
    publishOn: z.string().check(
      z.minLength(1, t('dateRequired')),
      z.refine((value) => value === '' || value >= today, t('datePast')),
    ),
    important: z.boolean(),
  });

export function NoticeDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Notices');
  const common = useTranslations('Common');
  const publish = usePublishNotice();
  /** The school's own date, because a device clock can be wrong. */
  const today = useSchoolDay().data?.now.slice(0, 10);

  const close = () => {
    publish.reset();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title={t('formTitle')}
      description={t('formBody')}
      closeLabel={common('close')}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {common('cancel')}
          </Button>
          <Button type="submit" form={formId} loading={publish.isPending}>
            {t('submit')}
          </Button>
        </>
      }
    >
      <NoticeForm
        key={today}
        today={today ?? ''}
        error={publish.error}
        onSubmit={(draft) =>
          publish.mutate(draft, {
            onSuccess: ({ state }) => {
              toast.success(t(state === 'scheduled' ? 'scheduledToast' : 'published'));
              close();
            },
          })
        }
      />
    </Dialog>
  );
}

interface NoticeFormProps {
  today: string;
  error: unknown;
  onSubmit: (draft: NoticeDraft) => void;
}

function NoticeForm({ today, error, onSubmit }: NoticeFormProps) {
  const t = useTranslations('Notices');
  const problems = useTranslations('Problems');
  const { register, control, handleSubmit, formState } = useForm<NoticeDraft>({
    resolver: zodResolver(noticeSchema(t, today)),
    defaultValues: {
      title: '',
      body: '',
      audience: 'everyone',
      publishOn: today,
      important: false,
    },
  });
  const { errors } = formState;
  const format = useFormat();
  const publishOn = useWatch({ control, name: 'publishOn' });
  return (
    <form id={formId} noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-5">
      {error ? <Alert live tone="danger" title={problems(toProblem(error).code)} /> : null}
      <Field
        label={t('fieldTitle')}
        hint={t('fieldTitleHint')}
        error={errors.title?.message}
        required
      >
        <Input autoComplete="off" {...register('title')} />
      </Field>
      <Field label={t('fieldBody')} error={errors.body?.message} required>
        <Textarea {...register('body')} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('fieldAudience')} required>
          <Controller
            control={control}
            name="audience"
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={field.onChange}
                options={audiences.map((value) => ({ value, label: t(`audience_${value}`) }))}
              />
            )}
          />
        </Field>
        <Field
          label={t('fieldDate')}
          // The browser draws the date box in its own order, so the date is also spelled out.
          hint={
            publishOn
              ? format.dateTime(new Date(`${publishOn}T12:00:00+06:00`), 'fullDate')
              : undefined
          }
          error={errors.publishOn?.message}
          required
        >
          <DateInput min={today} {...register('publishOn')} />
        </Field>
      </div>
      <Controller
        control={control}
        name="important"
        render={({ field }) => (
          <Checkbox
            label={t('fieldImportant')}
            hint={t('fieldImportantHint')}
            checked={field.value}
            onCheckedChange={(checked) => field.onChange(checked === true)}
          />
        )}
      />
    </form>
  );
}
