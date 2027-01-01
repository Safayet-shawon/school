'use client';

import { BookCheck, CircleCheck, FileLock, Printer, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { aiService } from '@/api/services/ai';
import type { AiPaperDraft } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Field } from '@/design-system/components/field';
import { Select } from '@/design-system/components/select';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere } from '@/platform/workspace-context';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { JobPanel } from '../job-panel';
import { DemoNotice, DraftBadge, DraftLabel, Versions, WithAside } from '../parts';
import { useAiKeys, useAiOptions, usePaperDraft } from '../queries';
import { AiStep } from '../step';
import { useAiPaths } from '../where';
import { AnswersPanel } from './answers';
import { DraftEditor } from './editor';

export function PaperDraftPage({ draftId }: { draftId: string }) {
  const common = useTranslations('Common');
  return (
    <QueryView
      query={usePaperDraft(draftId)}
      page
      loading={<SkeletonRows rows={6} label={common('loading')} />}
    >
      {(draft) => <Draft draft={draft} />}
    </QueryView>
  );
}

function Draft({ draft }: { draft: AiPaperDraft }) {
  const t = useTranslations('Ai.paper');
  const localized = useLocalized();
  const { base } = useAiPaths();
  const keys = useAiKeys();
  const [dirty, setDirty] = useState(false);
  return (
    <>
      <PageHeader
        title={draft.title}
        description={`${localized(draft.subject.name)}, ${localized(draft.class.name)}`}
        action={
          <>
            <DraftBadge status={draft.status} />
            <Button asChild variant="secondary">
              <Link href={`${base}/questions/${draft.id}/print`}>
                <Printer aria-hidden />
                {t('preview')}
              </Link>
            </Button>
          </>
        }
      />
      <DemoNotice />
      <DraftLabel className="mb-4" />
      {draft.runningJobId ? (
        <div className="mb-4">
          <JobPanel jobId={draft.runningJobId} />
        </div>
      ) : null}
      <WithAside
        aside={
          <>
            <NextStep draft={draft} dirty={dirty} />
            <Card>
              <CardHeader title={t('versions')} />
              <Versions
                versions={draft.versions}
                canRestore={draft.may.edit && !dirty}
                restore={(number, submissionKey) =>
                  aiService.restorePaper(draft.id, {
                    version: draft.version,
                    number,
                    submissionKey,
                  })
                }
              />
            </Card>
            {draft.may.discard ? <Discard draft={draft} /> : null}
          </>
        }
      >
        <Tabs defaultValue="questions">
          <TabsList aria-label={t('views')} className="mb-4">
            <TabsTrigger value="questions">{t('questionsTab')}</TabsTrigger>
            <TabsTrigger value="answers">{t('answersTab')}</TabsTrigger>
          </TabsList>
          {/* Stays in the page, so that looking at the answers loses no change that is not saved. */}
          <TabsContent value="questions" forceMount className="data-[state=inactive]:hidden">
            <DraftEditor
              key={`${draft.version}-${draft.runningJobId ?? ''}`}
              draft={draft}
              record={keys.draft(draft.id)}
              onDirty={setDirty}
            />
          </TabsContent>
          <TabsContent value="answers">
            <AnswersPanel key={draft.version} draft={draft} />
          </TabsContent>
        </Tabs>
      </WithAside>
    </>
  );
}

function Discard({ draft }: { draft: AiPaperDraft }) {
  const t = useTranslations('Ai');
  const router = useRouter();
  const { base } = useAiPaths();
  return (
    <AiStep
      label={t('discard')}
      icon={Trash2}
      title={t('discardTitle')}
      description={t('discardBody')}
      tone="danger"
      variant="ghost"
      facts={['discard', draft.version]}
      send={(_, submissionKey) =>
        aiService.discard(draft.id, { version: draft.version, submissionKey })
      }
      done={t('discarded')}
      onDone={() => router.push(`${base}/drafts`)}
    />
  );
}

