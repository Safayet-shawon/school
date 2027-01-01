'use client';

import { MailOpen, Plus, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { aiService } from '@/api/services/ai';
import type { AiOptions, AiReportConfig } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Checkbox } from '@/design-system/components/choice';
import { Field, FieldError } from '@/design-system/components/field';
import { DateInput } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { aiLimits } from '@/platform/ai/paper-plan';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useErrorText } from '@/shared/forms/use-error-text';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { Cost } from '../cost';
import { DraftRows } from '../drafts-page';
import { JobPanel, OpenDraft } from '../job-panel';
import { DemoNotice } from '../parts';
import { useAiDrafts, useAiOptions } from '../queries';
import { useJobInAddress } from '../use-job-in-address';

export function ReportFormPage() {
  const t = useTranslations('Ai.report');
  const common = useTranslations('Common');
  const options = useAiOptions();
  const drafts = useAiDrafts({ page: 1, pageSize: 10, tool: 'guardian_report' });
  const [jobId, setJobId] = useJobInAddress();
  const loading = <SkeletonRows rows={4} label={common('loading')} />;
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <DemoNotice />
      <div className="grid max-w-4xl gap-4">
        {jobId ? (
          <JobPanel
            jobId={jobId}
            open={(job) => <OpenDraft job={job} />}
            again={
              <Button variant="secondary" onClick={() => setJobId(null)}>
                <Plus aria-hidden />
                {t('another')}
              </Button>
            }
          />
        ) : null}
        <div hidden={jobId !== null}>
          <QueryView query={options} loading={loading}>
            {(data) =>
              data.reports.length > 0 ? (
                <ReportForm options={data} onStarted={setJobId} />
              ) : (
                <StateMessage icon={MailOpen} title={t('noClass')} description={t('noClassBody')} />
              )
            }
          </QueryView>
        </div>
        <Card>
          <CardHeader title={t('drafts')} description={t('draftsBody')} />
          <QueryView query={drafts} loading={loading}>
            {(data) => <DraftRows drafts={data.items} empty={t('noDrafts')} />}
          </QueryView>
        </Card>
      </div>
    </>
  );
}

function ReportForm({
  options,
  onStarted,
}: {
  options: AiOptions;
  onStarted: (id: string) => void;
}) {
  const t = useTranslations('Ai.report');
  const localized = useLocalized();
  const format = useFormat();
  const words = useErrorText('Ai.errors');
  const refusal = useRefusal('Ai.errors');
  const keyFor = useSubmissionKey();
  const [config, setConfig] = useState<AiReportConfig>({
    sectionId: options.reports.length === 1 ? options.reports[0]!.section.id : '',
    studentIds: [],
    period: 'month',
    on: options.today,
  });
  // The same request pressed twice is one job. Asked for again afterwards, it is another.
  const [round, setRound] = useState(0);
  const [missing, setMissing] = useState<Record<string, string>>({});
  const begin = useChange((value: AiReportConfig) =>
    aiService.startReports({ ...value, submissionKey: keyFor([round, value]) }),
  );
  const set = (change: Partial<AiReportConfig>) => {
    setConfig((now) => ({ ...now, ...change }));
    setMissing({});
    begin.reset();
  };
  const fields = begin.error ? toProblem(begin.error).fields : missing;
  const students = options.reports.find(({ section }) => section.id === config.sectionId)?.students;
  const count = config.studentIds.length;
  return (
    <Card>
      <form
        noValidate
        className="grid gap-5 p-4 md:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const empty = {
            ...(config.sectionId ? {} : { sectionId: 'choose' }),
            ...(config.on ? {} : { on: 'choose' }),
            ...(count > 0 ? {} : { studentIds: 'choose' }),
          };
          if (Object.keys(empty).length > 0) setMissing(empty);
          else
            begin.mutate(config, {
              onSuccess: ({ id }) => {
                setRound((now) => now + 1);
                onStarted(id);
              },
            });
        }}
      >
        {begin.error ? <Alert live tone="danger" title={refusal(begin.error) ?? ''} /> : null}
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label={t('section')} required error={words(fields.sectionId)}>
            <Select
              options={options.reports.map(({ section }) => ({
                value: section.id,
                label: localized(section.name),
              }))}
              value={config.sectionId}
              onValueChange={(sectionId) => set({ sectionId, studentIds: [] })}
            />
          </Field>
          <div>
            <p className="mb-2 text-label font-semibold">{t('period')}</p>
            <Segmented
              label={t('period')}
              value={config.period}
              onValueChange={(period) => set({ period })}
              options={(['week', 'month'] as const).map((value) => ({
                value,
                label: t(`periods.${value}`),
              }))}
            />
          </div>
          <Field label={t('on')} hint={t('onHint')} required error={words(fields.on)}>
            <DateInput
              value={config.on}
              max={options.today}
              onChange={(event) => set({ on: event.target.value })}
            />
          </Field>
        </div>
        {students ? (
          <fieldset>
            <legend className="text-label font-semibold">{t('students')}</legend>
            <p className="text-label text-ink-secondary">
              {t('studentsHint', {
                count: format.number(count),
                most: format.number(aiLimits.students),
              })}
            </p>
            <div className="mt-1 grid gap-x-5 sm:grid-cols-2 lg:grid-cols-3">
              {students.map(({ id, name, roll }) => {
                const on = config.studentIds.includes(id);
                return (
                  <Checkbox
                    key={id}
                    label={`${format.number(roll)}. ${localized(name)}`}
                    checked={on}
                    disabled={!on && count >= aiLimits.students}
                    onCheckedChange={(next) =>
                      set({
                        studentIds: students
                          .map((row) => row.id)
                          .filter((row) =>
                            row === id ? next === true : config.studentIds.includes(row),
                          ),
                      })
                    }
                  />
                );
              })}
            </div>
            <FieldError message={words(fields.studentIds)} />
          </fieldset>
        ) : null}
        <Cost of="guardianReport" times={Math.max(1, count)}>
          {t('costBody')}
        </Cost>
        <Button type="submit" loading={begin.isPending} className="justify-self-start">
          <Sparkles aria-hidden />
          {t('generate')}
        </Button>
      </form>
    </Card>
  );
}
