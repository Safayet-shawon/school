'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CircleSlash } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FormProvider, useForm, useWatch, type Resolver } from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem, type ApiProblem } from '@/api/problem';
import type { Application, EnrollmentInput, EnrollmentOptions, Registration } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { FieldError } from '@/design-system/components/field';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { QueryView } from '@/shared/shell/query-view';
import { FormCard } from '../institution/settings-form';
import { Facts } from '../kit/facts';
import { NumberField, RadioField, SelectField, TextField, TwoColumns } from '../kit/fields';
import { ProblemAlert } from '../kit/form-drawer';
import { PageHeader } from '../kit/page-header';
import { useRefreshAdmin } from '../kit/queries';
import { choice, maybe, shortCode, whole } from '../kit/schemas';
import { useErrorText } from '../kit/use-error-text';
import { EnrolledView } from '../students/registration-sheet';
import { useApplication, useEnroll, useEnrollmentOptions } from './queries';

type Values = Omit<EnrollmentInput, 'version'>;

/** Turns one accepted applicant into a student. Everything is chosen here and saved at once. */
export function EnrollPage({ applicationId }: { applicationId: string }) {
  const t = useTranslations('Admission.enroll');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const query = useApplication(applicationId);
  const [done, setDone] = useState<Registration | null>(null);
  const loading = (
    <Card>
      <SkeletonRows rows={8} label={common('loading')} />
    </Card>
  );
  if (done) return <EnrolledView registration={done} />;
  return (
    <QueryView page query={query} loading={loading}>
      {(application) => (
        <>
          <Link
            href={`/admin/admission/applications/${applicationId}`}
            className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {localized(application.name)}
          </Link>
          <PageHeader
            title={t('title', { name: localized(application.name) })}
            description={t('description', { reference: application.reference })}
          />
          {application.allowed.includes('enroll') ? (
            <Ready application={application} loading={loading} onDone={setDone} />
          ) : (
            <Card>
              <StateMessage
                icon={CircleSlash}
                title={t('notReady')}
                description={t('notReadyBody')}
                action={
                  <Button asChild variant="secondary">
                    <Link href={`/admin/admission/applications/${applicationId}`}>
                      {t('openApplication')}
                    </Link>
                  </Button>
                }
              />
            </Card>
          )}
        </>
      )}
    </QueryView>
  );
}

function Ready({
  application,
  loading,
  onDone,
}: {
  application: Application;
  loading: React.ReactNode;
  onDone: (registration: Registration) => void;
}) {
  const options = useEnrollmentOptions(application.id, true);
  return (
    <QueryView query={options} loading={loading}>
      {(choices) => <EnrollForm application={application} options={choices} onDone={onDone} />}
    </QueryView>
  );
}

