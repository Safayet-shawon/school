'use client';

import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { admissionsService } from '@/api/services/admissions';
import type { Application, ApplicationAction } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { whenOpened } from '@/design-system/lib/when-opened';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { ProblemAlert } from '../kit/form-drawer';
import { useRefreshAdmin } from '../kit/queries';
import { useDates } from '../kit/use-dates';
import type { DecisionStep } from './decision-dialog';
import { useApplicationChange } from './queries';

const AskForm = whenOpened(() => import('./application-forms').then((module) => module.AskForm));
const ScheduleForm = whenOpened(() =>
  import('./application-forms').then((module) => module.ScheduleForm),
);
const ResultForm = whenOpened(() =>
  import('./application-forms').then((module) => module.ResultForm),
);
const DecisionDialog = whenOpened(() =>
  import('./decision-dialog').then((module) => module.DecisionDialog),
);

type FormStep = 'ask' | 'schedule' | 'record_assessment';

/** What this application needs now, and what the reader may do about it. */
export function NextStep({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const change = useApplicationChange(application);
  const refresh = useRefreshAdmin();
  const [form, setForm] = useState({ open: false, key: 0, step: 'ask' as FormStep });
  const [asked, setAsked] = useState({ open: false, key: 0, step: 'accept' as DecisionStep });
  const show = (step: FormStep) => setForm(({ key }) => ({ open: true, key: key + 1, step }));
  const ask = (step: DecisionStep) => setAsked(({ key }) => ({ open: true, key: key + 1, step }));
  const formProps = {
    open: form.open,
    onOpenChange: (open: boolean) => setForm((current) => ({ ...current, open })),
    application,
  };
  const may = (action: ApplicationAction) => application.allowed.includes(action);
  const ready = application.blocks.length === 0;
  // Correcting details and checking papers have their own places on the page.
  const nothing = application.allowed.every(
    (action) => action === 'correct' || action === 'check_documents',
  );
  const decides = may('accept') || may('waitlist') || may('reject');

  return (
    <Card className="border-primary-line px-4 py-5 md:px-6" aria-labelledby="next-step">
      <p className="text-label font-semibold text-primary">{t('nowTitle')}</p>
      <StepText application={application} />
      {change.error ? (
        <div className="mt-3">
          <ProblemAlert
            problem={toProblem(change.error)}
            onReload={() => {
              change.reset();
              void refresh();
            }}
          />
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2 empty:hidden max-sm:*:w-full">
        {may('start') ? (
          <Button
            loading={change.isPending}
            onClick={() =>
              change.mutate(
                (id, version) =>
                  admissionsService.review(id, {
                    version,
                    step: 'start',
                    message: '',
                    documents: [],
                  }),
                { onSuccess: () => toast.success(t('done_start')) },
              )
            }
          >
            {t('start')}
          </Button>
        ) : null}
        {may('record_assessment') ? (
          <Button onClick={() => show('record_assessment')}>{t('record')}</Button>
        ) : null}
        {may('enroll') ? (
          <Button asChild>
            <Link href={`/admin/admission/applications/${application.id}/enroll`}>
              {t('enroll')}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        ) : null}
        {application.studentId ? (
          <Button asChild>
            <Link href={`/admin/students/${application.studentId}`}>
              {t('openStudent')}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        ) : null}
        {may('schedule') ? (
          <Button
            variant={application.nextStep === 'record_assessment' ? 'primary' : 'secondary'}
            onClick={() => show('schedule')}
          >
            {t('schedule')}
          </Button>
        ) : null}
        {may('ask') ? (
          <Button variant="secondary" onClick={() => show('ask')}>
            {t('ask')}
          </Button>
        ) : null}
        {may('resume') ? (
          <Button variant="secondary" onClick={() => ask('resume')}>
            {t('resume')}
          </Button>
        ) : null}
        {may('reopen') ? (
          <Button variant="secondary" onClick={() => ask('reopen')}>
            {t('reopen')}
          </Button>
        ) : null}
      </div>
      {nothing && !application.studentId ? (
        <p className="mt-3 text-label text-ink-muted">{t('notYours')}</p>
      ) : null}
      {decides ? (
        <section aria-label={t('decision')} className="mt-5 border-t border-line pt-4">
          {ready ? null : (
            <Alert tone="info" title={t('blocksTitle')} className="mb-4">
              <ul className="list-disc pl-5">
                {application.blocks.map((block) => (
                  <li key={block}>{t(`block_${block}`)}</li>
                ))}
              </ul>
            </Alert>
          )}
          <div className="flex flex-wrap gap-2 max-sm:*:w-full">
            {may('accept') ? (
              <Button
                variant={ready ? 'primary' : 'secondary'}
                onClick={() => ask(ready ? 'accept' : 'exception')}
              >
                {t('accept')}
              </Button>
            ) : null}
            {may('waitlist') ? (
              <Button variant="secondary" onClick={() => ask('waitlist')}>
                {t('waitlist')}
              </Button>
            ) : null}
            {may('reject') ? (
              <Button variant="ghost" className="text-danger" onClick={() => ask('reject')}>
                {t('reject')}
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}
      {form.step === 'ask' ? (
        <AskForm key={form.key} {...formProps} />
      ) : form.step === 'schedule' ? (
        <ScheduleForm key={form.key} {...formProps} />
      ) : (
        <ResultForm key={form.key} {...formProps} />
      )}
      <DecisionDialog
        key={`ask-${asked.key}`}
        open={asked.open}
        onOpenChange={(open: boolean) => setAsked((current) => ({ ...current, open }))}
        step={asked.step}
        application={application}
      />
    </Card>
  );
}

function StepText({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const words = useRecordWords();
  const format = useFormat();
  const dates = useDates();
  const { nextStep, status, documents, request, answer } = application;
  const planned = application.assessments.find((item) => item.status === 'scheduled');
  const title =
    nextStep === 'none' ? t(`now_${status as 'rejected' | 'enrolled'}`) : t(`now_${nextStep}`);
  const body =
    nextStep === 'check_documents'
      ? documents
        ? t('nowBody_check_documents', {
            verified: format.number(documents.verified),
            required: format.number(documents.required),
          })
        : t('documentsHidden')
      : nextStep === 'record_assessment' && planned
        ? t('nowBody_assessment_set', { date: dates.date(planned.heldOn) })
        : nextStep === 'decide' && status === 'waitlisted'
          ? t('nowBody_waitlisted')
          : nextStep === 'none'
            ? status === 'enrolled'
              ? t('nowBody_enrolled')
              : (application.events.at(-1)?.reason ?? '')
            : t(`nowBody_${nextStep}`);
  return (
    <>
      <h2 id="next-step" className="text-heading font-semibold">
        {title}
      </h2>
      <p className="max-w-[60ch] text-ink-secondary">{body}</p>
      {request ? (
        <blockquote className="mt-3 rounded-control bg-canvas px-4 py-3">
          <p className="text-label font-semibold text-ink-secondary">{t('asked')}</p>
          <p className="whitespace-pre-line">{request.message}</p>
          {request.documents.length > 0 ? (
            <p className="mt-1 text-label text-ink-secondary">
              {request.documents.map(words.document).join(', ')}
            </p>
          ) : null}
        </blockquote>
      ) : null}
      {answer ? (
        <blockquote className="mt-3 rounded-control bg-canvas px-4 py-3">
          <p className="text-label font-semibold text-ink-secondary">{t('answerFrom')}</p>
          <p className="whitespace-pre-line">{answer}</p>
        </blockquote>
      ) : null}
    </>
  );
}
