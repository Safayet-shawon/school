'use client';

import { ArrowLeft, KeyRound, Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AiAnswerKey, AiPaperDraft } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { QueryView } from '@/shared/shell/query-view';
import { DemoNotice } from '../parts';
import { usePaperDraft } from '../queries';
import { useAiPaths } from '../where';
import { useAnswerKey } from './answers';

/**
 * The paper as it comes out of the printer. It opens as the copy for students, and the words of
 * that copy never held an answer. The marking copy is asked for on its own and says so in print.
 */
export function PaperPrintPage({ draftId }: { draftId: string }) {
  const t = useTranslations('Ai.print');
  const common = useTranslations('Common');
  const refusal = useRefusal('Ai.errors');
  const { base } = useAiPaths();
  const query = usePaperDraft(draftId);
  const open = useAnswerKey(draftId);
  const [key, setKey] = useState<AiAnswerKey | null>(null);
  return (
    <>
      <div className="mb-4 grid gap-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="ghost">
            <Link href={`${base}/questions/${draftId}`}>
              <ArrowLeft aria-hidden />
              {t('back')}
            </Link>
          </Button>
          <div className="flex flex-wrap gap-2">
            {key ? (
              <Button variant="secondary" onClick={() => setKey(null)}>
                {t('studentCopy')}
              </Button>
            ) : (
              <Button
                variant="secondary"
                loading={open.isPending}
                onClick={() => open.mutate(undefined, { onSuccess: setKey })}
              >
                <KeyRound aria-hidden />
                {t('markingCopy')}
              </Button>
            )}
            <Button onClick={() => window.print()}>
              <Printer aria-hidden />
              {t('print')}
            </Button>
          </div>
        </div>
        <DemoNotice />
        {open.error ? <Alert live tone="danger" title={refusal(open.error) ?? ''} /> : null}
        <Alert tone={key ? 'warning' : 'info'} title={t(key ? 'showsAnswers' : 'noAnswers')}>
          {t(key ? 'showsAnswersBody' : 'noAnswersBody')}
        </Alert>
      </div>
      <QueryView query={query} page loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(draft) => <Sheet draft={draft} answers={key} />}
      </QueryView>
    </>
  );
}

function Sheet({ draft, answers }: { draft: AiPaperDraft; answers: AiAnswerKey | null }) {
  const t = useTranslations('Ai.print');
  const ai = useTranslations('Ai');
  const localized = useLocalized();
  const format = useFormat();
  const { institution } = useWorkspace();
  const key = new Map(answers?.answers.map((row) => [row.itemId, row]));
  const letters = [...'abcdef'];
  return (
    <Card className="tall-sheet plain-letters mx-auto max-w-[210mm] p-5 md:p-12 print:max-w-none print:border-0 print:p-0 print:shadow-none">
      <header className="mb-6 border-b-2 border-signature pb-3 text-center">
        <p className="text-heading font-semibold text-signature">{localized(institution.name)}</p>
        <p className="text-label text-ink-secondary">{localized(institution.address)}</p>
        {draft.exam ? <p className="mt-1 font-semibold">{localized(draft.exam.name)}</p> : null}
        <h1 className="mt-1 text-title font-semibold break-words">{draft.title}</h1>
        <p>
          {localized(draft.subject.name)}, {localized(draft.class.name)}
        </p>
        <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-label font-semibold">
          <span>{t('minutes', { minutes: format.number(draft.minutes) })}</span>
          <span>{t('marks', { marks: format.number(draft.marks) })}</span>
        </p>
        {answers ? <p className="mt-2 font-semibold text-danger">{t('teachersOnly')}</p> : null}
        <p className="mt-2 text-label font-semibold">
          {draft.status === 'draft' ? ai('draftLabel') : t('practice')}
        </p>
      </header>
      {draft.instructions ? (
        <p className="mb-5 break-words whitespace-pre-line italic">{draft.instructions}</p>
      ) : null}
      {draft.sections.map((section) => (
        <section key={section.id} className="mb-6 last:mb-0">
          <h2 className="mb-1 break-after-avoid text-center font-semibold">{section.title}</h2>
          {section.instructions ? (
            <p className="mb-3 break-after-avoid text-center text-label italic">
              {section.instructions}
            </p>
          ) : null}
          <ol className="grid gap-4">
            {section.items.map((item, index) => {
              const answer = key.get(item.id);
              return (
                <li key={item.id} className="flex break-inside-avoid gap-3">
                  <span className="w-7 shrink-0 font-semibold tabular-nums">
                    {format.number(index + 1)}.
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words whitespace-pre-line">{item.text}</p>
                    {item.options.length > 0 ? (
                      <ol className="mt-1 grid list-[lower-alpha] gap-x-6 pl-5 sm:grid-cols-2 print:grid-cols-2">
                        {item.options.map((option, place) => (
                          <li key={place} className="break-words">
                            {option}
                          </li>
                        ))}
                      </ol>
                    ) : null}
                    {answer ? (
                      <div className="mt-1.5 border-l-2 border-primary pl-3">
                        <p className="break-words whitespace-pre-line">
                          <span className="font-semibold">{t('answer')}:</span>{' '}
                          {answer.correct === null
                            ? answer.answer
                            : `(${letters[answer.correct]}) ${item.options[answer.correct]}`}
                        </p>
                        {answer.guideline ? (
                          <p className="text-label break-words whitespace-pre-line text-ink-secondary">
                            {answer.guideline}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {format.number(item.marks)}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </Card>
  );
}
