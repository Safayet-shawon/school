'use client';

import { KeyRound, Save } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { aiService } from '@/api/services/ai';
import type { AiAnswer, AiAnswerKey, AiPaperDraft } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { RadioCards } from '@/design-system/components/choice';
import { Field } from '@/design-system/components/field';
import { Textarea } from '@/design-system/components/input';
import { Alert, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { Letters } from '@/shared/forms/letters';
import { useErrorText } from '@/shared/forms/use-error-text';
import { useAiKeys } from '../queries';

/** Opens the answers. They live in the page that asked, never in the cache of the browser. */
export function useAnswerKey(draftId: string) {
  return useChange<void, AiAnswerKey>(() => aiService.openAnswers(draftId));
}

export function AnswersPanel({ draft }: { draft: AiPaperDraft }) {
  const t = useTranslations('Ai.answers');
  const refusal = useRefusal('Ai.errors');
  const open = useAnswerKey(draft.id);
  const [key, setKey] = useState<AiAnswerKey | null>(null);
  if (!key) {
    return (
      <Card>
        <StateMessage
          icon={KeyRound}
          title={t('closedTitle')}
          description={t('closedBody')}
          action={
            <Button
              loading={open.isPending}
              onClick={() => open.mutate(undefined, { onSuccess: setKey })}
            >
              <KeyRound aria-hidden />
              {t('open')}
            </Button>
          }
        />
        {open.error ? (
          <p role="alert" className="pb-5 text-center text-danger">
            {refusal(open.error)}
          </p>
        ) : null}
      </Card>
    );
  }
  return <AnswerForm draft={draft} answers={key.answers} />;
}

function AnswerForm({ draft, answers }: { draft: AiPaperDraft; answers: readonly AiAnswer[] }) {
  const t = useTranslations('Ai.answers');
  const words = useErrorText('Ai.errors');
  const refusal = useRefusal('Ai.errors');
  const format = useFormat();
  const keys = useAiKeys();
  const keyFor = useSubmissionKey();
  const [value, setValue] = useState(answers);
  const edits = draft.may.edit;
  const changed = value.filter(
    (answer, index) => JSON.stringify(answer) !== JSON.stringify(answers[index]),
  );
  const save = useChange(
    () =>
      aiService.saveAnswers(draft.id, {
        version: draft.version,
        answers: changed,
        submissionKey: keyFor([draft.version, changed]),
      }),
    keys.draft(draft.id),
  );
  const fields = save.error ? toProblem(save.error).fields : {};
  const set = (itemId: string, change: Partial<AiAnswer>) =>
    setValue((now) => now.map((row) => (row.itemId === itemId ? { ...row, ...change } : row)));
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(undefined, { onSuccess: () => toast.success(t('saved')) });
      }}
    >
      <LeaveGuard active={changed.length > 0} onLeave={() => setValue(answers)} />
      <Alert tone="warning" title={t('teachersOnly')} className="mb-4">
        {t('teachersOnlyBody')}
      </Alert>
      {save.error ? (
        <Alert live tone="danger" title={refusal(save.error) ?? ''} className="mb-4" />
      ) : null}
      {draft.sections.map((section) => (
        <Card key={section.id} className="mb-4">
          <h2 className="px-4 pt-4 font-semibold md:px-6">{section.title}</h2>
          <ol className="divide-y divide-line">
            {section.items.map((item, index) => {
              const answer = value.find(({ itemId }) => itemId === item.id);
              if (!answer) return null;
              const at = `answers.${changed.indexOf(answer)}`;
              return (
                <li key={item.id} className="grid gap-4 px-4 py-4 md:px-6">
                  <p className="plain-letters break-words whitespace-pre-line">
                    <span className="font-semibold tabular-nums">{format.number(index + 1)}.</span>{' '}
                    {item.text}
                  </p>
                  {item.kind === 'mcq' ? (
                    <fieldset>
                      <legend className="mb-2 text-label font-semibold">{t('correct')}</legend>
                      <RadioCards
                        aria-label={`${t('correct')}, ${format.number(index + 1)}`}
                        disabled={!edits}
                        value={answer.correct === null ? '' : String(answer.correct)}
                        onValueChange={(choice) => set(item.id, { correct: Number(choice) })}
                        options={item.options.map((label, place) => ({
                          value: String(place),
                          label,
                        }))}
                        className="sm:grid-cols-2"
                      />
                    </fieldset>
                  ) : (
                    <Field
                      label={t('answer')}
                      count={<Letters text={answer.answer} most={limits.question} />}
                      error={words(fields[`${at}.answer`])}
                    >
                      <Textarea
                        rows={3}
                        disabled={!edits}
                        value={answer.answer}
                        onChange={(event) => set(item.id, { answer: event.target.value })}
                      />
                    </Field>
                  )}
                  <Field
                    label={t('guideline')}
                    count={<Letters text={answer.guideline} most={limits.guideline} />}
                    error={words(fields[`${at}.guideline`])}
                  >
                    <Textarea
                      rows={2}
                      disabled={!edits}
                      value={answer.guideline}
                      onChange={(event) => set(item.id, { guideline: event.target.value })}
                    />
                  </Field>
                </li>
              );
            })}
          </ol>
        </Card>
      ))}
      {edits ? (
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex justify-end border-y border-line bg-surface px-4 py-3 shadow-float md:bottom-4 md:mx-0 md:rounded-card md:border md:px-6">
          <Button type="submit" disabled={changed.length === 0} loading={save.isPending}>
            <Save aria-hidden />
            {t('save')}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
