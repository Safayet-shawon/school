'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FormProvider, useForm, useFormContext, useWatch, type Resolver } from 'react-hook-form';
import { communicationsService as service } from '@/api/services/communications';
import { toProblem, type ApiProblem } from '@/api/problem';
import type { CommunicationNotice, CommunicationOptions } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Field } from '@/design-system/components/field';
import { Textarea } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRouter } from '@/i18n/navigation';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink } from '@/shared/finance/parts';
import { FieldLetters } from '@/shared/forms/field-letters';
import {
  BothLanguages,
  CheckField,
  ChecksField,
  DateField,
  RadioField,
} from '@/shared/forms/fields';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { useErrorText } from '@/shared/forms/use-error-text';
import { ProblemAlert } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useSettled } from '@/shared/records/use-settled';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard } from '../parts';
import { PlacesField } from './audience-field';
import { NoticePreview, Reach, useHubPath } from './parts';
import { useNotice, useNoticeKey, useOptions, useReach } from './queries';
import {
  audiences,
  channels,
  contentFrom,
  emptyNotice,
  mostBody,
  noticeSchema,
  targetFrom,
  valuesOf,
  type NoticeValues,
} from './schema';

export function NewNoticePage({ today }: { today: string }) {
  const t = useTranslations('Leadership.editor');
  const hub = useTranslations('Leadership.hub');
  const path = useHubPath();
  const options = useOptions();
  return (
    <>
      <BackLink href={path()}>{hub('title')}</BackLink>
      <PageHeader title={t('newTitle')} description={t('about')} />
      <QueryView query={options} loading={<LoadingCard />}>
        {(data) => <Editor options={data} values={emptyNotice(today, data.whole)} today={today} />}
      </QueryView>
    </>
  );
}

export function EditNoticePage({ noticeId, today }: { noticeId: string; today: string }) {
  const t = useTranslations('Leadership.editor');
  const path = useHubPath();
  const options = useOptions();
  const query = useNotice(noticeId);
  return (
    <>
      <BackLink href={path(`/${noticeId}`)}>{t('backToNotice')}</BackLink>
      <PageHeader title={t('editTitle')} description={t('about')} />
      <QueryView query={query} loading={<LoadingCard />} page>
        {(notice) => (
          <QueryView query={options} loading={<LoadingCard />}>
            {(data) => (
              <Editor
                // A newer version starts the form again, so nobody writes over it unseen.
                key={notice.version}
                options={data}
                notice={notice}
                values={valuesOf(notice, today)}
                today={today}
              />
            )}
          </QueryView>
        )}
      </QueryView>
    </>
  );
}

interface EditorProps {
  options: CommunicationOptions;
  values: NoticeValues;
  notice?: CommunicationNotice;
  today: string;
}

/** Writes a draft. Nothing goes out from here: that is the next page, after another look. */
function Editor({ options, values, notice, today }: EditorProps) {
  const t = useTranslations('Leadership.editor');
  const router = useRouter();
  const path = useHubPath();
  const keyFor = useSubmissionKey();
  const noticeKey = useNoticeKey(notice?.id ?? '');
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const [saved, setSaved] = useState(false);
  const form = useForm<NoticeValues>({
    resolver: zodResolver(noticeSchema(today)) as unknown as Resolver<NoticeValues>,
    defaultValues: values,
  });
  const save = useChange(
    (content: ReturnType<typeof contentFrom>) =>
      notice
        ? service.change(notice.id, { ...content, version: notice.version })
        : service.create({ ...content, submissionKey: keyFor(content) }),
    notice ? noticeKey : undefined,
  );
  const submit = form.handleSubmit(async (answers) => {
    setProblem(null);
    try {
      const result = await save.mutateAsync(contentFrom(answers));
      setSaved(true);
      toast.success(t('saved'));
      router.push(path(`/${result.id}`));
    } catch (error) {
      const found = toProblem(error);
      setProblem(found);
      for (const [field, message] of Object.entries(found.fields)) {
        form.setError(field as keyof NoticeValues, { type: 'server', message });
      }
    }
  });
  return (
    <FormProvider {...form}>
      <LeaveGuard active={form.formState.isDirty && !saved} onLeave={() => setSaved(true)} />
      <form
        noValidate
        onSubmit={submit}
        className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]"
      >
        <div className="grid grid-cols-1 gap-6">
          {problem ? (
            <ProblemAlert problem={problem} onReload={() => window.location.reload()} />
          ) : null}
          <Card>
            <CardHeader title={t('words')} />
            <div className="grid gap-5 px-4 pb-5 md:px-6">
              <TemplateField templates={options.templates} whole={options.whole} />
              <BothLanguages name="title" label={t('title')} hint={t('titleHint')} />
              <BodyField />
              <CheckField name="important" label={t('important')} hint={t('importantHint')} />
            </div>
          </Card>
          <Card>
            <CardHeader title={t('who')} />
            <div className="grid gap-5 px-4 pb-5 md:px-6">
              <WhoFields options={options} />
            </div>
          </Card>
          <Card>
            <CardHeader title={t('when')} />
            <div className="grid gap-5 px-4 pb-5 md:px-6">
              <DateField
                name="publishOn"
                label={t('publishOn')}
                min={today}
                className="sm:max-w-xs"
              />
              <ChannelsField />
            </div>
          </Card>
        </div>
        <div className="grid gap-6 xl:sticky xl:top-24">
          <Card>
            <CardHeader title={t('preview')} />
            <div className="grid gap-5 px-4 pb-5 md:px-6 [&_.lg\:grid-cols-2]:xl:grid-cols-1">
              <Preview />
              <LiveReach />
            </div>
          </Card>
          <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
            {t('save')}
          </Button>
          <p className="-mt-3 text-caption text-ink-muted">{t('saveHint')}</p>
        </div>
      </form>
    </FormProvider>
  );
}

