'use client';

import { CircleCheck, Plus, Printer, Save, Send, Trash2, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { aiService } from '@/api/services/ai';
import type { AiReportDraft, AiReportSection } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Field } from '@/design-system/components/field';
import { Textarea } from '@/design-system/components/input';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { aiLimits } from '@/platform/ai/paper-plan';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { Letters } from '@/shared/forms/letters';
import { useDates } from '@/shared/forms/use-dates';
import { useErrorText } from '@/shared/forms/use-error-text';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import {
  DemoNotice,
  DraftBadge,
  DraftLabel,
  Figures,
  Sources,
  Versions,
  WithAside,
} from '../parts';
import { useAiKeys, useReportDraft } from '../queries';
import { AiStep } from '../step';
import { useAiPaths } from '../where';
import { ReportSheet } from './sheet';

const keysInOrder = [
  'summary',
  'attendance',
  'progress',
  'homework',
  'achievements',
  'follow_up',
  'comment',
] as const satisfies readonly AiReportSection['key'][];

export function ReportDraftPage({ draftId }: { draftId: string }) {
  const common = useTranslations('Common');
  return (
    <QueryView
      query={useReportDraft(draftId)}
      page
      loading={<SkeletonRows rows={6} label={common('loading')} />}
    >
      {(draft) => <Draft draft={draft} />}
    </QueryView>
  );
}

function Draft({ draft }: { draft: AiReportDraft }) {
  const t = useTranslations('Ai.report');
  const ai = useTranslations('Ai');
  const localized = useLocalized();
  const dates = useDates();
  const router = useRouter();
  const { base } = useAiPaths();
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={draft.student ? localized(draft.student.name) : localized(draft.title)}
          description={`${draft.student ? `${localized(draft.student.section)} · ` : ''}${dates.range(draft.from, draft.to)}`}
          action={<DraftBadge status={draft.status} />}
        />
        <DemoNotice />
        {draft.status === 'published' ? null : <DraftLabel className="mb-4" />}
        {draft.outdated ? (
          <Alert tone="warning" title={t('outdated')} className="mb-4">
            {t('outdatedBody')}
          </Alert>
        ) : null}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label={t('view')}
            value={view}
            onValueChange={setView}
            options={[
              { value: 'edit', label: t('edit') },
              { value: 'preview', label: t('preview') },
            ]}
          />
          {view === 'preview' ? (
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer aria-hidden />
              {t('print')}
            </Button>
          ) : null}
        </div>
      </div>
      <WithAside
        aside={
          <div className="grid gap-4 print:hidden">
            <NextStep draft={draft} dirty={dirty} />
            <Card>
              <CardHeader title={t('basis')} description={t('basisBody')} />
              <div className="grid gap-4 px-4 pb-5 md:px-6">
                <Figures figures={draft.figures} />
                <Sources sources={draft.sources} />
              </div>
            </Card>
            <Card>
              <CardHeader title={t('versions')} />
              <Versions
                versions={draft.versions}
                canRestore={draft.may.edit && !dirty}
                restore={(number, submissionKey) =>
                  aiService.restoreReport(draft.id, {
                    version: draft.version,
                    number,
                    submissionKey,
                  })
                }
              />
            </Card>
            {draft.may.discard ? (
              <AiStep
                label={ai('discard')}
                icon={Trash2}
                title={ai('discardTitle')}
                description={ai('discardBody')}
                tone="danger"
                variant="ghost"
                facts={['discard', draft.version]}
                send={(_, submissionKey) =>
                  aiService.discard(draft.id, { version: draft.version, submissionKey })
                }
                done={ai('discarded')}
                onDone={() => router.push(`${base}/drafts`)}
              />
            ) : null}
          </div>
        }
      >
        {/* Stays in the page, so that a look at the preview loses no change that is not saved. */}
        <div hidden={view !== 'edit'} className="print:hidden">
          <ReportEditor key={draft.version} draft={draft} onDirty={setDirty} />
        </div>
        <div className={view === 'preview' ? '' : 'hidden print:block'}>
          {dirty ? (
            <Alert tone="info" title={t('previewSaved')} className="mb-4 print:hidden" />
          ) : null}
          <ReportSheet
            report={{ ...draft, name: draft.student?.name ?? null }}
            label={draft.status === 'draft' ? ai('draftLabel') : undefined}
          />
        </div>
      </WithAside>
    </>
  );
}

