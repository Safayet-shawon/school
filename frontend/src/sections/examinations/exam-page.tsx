'use client';

import { ArrowLeft, Ban, Pencil } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { examinationService } from '@/api/services/examinations';
import type { ExamAction, ExamDetail } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { ExamBadge, SampleRules } from '@/shared/examinations/badges';
import { MarksProgress } from '@/shared/examinations/exam-progress';
import { ExamHistory } from '@/shared/examinations/history';
import { useExam, useExamOptions, useExamKeys } from '@/shared/examinations/queries';
import { StepButton } from '@/shared/examinations/step-button';
import { Facts } from '@/shared/forms/facts';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { QueryView } from '@/shared/shell/query-view';
import { ScheduleEditor } from './schedule-editor';

export function ExamPage({ examId }: { examId: string }) {
  const t = useTranslations('Examinations.examPage');
  const common = useTranslations('Common');
  const query = useExam(examId);
  return (
    <>
      <Link
        href="/examinations/exams"
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('back')}
      </Link>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(exam) => <View exam={exam} />}
      </QueryView>
    </>
  );
}

const nextPaths: Record<ExamAction, (id: string) => string> = {
  publish_schedule: (id) => `/examinations/exams/${id}?tab=schedule`,
  follow_marks: (id) => `/examinations/marks?examId=${id}`,
  verify_marks: (id) => `/examinations/verification?examId=${id}`,
  approve_marks: (id) => `/examinations/marks?examId=${id}&state=verified`,
  publish_results: (id) => `/examinations/results/${id}`,
};

function View({ exam }: { exam: ExamDetail }) {
  const t = useTranslations('Examinations.examPage');
  const keys = useExamKeys();
  const localized = useLocalized();
  const { summary, may } = exam;
  const next = summary.nextAction;
  return (
    <>
      <PageHeader
        title={localized(summary.name)}
        description={`${summary.reference} · ${localized(summary.type.name)} · ${localized(summary.year.name)}`}
        action={
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            <ExamBadge kind="stage" value={summary.stage} />
            {may.configure || may.changeDates ? (
              <Button asChild variant="secondary">
                <Link href={`/examinations/exams/${summary.id}/edit`}>
                  <Pencil aria-hidden />
                  {t('edit')}
                </Link>
              </Button>
            ) : null}
            {may.cancel ? (
              <StepButton
                label={t('cancel')}
                icon={Ban}
                variant="secondary"
                tone="danger"
                title={t('cancelTitle', { exam: localized(summary.name) })}
                description={t('cancelBody')}
                reason="required"
                facts={['cancel', summary.id, summary.version]}
                done={t('cancelled')}
                record={keys.exam(summary.id)}
                send={(reason, submissionKey) =>
                  examinationService.cancel(summary.id, {
                    version: summary.version,
                    submissionKey,
                    reason,
                  })
                }
              />
            ) : null}
          </div>
        }
      />
      {next ? (
        <Alert tone="info" title={t(`next.${next}`)} className="mb-4">
          {/* The schedule is published in the tab right below. */}
          {next === 'publish_schedule' ? null : (
            <Link
              href={nextPaths[next](summary.id)}
              className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline md:min-h-0"
            >
              {t(`nextLink.${next}`)}
            </Link>
          )}
        </Alert>
      ) : null}
      <PageTabs
        label={localized(summary.name)}
        tabs={[
          { value: 'overview', label: t('overview'), content: <Overview exam={exam} /> },
          { value: 'schedule', label: t('schedule'), content: <ScheduleTab exam={exam} /> },
          {
            value: 'history',
            label: t('history'),
            content: (
              <Card className="p-4 md:p-6">
                <ExamHistory items={exam.history} />
              </Card>
            ),
          },
        ]}
      />
    </>
  );
}

function ScheduleTab({ exam }: { exam: ExamDetail }) {
  const common = useTranslations('Common');
  const options = useExamOptions();
  return (
    <QueryView
      query={options}
      loading={
        <Card>
          <SkeletonRows rows={5} label={common('loading')} />
        </Card>
      }
    >
      {/* A saved schedule starts a new editor, so an older one can never be saved over it. */}
      {(data) => <ScheduleEditor key={exam.summary.version} exam={exam} options={data} />}
    </QueryView>
  );
}

function Overview({ exam }: { exam: ExamDetail }) {
  const t = useTranslations('Examinations.examPage');
  const words = useTranslations('Examinations');
  const setup = useTranslations('Examinations.setup');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const { summary, config, policy } = exam;
  const names = new Map(exam.names.map((row) => [row.id, localized(row.name)]));
  return (
    <div className="grid gap-4">
      <SampleRules policy={policy} />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t('facts')} />
          <div className="px-4 pb-4 md:px-6">
            <Facts
              items={[
                [t('days'), dates.range(summary.startsOn, summary.endsOn)],
                [t('term'), summary.term ? localized(summary.term.name) : t('noTerm')],
                [words('classes'), summary.classes.map(({ name }) => localized(name)).join(', ')],
                [t('marksDays'), dates.range(summary.marksOpenOn, summary.marksCloseOn)],
                [t('approvals'), format.number(config.approvalsNeeded)],
                [setup('invigilators'), format.number(config.invigilatorsPerRoom)],
                [
                  setup('rules'),
                  setup('rulesChoice', {
                    scale: localized(policy.template.name),
                    number: format.number(policy.revision),
                  }),
                ],
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title={t('marks')} />
          <div className="px-4 pb-5 md:px-6">
            <MarksProgress exam={summary} />
          </div>
        </Card>
      </div>
      <Card>
        <CardHeader title={t('subjects')} />
        <DataTable
          caption={t('subjects')}
          rows={config.subjects}
          getKey={(row) => row.id}
          columns={[
            {
              key: 'subject',
              header: words('subject'),
              role: 'lead',
              cell: (row) => (
                <>
                  <span className="block font-semibold">{names.get(row.subjectId)}</span>
                  <span className="block text-label text-ink-secondary">
                    {names.get(row.classId)}
                    {row.optional ? ` · ${words('results.optional')}` : ''}
                  </span>
                </>
              ),
            },
            {
              key: 'parts',
              header: t('parts'),
              cell: (row) =>
                row.components
                  .map((part) =>
                    part.passMarks === null
                      ? `${localized(part.name)} ${format.number(part.maxMarks)}`
                      : t('partWithPass', {
                          part: localized(part.name),
                          max: format.number(part.maxMarks),
                          pass: format.number(part.passMarks),
                        }),
                  )
                  .join(' + '),
            },
            {
              key: 'sections',
              header: t('sections'),
              cell: (row) => row.sectionIds.map((id) => names.get(id)).join('; '),
            },
          ]}
        />
      </Card>
    </div>
  );
}