/** One thing to do next, in the order a teacher does them: check, save the questions, hand over. */
function NextStep({ draft, dirty }: { draft: AiPaperDraft; dirty: boolean }) {
  const t = useTranslations('Ai.paper');
  const moment = useMoment();
  const format = useFormat();
  const keys = useAiKeys();
  const may = useCanAnywhere();
  const { slug } = useAiPaths();
  const record = keys.draft(draft.id);
  const items = draft.sections.flatMap((section) => section.items);
  const saved = items.filter(({ questionId }) => questionId !== null).length;
  const papers = slug === 'teacher' ? '/teacher/examinations' : `/${slug}`;
  const blocking = draft.problems.filter(({ severity }) => severity === 'blocking').length;
  return (
    <Card>
      <CardHeader title={t('next')} />
      <div className="grid gap-4 px-4 pb-5 md:px-6">
        {draft.status === 'draft' ? (
          <>
            <p className="text-ink-secondary">{t('reviewBody')}</p>
            {blocking > 0 ? (
              <p className="text-label font-semibold text-danger">
                {t('blocking', { count: blocking })}
              </p>
            ) : null}
            {dirty ? <p className="text-label text-warning">{t('saveFirst')}</p> : null}
            <AiStep
              label={t('review')}
              icon={CircleCheck}
              title={t('reviewTitle')}
              description={t('reviewConfirm')}
              className="w-full"
              disabled={!draft.may.review || dirty}
              facts={['review', draft.version]}
              send={(_, submissionKey) =>
                aiService.reviewPaper(draft.id, { version: draft.version, submissionKey })
              }
              record={record}
              done={t('reviewed')}
            />
          </>
        ) : null}
        {draft.status === 'reviewed' ? (
          <>
            <p className="text-ink-secondary">
              {t('reviewedAt', { when: moment(draft.reviewedAt!) })}
            </p>
            <div className="grid gap-2">
              <p className="text-label text-ink-secondary">
                {t('inBank', { saved: format.number(saved), total: format.number(items.length) })}
              </p>
              <AiStep
                label={t('saveQuestions')}
                icon={BookCheck}
                title={t('saveQuestionsTitle')}
                description={t('saveQuestionsBody')}
                variant="secondary"
                className="w-full"
                disabled={!draft.may.saveQuestions || dirty}
                facts={['questions', draft.version]}
                send={(_, submissionKey) =>
                  aiService.saveQuestions(draft.id, {
                    version: draft.version,
                    submissionKey,
                    itemIds: items.filter((item) => !item.questionId).map(({ id }) => id),
                  })
                }
                record={record}
                done={t('questionsSaved')}
              />
            </div>
            {may('papers.manage') ? <HandOver draft={draft} disabled={dirty} /> : null}
          </>
        ) : null}
        {draft.status === 'handed_over' ? (
          <>
            <p className="text-ink-secondary">{t('handedOverBody')}</p>
            <Button asChild className="w-full">
              <Link href={`${papers}/question-papers/${draft.paperId}`}>
                <FileLock aria-hidden />
                {t('openPaper')}
              </Link>
            </Button>
          </>
        ) : null}
      </div>
    </Card>
  );
}

function HandOver({ draft, disabled }: { draft: AiPaperDraft; disabled: boolean }) {
  const t = useTranslations('Ai.paper');
  const localized = useLocalized();
  const keys = useAiKeys();
  const options = useAiOptions();
  const exams = (options.data?.exams ?? []).flatMap((exam) =>
    exam.subjects
      .filter(
        (row) => row.classId === draft.config.classId && row.subjectId === draft.config.subjectId,
      )
      .map((row) => ({ exam, row })),
  );
  const [chosen, setChosen] = useState(draft.config.examSubjectId ?? '');
  const found = exams.find(({ row }) => row.id === chosen);
  if (!draft.may.createPaper) return null;
  if (options.data && exams.length === 0) {
    return (
      <Alert tone="info" title={t('practiceOnly')}>
        {t('practiceOnlyBody')}
      </Alert>
    );
  }
  return (
    <div className="grid gap-3 border-t border-line pt-4">
      <Field label={t('exam')} hint={t('handOverHint')}>
        <Select
          options={exams.map(({ exam, row }) => ({ value: row.id, label: localized(exam.name) }))}
          value={chosen}
          onValueChange={setChosen}
        />
      </Field>
      <AiStep
        label={t('handOver')}
        icon={FileLock}
        title={t('handOverTitle')}
        description={t('handOverBody')}
        className="w-full"
        disabled={!found || disabled}
        facts={['paper', draft.version, chosen]}
        send={(_, submissionKey) =>
          aiService.createPaper(draft.id, {
            version: draft.version,
            submissionKey,
            examId: found!.exam.id,
            examSubjectId: found!.row.id,
          })
        }
        record={keys.draft(draft.id)}
        done={t('handedOver')}
      />
    </div>
  );
}
