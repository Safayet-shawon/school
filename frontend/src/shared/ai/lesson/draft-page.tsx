'use client';

import { CalendarPlus, CircleCheck, RefreshCw, Save, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { aiService } from '@/api/services/ai';
import type { AiLessonContent, AiLessonDraft } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Checkbox } from '@/design-system/components/choice';
import { Field } from '@/design-system/components/field';
import { Input, Textarea } from '@/design-system/components/input';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { useDates } from '@/shared/forms/use-dates';
import { useErrorText } from '@/shared/forms/use-error-text';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { JobPanel } from '../job-panel';
import { DemoNotice, DraftBadge, DraftLabel, Versions, WithAside } from '../parts';
import { useAiKeys, useLessonDraft } from '../queries';
import { AiStep } from '../step';
import { useAiPaths } from '../where';

export function LessonDraftPage({ draftId }: { draftId: string }) {
  const common = useTranslations('Common');
  return (
    <QueryView
      query={useLessonDraft(draftId)}
      page
      loading={<SkeletonRows rows={6} label={common('loading')} />}
    >
      {(draft) => <Draft draft={draft} />}
    </QueryView>
  );
}

function Draft({ draft }: { draft: AiLessonDraft }) {
  const t = useTranslations('Ai.lesson');
  const ai = useTranslations('Ai');
  const localized = useLocalized();
  const dates = useDates();
  const router = useRouter();
  const { base } = useAiPaths();
  const [dirty, setDirty] = useState(false);
  return (
    <>
      <PageHeader
        title={draft.content.title}
        description={`${localized(draft.subject.name)}, ${localized(draft.section.name)} · ${dates.date(draft.config.date)} · ${localized(draft.chapter)}`}
        action={<DraftBadge status={draft.status} />}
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
                  aiService.restoreLesson(draft.id, {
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
          </>
        }
      >
        <LessonEditor
          key={`${draft.version}-${draft.runningJobId ?? ''}`}
          draft={draft}
          onDirty={setDirty}
        />
      </WithAside>
    </>
  );
}

function NextStep({ draft, dirty }: { draft: AiLessonDraft; dirty: boolean }) {
  const t = useTranslations('Ai.lesson');
  const moment = useMoment();
  const keys = useAiKeys();
  const refusal = useRefusal('Ai.errors');
  const keyFor = useSubmissionKey();
  const [alongside, setAlongside] = useState(false);
  const record = keys.draft(draft.id);
  const again = useChange(async () => {
    await aiService.regenerateLesson(draft.id, {
      version: draft.version,
      submissionKey: keyFor([draft.id, draft.version]),
    });
    return aiService.lesson(draft.id);
  }, record);
  return (
    <Card>
      <CardHeader title={t('next')} />
      <div className="grid gap-4 px-4 pb-5 md:px-6">
        {draft.status === 'draft' ? (
          <>
            <p className="text-ink-secondary">{t('reviewBody')}</p>
            {draft.problems.map((code) => (
              <p key={code} className="text-label font-semibold text-danger">
                {t(`problem.${code}`)}
              </p>
            ))}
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
                aiService.reviewLesson(draft.id, { version: draft.version, submissionKey })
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
            {draft.sameDay > 0 ? (
              <div>
                <Alert tone="warning" title={t('sameDay', { count: draft.sameDay })}>
                  {t('sameDayBody')}
                </Alert>
                <Checkbox
                  label={t('alongside')}
                  checked={alongside}
                  onCheckedChange={(on) => setAlongside(on === true)}
                />
              </div>
            ) : null}
            <AiStep
              label={t('create')}
              icon={CalendarPlus}
              title={t('createTitle')}
              description={t('createBody')}
              className="w-full"
              disabled={!draft.may.createPlan || dirty || (draft.sameDay > 0 && !alongside)}
              facts={['plan', draft.version, alongside]}
              send={(_, submissionKey) =>
                aiService.createLessonPlan(draft.id, {
                  version: draft.version,
                  submissionKey,
                  alongside,
                })
              }
              record={record}
              done={t('created')}
            />
          </>
        ) : null}
        {draft.may.regenerate ? (
          <>
            <Button
              variant="secondary"
              className="w-full"
              disabled={dirty}
              loading={again.isPending}
              onClick={() => again.mutate()}
            >
              <RefreshCw aria-hidden />
              {t('again')}
            </Button>
            <p className="text-label text-ink-secondary">{t('againHint')}</p>
            {again.error ? (
              <p role="alert" className="text-label text-danger">
                {refusal(again.error)}
              </p>
            ) : null}
          </>
        ) : null}
        {draft.status === 'handed_over' ? (
          <>
            <p className="text-ink-secondary">{t('handedOverBody')}</p>
            <Button asChild className="w-full">
              <Link href="/teacher/planning">{t('openPlans')}</Link>
            </Button>
          </>
        ) : null}
      </div>
    </Card>
  );
}

/** Each part of the lesson with its minutes. The sum has to be the length of the lesson. */
function LessonEditor({
  draft,
  onDirty,
}: {
  draft: AiLessonDraft;
  onDirty: (dirty: boolean) => void;
}) {
  const t = useTranslations('Ai.lesson');
  const words = useErrorText('Ai.errors');
  const refusal = useRefusal('Ai.errors');
  const format = useFormat();
  const keys = useAiKeys();
  const keyFor = useSubmissionKey();
  const [content, setContent] = useState(draft.content);
  const edits = draft.may.edit;
  const same = (value: AiLessonContent) => JSON.stringify(value) === JSON.stringify(draft.content);
  const dirty = !same(content);
  const save = useChange(
    (next: AiLessonContent) =>
      aiService.saveLesson(draft.id, {
        version: draft.version,
        content: next,
        submissionKey: keyFor([draft.version, next]),
      }),
    keys.draft(draft.id),
  );
  const fields = save.error ? toProblem(save.error).fields : {};
  const update = (next: AiLessonContent) => {
    setContent(next);
    onDirty(!same(next));
  };
  const set = (change: Partial<AiLessonContent>) => update({ ...content, ...change });
  const setStep = (index: number, change: Partial<AiLessonContent['steps'][number]>) =>
    set({ steps: content.steps.map((row, at) => (at === index ? { ...row, ...change } : row)) });
  const planned = [
    content.introduction.minutes,
    ...content.steps.map(({ minutes }) => minutes),
    content.assessment.minutes,
  ].reduce((sum, minutes) => sum + (Number.isFinite(minutes) ? minutes : 0), 0);
  const length = draft.config.minutes;

  const minutes = (name: string, value: number, change: (minutes: number) => void) => (
    <Field label={t('partMinutes')} error={words(fields[`content.${name}.minutes`])}>
      <Input
        type="number"
        inputMode="numeric"
        min={0}
        disabled={!edits}
        value={Number.isFinite(value) ? value : ''}
        onChange={(event) => change(event.target.valueAsNumber)}
      />
    </Field>
  );
  const area = (
    name: 'objectives' | 'materials' | 'support' | 'homework',
    rows: number,
    label = t(`field.${name}`),
  ) => (
    <Field label={label} error={words(fields[`content.${name}`])}>
      <Textarea
        rows={rows}
        disabled={!edits}
        value={content[name]}
        onChange={(event) => set({ [name]: event.target.value })}
      />
    </Field>
  );
  const part = (name: 'introduction' | 'assessment') => (
    <Card className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_7rem] md:p-6">
      <Field label={t(`field.${name}`)} error={words(fields[`content.${name}.text`])}>
        <Textarea
          rows={3}
          disabled={!edits}
          value={content[name].text}
          onChange={(event) => set({ [name]: { ...content[name], text: event.target.value } })}
        />
      </Field>
      {minutes(name, content[name].minutes, (value) =>
        set({ [name]: { ...content[name], minutes: value } }),
      )}
    </Card>
  );
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(content, {
          onSuccess: () => {
            onDirty(false);
            toast.success(t('saved'));
          },
        });
      }}
    >
      <LeaveGuard active={dirty} onLeave={() => update(draft.content)} />
      {save.error ? <Alert live tone="danger" title={refusal(save.error) ?? ''} /> : null}
      <Card className="grid gap-4 p-4 md:p-6">
        <Field label={t('field.title')} required error={words(fields['content.title'])}>
          <Input
            value={content.title}
            maxLength={limits.name}
            disabled={!edits}
            onChange={(event) => set({ title: event.target.value })}
          />
        </Field>
        {area('objectives', 4)}
      </Card>
      {part('introduction')}
      <ol className="grid gap-4">
        {content.steps.map((step, index) => (
          <li key={index}>
            <Card className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_7rem] md:p-6">
              <Field
                label={t('field.step', { number: format.number(index + 1) })}
                error={words(fields[`content.steps.${index}.title`])}
              >
                <Input
                  value={step.title}
                  maxLength={limits.name}
                  disabled={!edits}
                  onChange={(event) => setStep(index, { title: event.target.value })}
                />
              </Field>
              {minutes(`steps.${index}`, step.minutes, (value) =>
                setStep(index, { minutes: value }),
              )}
              <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
                {(['teacher', 'students'] as const).map((who) => (
                  <Field
                    key={who}
                    label={t(`field.${who}`)}
                    error={words(fields[`content.steps.${index}.${who}`])}
                  >
                    <Textarea
                      rows={4}
                      disabled={!edits}
                      value={step[who]}
                      onChange={(event) => setStep(index, { [who]: event.target.value })}
                    />
                  </Field>
                ))}
              </div>
            </Card>
          </li>
        ))}
      </ol>
      {part('assessment')}
      <Card className="grid gap-4 p-4 md:p-6">
        {area('materials', 2)}
        {area('support', 3)}
        {area('homework', 2)}
      </Card>
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-y border-line bg-surface px-4 py-3 shadow-float md:bottom-4 md:mx-0 md:rounded-card md:border md:px-6">
        <p
          role="status"
          className={planned === length ? 'font-semibold' : 'font-semibold text-warning'}
        >
          {t('planned', { planned: format.number(planned), length: format.number(length) })}
        </p>
        {edits ? (
          <Button type="submit" disabled={!dirty} loading={save.isPending}>
            <Save aria-hidden />
            {t('save')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