function NextStep({ draft, dirty }: { draft: AiReportDraft; dirty: boolean }) {
  const t = useTranslations('Ai.report');
  const moment = useMoment();
  const format = useFormat();
  const keys = useAiKeys();
  const record = keys.draft(draft.id);
  const command = (submissionKey: string) => ({ version: draft.version, submissionKey });
  const guardian = draft.kind === 'guardian';
  return (
    <Card>
      <CardHeader title={t('next')} />
      <div className="grid gap-4 px-4 pb-5 md:px-6">
        {draft.status === 'draft' ? (
          <>
            <p className="text-ink-secondary">{t('reviewBody')}</p>
            {dirty ? <p className="text-label text-warning">{t('saveFirst')}</p> : null}
            {!dirty && !draft.may.review && draft.may.edit ? (
              <p className="text-label font-semibold text-danger">{t('bothLanguages')}</p>
            ) : null}
            <AiStep
              label={t('review')}
              icon={CircleCheck}
              title={t('reviewTitle')}
              description={t(guardian ? 'reviewConfirm' : 'reviewConfirmOwn')}
              className="w-full"
              disabled={!draft.may.review || dirty}
              facts={['review', draft.version]}
              send={(_, submissionKey) => aiService.reviewReport(draft.id, command(submissionKey))}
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
            {guardian ? (
              <>
                <p className="text-label text-ink-secondary">
                  {draft.guardians > 0
                    ? t('guardians', { count: draft.guardians })
                    : t('noGuardian')}
                </p>
                <AiStep
                  label={t('publish')}
                  icon={Send}
                  title={t('publishTitle')}
                  description={t('publishBody', { count: draft.guardians })}
                  className="w-full"
                  disabled={!draft.may.publish || dirty}
                  facts={['publish', draft.version]}
                  send={(_, submissionKey) =>
                    aiService.publishReport(draft.id, command(submissionKey))
                  }
                  record={record}
                  done={t('published')}
                />
                {!draft.may.publish && draft.guardians > 0 ? (
                  <p className="text-label text-warning">
                    {t(draft.outdated ? 'outdatedBody' : 'alreadyPublished')}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-label text-ink-secondary">{t('ownOnly')}</p>
            )}
          </>
        ) : null}
        {draft.publication ? (
          <>
            <Alert
              tone="success"
              title={t('publishedFor', { count: draft.publication.recipients })}
            >
              {t('publishedBody', {
                when: moment(draft.publication.publishedAt),
                version: format.number(draft.version),
              })}
            </Alert>
            <AiStep
              label={t('withdraw')}
              icon={Undo2}
              title={t('withdrawTitle')}
              description={t('withdrawBody')}
              reason="required"
              tone="danger"
              variant="secondary"
              className="w-full"
              disabled={!draft.may.withdraw}
              facts={['withdraw', draft.version]}
              send={(reason, submissionKey) =>
                aiService.withdrawReport(draft.id, { ...command(submissionKey), reason })
              }
              record={record}
              done={t('withdrawn')}
            />
          </>
        ) : null}
      </div>
    </Card>
  );
}

function ReportEditor({
  draft,
  onDirty,
}: {
  draft: AiReportDraft;
  onDirty: (dirty: boolean) => void;
}) {
  const t = useTranslations('Ai.report');
  const parts = useTranslations('Ai.reportPart');
  const words = useErrorText('Ai.errors');
  const refusal = useRefusal('Ai.errors');
  const keys = useAiKeys();
  const keyFor = useSubmissionKey();
  const [sections, setSections] = useState(draft.sections);
  const edits = draft.may.edit;
  const same = (value: readonly AiReportSection[]) =>
    JSON.stringify(value) === JSON.stringify(draft.sections);
  const dirty = !same(sections);
  const update = (next: AiReportSection[]) => {
    setSections(next);
    onDirty(!same(next));
  };
  const save = useChange(
    (next: AiReportSection[]) =>
      aiService.saveReport(draft.id, {
        version: draft.version,
        sections: next,
        submissionKey: keyFor([draft.version, next]),
      }),
    keys.draft(draft.id),
  );
  const fields = save.error ? toProblem(save.error).fields : {};
  const free = keysInOrder.filter((key) => !sections.some((section) => section.key === key));
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(sections, {
          onSuccess: () => {
            onDirty(false);
            toast.success(t('saved'));
          },
        });
      }}
    >
      <LeaveGuard active={dirty} onLeave={() => update(draft.sections)} />
      {save.error ? <Alert live tone="danger" title={refusal(save.error) ?? ''} /> : null}
      {sections.map((section, index) => (
        <Card key={section.key} className="p-4 md:p-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-semibold">{parts(section.key)}</h2>
            {edits && sections.length > 1 ? (
              <IconButton
                type="button"
                label={t('removePart', { name: parts(section.key) })}
                onClick={() => update(sections.filter(({ key }) => key !== section.key))}
              >
                <Trash2 aria-hidden />
              </IconButton>
            ) : null}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {(['bn', 'en'] as const).map((language) => (
              <Field
                key={language}
                label={t(`in.${language}`)}
                count={<Letters text={section.text[language]} most={aiLimits.reportText} />}
                error={words(fields[`sections.${index}.text.${language}`])}
              >
                <Textarea
                  rows={4}
                  lang={language}
                  disabled={!edits}
                  value={section.text[language]}
                  onChange={(event) =>
                    update(
                      sections.map((row) =>
                        row.key === section.key
                          ? { ...row, text: { ...row.text, [language]: event.target.value } }
                          : row,
                      ),
                    )
                  }
                />
              </Field>
            ))}
          </div>
        </Card>
      ))}
      {edits ? (
        <div className="flex flex-wrap items-center gap-2">
          {free.map((key) => (
            <Button
              key={key}
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                update(
                  keysInOrder.flatMap(
                    (name) =>
                      sections.find((row) => row.key === name) ??
                      (name === key ? [{ key, text: { en: '', bn: '' } }] : []),
                  ),
                )
              }
            >
              <Plus aria-hidden />
              {parts(key)}
            </Button>
          ))}
          <Button type="submit" disabled={!dirty} loading={save.isPending} className="ml-auto">
            <Save aria-hidden />
            {t('save')}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
