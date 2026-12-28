'use client';

import { useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  KeyRound,
  LockKeyhole,
  Printer,
  RotateCcw,
  Send,
  Undo2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { examinationService } from '@/api/services/examinations';
import type { Paper, PaperPrint } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Disclosure } from '@/design-system/components/collapsible';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { ExamBadge } from './badges';
import { ExamHistory } from './history';
import { PaperEditor } from './paper-editor';
import { PaperPrintView } from './paper-print';
import { usePaper, useExamKeys } from './queries';
import type { ExamBase } from './query';
import { StepButton } from './step-button';

function Back({ base }: { base: ExamBase }) {
  const t = useTranslations('Examinations.papers');
  return (
    <Link
      href={`${base}/question-papers`}
      className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline print:hidden"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {t('back')}
    </Link>
  );
}

export function NewPaperPage({ base }: { base: ExamBase }) {
  const t = useTranslations('Examinations.papers');
  const router = useRouter();
  return (
    <>
      <Back base={base} />
      <PageHeader title={t('add')} description={t('addBody')} />
      <PaperEditor
        paper={null}
        onSaved={(paper) => router.replace(`${base}/question-papers/${paper.summary.id}`)}
      />
    </>
  );
}

export function PaperPage({ paperId, base }: { paperId: string; base: ExamBase }) {
  const common = useTranslations('Common');
  const query = usePaper(paperId);
  const [print, setPrint] = useState<PaperPrint | null>(null);
  if (print) return <PaperPrintView paper={print} onClose={() => setPrint(null)} />;
  return (
    <>
      <Back base={base} />
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(paper) => <View paper={paper} onOpen={setPrint} />}
      </QueryView>
    </>
  );
}

function View({ paper, onOpen }: { paper: Paper; onOpen: (print: PaperPrint) => void }) {
  const t = useTranslations('Examinations.papers');
  const keys = useExamKeys();
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const refusal = useRefusal('Examinations.errors');
  const { summary, may } = paper;
  const facts = [summary.id, summary.version];
  const command = (submissionKey: string) => ({ version: summary.version, submissionKey });
  const open = useMutation({
    mutationFn: (kind: 'print' | 'answer_key') =>
      examinationService.openPaper(summary.id, { kind }),
    onSuccess: onOpen,
    onError: (error) => toast.error(refusal(error) ?? ''),
  });
  return (
    <>
      <PageHeader
        title={`${summary.reference}: ${summary.title}`}
        description={`${localized(summary.subject.name)}, ${localized(summary.class.name)} · ${localized(
          summary.exam.name,
        )} · ${localized(summary.author)}`}
        action={
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            <ExamBadge kind="paperStatus" value={summary.status} />
            {may.print ? (
              <Button
                variant="secondary"
                loading={open.isPending && open.variables === 'print'}
                onClick={() => open.mutate('print')}
              >
                <Printer aria-hidden />
                {t('preview')}
              </Button>
            ) : null}
            {may.answers ? (
              <Button
                variant="secondary"
                loading={open.isPending && open.variables === 'answer_key'}
                onClick={() => open.mutate('answer_key')}
              >
                <KeyRound aria-hidden />
                {t('answerKey')}
              </Button>
            ) : null}
          </div>
        }
      />
      <div className="mb-4 grid gap-3 empty:hidden">
        {summary.returned !== null ? (
          <Alert tone="warning" title={t('returnedTitle')}>
            {summary.returned}
          </Alert>
        ) : null}
      </div>
      {may.submit || may.review || may.lock || may.revise ? (
        <Card className="mb-4">
          <CardHeader title={t('nextStep')} description={t(`stepBody.${summary.status}`)} />
          <div className="flex flex-wrap gap-2 px-4 pb-5 md:px-6 max-sm:[&>*]:w-full">
            {may.submit ? (
              <StepButton
                label={t('submit')}
                icon={Send}
                title={t('submitTitle')}
                description={t('submitBody')}
                facts={['submit', facts]}
                record={keys.paper(summary.id)}
                send={(_, key) => examinationService.submitPaper(summary.id, command(key))}
              />
            ) : null}
            {may.review ? (
              <>
                <StepButton
                  label={t('approve')}
                  icon={BadgeCheck}
                  title={t('approveTitle')}
                  description={t('approveBody')}
                  reason="optional"
                  facts={['approved', facts]}
                  record={keys.paper(summary.id)}
                  send={(note, key) =>
                    examinationService.reviewPaper(summary.id, {
                      ...command(key),
                      decision: 'approved',
                      note,
                    })
                  }
                />
                <StepButton
                  label={t('return')}
                  icon={Undo2}
                  variant="secondary"
                  title={t('returnTitle')}
                  description={t('returnBody')}
                  reason="required"
                  facts={['rejected', facts]}
                  record={keys.paper(summary.id)}
                  send={(note, key) =>
                    examinationService.reviewPaper(summary.id, {
                      ...command(key),
                      decision: 'rejected',
                      note,
                    })
                  }
                />
              </>
            ) : null}
            {may.lock ? (
              <StepButton
                label={t('lock')}
                icon={LockKeyhole}
                title={t('lockTitle')}
                description={t('lockBody')}
                facts={['lock', facts]}
                record={keys.paper(summary.id)}
                send={(_, key) => examinationService.lockPaper(summary.id, command(key))}
              />
            ) : null}
            {may.revise ? (
              <StepButton
                label={t('revise')}
                icon={RotateCcw}
                variant="secondary"
                title={t('reviseTitle')}
                description={t('reviseBody')}
                reason="required"
                facts={['revise', facts]}
                record={keys.paper(summary.id)}
                send={(reason, key) =>
                  examinationService.revisePaper(summary.id, { ...command(key), reason })
                }
              />
            ) : null}
          </div>
        </Card>
      ) : null}
      {/* A new revision starts a new editor, so nothing of an older one can be saved over it. */}
      <PaperEditor key={summary.version} paper={paper} />
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <Card className="px-4 py-2 md:px-6">
          <Disclosure title={t('history')}>
            <div className="pt-2 pb-4">
              <ExamHistory items={paper.history} />
              {paper.revisions.length > 0 ? (
                <ol className="mt-4 grid gap-1 text-label text-ink-secondary">
                  {paper.revisions.map((row) => (
                    <li key={row.revision}>
                      {t('revision', { number: format.number(row.revision) })}, {localized(row.by)},{' '}
                      {moment(row.at)}
                    </li>
                  ))}
                </ol>
              ) : null}
            </div>
          </Disclosure>
        </Card>
        {paper.access.length > 0 ? (
          <Card className="px-4 py-2 md:px-6">
            <Disclosure title={t('access')}>
              <div className="pt-2 pb-4">
                <ExamHistory items={paper.access} />
              </div>
            </Disclosure>
          </Card>
        ) : null}
      </div>
    </>
  );
}