function EnrollForm({
  application,
  options,
  onDone,
}: {
  application: Application;
  options: EnrollmentOptions;
  onDone: (registration: Registration) => void;
}) {
  const t = useTranslations('Admission.enroll');
  const records = useTranslations('Records');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();

  const errorText = useErrorText();
  const refresh = useRefreshAdmin();
  const enroll = useEnroll(application.id);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const [asking, setAsking] = useState(false);
  const { sections, sessions } = options;
  // The emptiest section is offered first, because that keeps the sections even.
  const first = sections.toSorted((a, b) => b.available - a.available)[0];
  const form = useForm<Values>({
    resolver: zodResolver(
      z.object({
        sectionId: choice(),
        sessionId: sessions.length > 0 ? choice() : maybe(),
        roll: whole(1, 9999),
        institutionalId: shortCode(),
        start: z.enum(['active', 'invited'], { error: 'required' }),
      }),
    ) as unknown as Resolver<Values>,
    defaultValues: {
      sectionId: first && first.available > 0 ? first.section.id : '',
      sessionId: sessions[0]?.id ?? null,
      roll: first?.nextRoll ?? 1,
      institutionalId: options.suggestedId,
      start: 'active',
    },
  });
  const values = useWatch({ control: form.control }) as Values;
  const place = sections.find((item) => item.section.id === values.sectionId);
  const name = localized(application.name);
  const refusal = (form.formState.errors as Record<string, { message?: string } | undefined>)
    .application?.message;

  const send = async () => {
    setProblem(null);
    try {
      onDone(await enroll.mutateAsync({ ...form.getValues(), version: application.version }));
    } catch (error) {
      const found = toProblem(error);
      setAsking(false);
      setProblem(found);
      for (const [field, code] of Object.entries(found.fields)) {
        form.setError(field as keyof Values, { type: 'server', message: code });
      }
    }
  };

  if (sections.length === 0) {
    return (
      <Card>
        <StateMessage icon={CircleSlash} title={t('placeNone')} />
      </Card>
    );
  }
  return (
    <FormProvider {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(() => setAsking(true))}
        className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]"
      >
        <div className="grid min-w-0 gap-4">
          {problem ? (
            <div>
              <ProblemAlert problem={problem} onReload={() => void refresh()} />
              {refusal ? <FieldError id="enroll-refused" message={errorText(refusal)} /> : null}
            </div>
          ) : null}
          <FormCard
            title={t('place')}
            description={t('placeBody', {
              class: localized(options.class.name),
              year: localized(options.year.name),
            })}
          >
            <RadioField
              name="sectionId"
              label={records('section')}
              required
              columns="sm:grid-cols-2"
              options={sections.map((item) => ({
                value: item.section.id,
                label: records('sectionNamed', { name: localized(item.section.name) }),
                hint: t('placeHint', {
                  where: [item.group, item.shift, item.campus]
                    .flatMap((ref) => (ref ? [localized(ref.name)] : []))
                    .join(', '),
                  seats:
                    item.available > 0
                      ? t('seats', {
                          free: format.number(item.available),
                          capacity: format.number(item.capacity),
                        })
                      : t('full'),
                }),
                disabled: item.available === 0,
              }))}
              onChoose={(id) => {
                const next = sections.find((item) => item.section.id === id);
                if (next) form.setValue('roll', next.nextRoll, { shouldValidate: true });
              }}
            />
            {sessions.length > 0 ? (
              <SelectField
                name="sessionId"
                label={records('session')}
                required
                className="sm:max-w-80"
                options={sessions.map((item) => ({ value: item.id, label: localized(item.name) }))}
              />
            ) : null}
          </FormCard>
          <FormCard title={t('numbers')} description={t('numbersBody')}>
            <TwoColumns>
              <NumberField
                name="roll"
                label={records('roll')}
                hint={t(`rollHint_${options.rollScope}`)}
                min={1}
                max={9999}
              />
              <TextField
                name="institutionalId"
                label={records('studentId')}
                hint={t('idHint')}
                required
              />
            </TwoColumns>
          </FormCard>
          <FormCard title={t('account')} description={t('accountBody')}>
            <RadioField
              name="start"
              label={t('start')}
              required
              columns="sm:grid-cols-2"
              options={(['active', 'invited'] as const).map((value) => ({
                value,
                label: t(`start_${value}`),
                hint: t(`start_${value}Hint`),
              }))}
            />
          </FormCard>
        </div>
        <Card className="xl:sticky xl:top-24">
          <CardHeader title={t('check')} />
          <div className="px-4 pb-5 md:px-6">
            <Facts
              items={[
                [records('student'), name],
                [records('year'), localized(options.year.name)],
                [records('class'), localized(options.class.name)],
                ...(place?.group
                  ? ([[records('group'), localized(place.group.name)]] as const)
                  : []),
                [records('section'), place ? localized(place.section.name) : '–'],
                [records('shift'), place ? localized(place.shift.name) : '–'],
                [records('campus'), place ? localized(place.campus.name) : '–'],
                [records('roll'), Number.isFinite(values.roll) ? format.number(values.roll) : '–'],
                [records('studentId'), values.institutionalId.toUpperCase() || '–'],
              ]}
            />
            <Button type="submit" size="lg" className="mt-4 w-full">
              {t('submit')}
            </Button>
          </div>
        </Card>
      </form>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t('ask', { name })}
        description={t('askBody', {
          section: place
            ? `${localized(options.class.name)}, ${records('sectionNamed', { name: localized(place.section.name) })}`
            : '',
          roll: Number.isFinite(values.roll) ? format.number(values.roll) : '',
          id: values.institutionalId.toUpperCase(),
        })}
        confirmLabel={t('submit')}
        cancelLabel={common('cancel')}
        loading={enroll.isPending}
        onConfirm={() => void send()}
      />
    </FormProvider>
  );
}