function TemplateField({
  templates,
  whole,
}: {
  templates: CommunicationOptions['templates'];
  whole: boolean;
}) {
  const t = useTranslations('Leadership.editor');
  const localized = useLocalized();
  const { setValue, control } = useFormContext<NoticeValues>();
  const chosen = useWatch({ control, name: 'templateId' });
  return (
    <Field label={t('template')} hint={t('templateHint')}>
      <Select
        value={chosen ?? '*'}
        onValueChange={(id) => {
          const found = templates.find((template) => template.id === id);
          const dirty = { shouldDirty: true };
          setValue('templateId', found?.id ?? null, dirty);
          if (!found) return;
          setValue('title', found.title, dirty);
          setValue('body', found.body, dirty);
          setValue('audience', found.audience, dirty);
          if (!whole) setValue('reach', 'places', dirty);
        }}
        options={[
          { value: '*', label: t('noTemplate') },
          ...templates.map(({ id, name }) => ({ value: id, label: localized(name) })),
        ]}
      />
    </Field>
  );
}

function BodyField() {
  const t = useTranslations('Leadership.editor');
  const common = useTranslations('Common');
  const words = useErrorText('Leadership.errors');
  const { register, formState } = useFormContext<NoticeValues>();
  const problem = formState.errors.body;
  // Nothing written at all is a problem of both boxes, and is said once, at the first.
  const both = (problem as { message?: string } | undefined)?.message ?? problem?.root?.message;
  return (
    <fieldset>
      <legend className="mb-1.5 text-label font-semibold">{t('body')}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['en', 'bn'] as const).map((language) => (
          <Field
            key={language}
            label={
              <span className="font-medium text-ink-secondary">
                {common(language === 'en' ? 'inEnglish' : 'inBangla')}
              </span>
            }
            error={words(problem?.[language]?.message ?? (language === 'en' ? both : undefined))}
            count={<FieldLetters name={`body.${language}`} most={mostBody} />}
            required
          >
            <Textarea rows={6} lang={language} {...register(`body.${language}`)} />
          </Field>
        ))}
      </div>
    </fieldset>
  );
}

function WhoFields({ options }: { options: CommunicationOptions }) {
  const t = useTranslations('Leadership.editor');
  const notices = useTranslations('Notices');
  const roles = useTranslations('Admin.roles.names');
  const { control } = useFormContext<NoticeValues>();
  const audience = useWatch({ control, name: 'audience' });
  const reach = useWatch({ control, name: 'reach' });
  return (
    <>
      <RadioField
        name="audience"
        label={t('audience')}
        required
        columns="sm:grid-cols-2"
        options={audiences.map((value) => ({ value, label: notices(`audience_${value}`) }))}
      />
      {options.whole ? (
        <RadioField
          name="reach"
          label={t('reach')}
          required
          columns="sm:grid-cols-2"
          options={[
            { value: 'all', label: t('reach_all') },
            { value: 'places', label: t('reach_places') },
          ]}
        />
      ) : (
        <p className="text-label text-ink-secondary">{t('partOnly')}</p>
      )}
      {reach === 'places' ? <PlacesField classes={options.classes} /> : null}
      {audience === 'staff' ? (
        <ChecksField
          name="roles"
          label={t('roles')}
          hint={t('rolesHint')}
          options={options.roles.map((value) => ({ value, label: roles(value) }))}
        />
      ) : null}
    </>
  );
}

function ChannelsField() {
  const t = useTranslations('Leadership');
  return (
    <ChecksField
      name="channels"
      label={t('editor.channels')}
      hint={t('editor.channelsHint')}
      options={channels.map((value) => ({ value, label: t(`hub.channel_${value}`) }))}
    />
  );
}

function Preview() {
  const { control } = useFormContext<NoticeValues>();
  const [title, body, important] = useWatch({ control, name: ['title', 'body', 'important'] });
  return <NoticePreview title={title} body={body} important={important} />;
}

function LiveReach() {
  const t = useTranslations('Leadership.editor');
  const { control } = useFormContext<NoticeValues>();
  const [audience, reach, classIds, sectionIds, roles, chosen] = useWatch({
    control,
    name: ['audience', 'reach', 'classIds', 'sectionIds', 'roles', 'channels'],
  });
  const print = JSON.stringify(
    targetFrom({ audience, reach, classIds, sectionIds, roles, channels: chosen }),
  );
  // Several boxes are often ticked in a row. Only the choice they end at is counted.
  const settled = useSettled(print);
  const target = JSON.parse(settled) as ReturnType<typeof targetFrom>;
  const ready = reach === 'all' || classIds.length + sectionIds.length > 0;
  const query = useReach(target, ready);
  return (
    <div aria-live="polite" className="rounded-control bg-canvas p-4">
      {ready && query.data ? (
        <Reach reach={query.data} />
      ) : (
        <p className="text-label text-ink-secondary">{t('chooseFirst')}</p>
      )}
    </div>
  );
}
