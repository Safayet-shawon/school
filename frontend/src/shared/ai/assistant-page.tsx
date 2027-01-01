'use client';

import { FileText, MessagesSquare, Plus, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { toProblem } from '@/api/problem';
import { aiService } from '@/api/services/ai';
import type { AiAssistantAnswer, AiConversation, AiIntent, AiMessage } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Field } from '@/design-system/components/field';
import { Textarea } from '@/design-system/components/input';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { intentRights, intents } from '@/platform/ai/intents';
import { aiLimits } from '@/platform/ai/paper-plan';
import { useCanAnywhere } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useDates } from '@/shared/forms/use-dates';
import { useErrorText } from '@/shared/forms/use-error-text';
import { ListPagination } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { JobButtons, JobState } from './job-panel';
import { Bars, DemoNotice, Figures, Sources, WithAside } from './parts';
import { lastWeeks, periodError, PeriodFields } from './period';
import {
  isRunning,
  useAiConversation,
  useAiConversations,
  useAiKeys,
  useAiOptions,
} from './queries';
import { useAiPaths } from './where';

/** Asks for one of a few fixed reports in plain words. It answers, and it can change nothing. */
export function AssistantPage({ conversationId }: { conversationId?: string }) {
  const t = useTranslations('Ai.assistant');
  const { base } = useAiPaths();
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          conversationId ? (
            <Button asChild variant="secondary">
              <Link href={`${base}/assistant`}>
                <Plus aria-hidden />
                {t('new')}
              </Link>
            </Button>
          ) : undefined
        }
      />
      <DemoNotice />
      <WithAside aside={<Conversations current={conversationId} />}>
        {conversationId ? <Conversation id={conversationId} /> : <Start />}
      </WithAside>
    </>
  );
}

function Conversations({ current }: { current?: string }) {
  const t = useTranslations('Ai.assistant');
  const common = useTranslations('Common');
  const moment = useMoment();
  const { base } = useAiPaths();
  const [page, setPage] = useState(1);
  const query = useAiConversations(page);
  return (
    <Card className="overflow-hidden">
      <CardHeader title={t('before')} />
      <QueryView query={query} loading={<SkeletonRows rows={3} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noneBefore')}</p>
          ) : (
            <>
              <ul className="divide-y divide-line border-t border-line">
                {data.items.map(({ id, title, updatedAt }) => (
                  <li key={id}>
                    <Link
                      href={`${base}/assistant/${id}`}
                      aria-current={id === current ? 'page' : undefined}
                      className="block px-4 py-2.5 hover:bg-sunken focus-visible:-outline-offset-2 aria-[current=page]:bg-primary-soft md:px-6"
                    >
                      <span className="block truncate font-semibold">{title}</span>
                      <span className="text-label text-ink-secondary">{moment(updatedAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <ListPagination pageInfo={data.pageInfo} onPageChange={setPage} />
            </>
          )
        }
      </QueryView>
    </Card>
  );
}

function Start() {
  const t = useTranslations('Ai.assistant');
  const router = useRouter();
  const { base } = useAiPaths();
  return (
    <div className="grid gap-4">
      <Card className="flex items-start gap-3 p-4 md:p-6">
        <MessagesSquare aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
        <div>
          <h2 className="font-semibold">{t('startTitle')}</h2>
          <p className="max-w-[70ch] text-ink-secondary">{t('startBody')}</p>
        </div>
      </Card>
      <Ask onAnswer={({ id }) => router.push(`${base}/assistant/${id}`)} />
    </div>
  );
}

function Conversation({ id }: { id: string }) {
  const t = useTranslations('Ai.assistant');
  const common = useTranslations('Common');
  const query = useAiConversation(id);
  return (
    <QueryView query={query} page loading={<SkeletonRows rows={5} label={common('loading')} />}>
      {(conversation) => (
        <div className="grid gap-4">
          <h2 className="sr-only">{t('messages')}</h2>
          <Messages conversation={conversation} />
          <Ask conversation={conversation} />
        </div>
      )}
    </QueryView>
  );
}

function Messages({ conversation }: { conversation: AiConversation }) {
  const t = useTranslations('Ai.assistant');
  const end = useRef<HTMLLIElement>(null);
  const count = conversation.messages.length;
  const before = useRef(count);
  // Only a new question moves the page. Opening an old conversation begins at its top.
  useEffect(() => {
    if (count > before.current) end.current?.scrollIntoView({ block: 'nearest' });
    before.current = count;
  }, [count]);
  return (
    <ol aria-live="polite" aria-relevant="additions" className="grid gap-5">
      {conversation.messages.map((message, index) => (
        <li key={message.id} ref={index === count - 1 ? end : undefined} className="grid gap-2">
          <p className="ml-auto max-w-[85%] rounded-card bg-primary-soft px-4 py-2.5 break-words whitespace-pre-line">
            <span className="sr-only">{t('youAsked')} </span>
            {message.question}
          </p>
          <Reply conversation={conversation} message={message} />
        </li>
      ))}
    </ol>
  );
}

function Reply({ conversation, message }: { conversation: AiConversation; message: AiMessage }) {
  const { job, answer } = message;
  if (answer) {
    return <Answer conversationId={conversation.id} messageId={message.id} answer={answer} />;
  }
  if (!job) return null;
  return (
    <Card className="grid max-w-xl gap-3 p-4">
      <JobState job={job} />
      <JobButtons job={job} small={isRunning(job)} />
    </Card>
  );
}

function Answer({
  conversationId,
  messageId,
  answer,
}: {
  conversationId: string;
  messageId: string;
  answer: AiAssistantAnswer;
}) {
  const t = useTranslations('Ai.assistant');
  const localized = useLocalized();
  const dates = useDates();
  const refusal = useRefusal('Ai.errors');
  const keyFor = useSubmissionKey();
  const router = useRouter();
  const { ofTool } = useAiPaths();
  const report = useChange(() =>
    aiService.reportFrom(conversationId, messageId, keyFor([messageId, answer.draftId])),
  );
  if (answer.status !== 'answered') {
    return (
      <Card className="max-w-2xl p-4">
        <h3 className="font-semibold">{localized(answer.title)}</h3>
        <p className="text-ink-secondary">{localized(answer.summary)}</p>
      </Card>
    );
  }
  const draft = answer.draftId ? ofTool('management_report', answer.draftId) : null;
  return (
    <Card className="grid gap-4 p-4 md:p-6">
      <div>
        <h3 className="text-heading font-semibold">{localized(answer.title)}</h3>
        <p className="text-label text-ink-secondary">{dates.range(answer.from, answer.to)}</p>
      </div>
      <p className="max-w-[70ch]">{localized(answer.summary)}</p>
      <Figures figures={answer.figures} />
      {answer.chart.length > 0 ? (
        <Bars label={localized(answer.title)} rows={answer.chart} unit={answer.chartUnit} />
      ) : null}
      <Sources sources={answer.sources} />
      <div>
        {draft ? (
          <Button asChild variant="secondary" size="sm">
            <Link href={draft}>
              <FileText aria-hidden />
              {t('openReport')}
            </Link>
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            loading={report.isPending}
            onClick={() =>
              report.mutate(undefined, {
                onSuccess: ({ id }) => {
                  const href = ofTool('management_report', id);
                  if (href) router.push(href);
                },
              })
            }
          >
            <FileText aria-hidden />
            {t('makeReport')}
          </Button>
        )}
        {report.error ? (
          <p role="alert" className="mt-2 text-label text-danger">
            {refusal(report.error)}
          </p>
        ) : null}
      </div>
    </Card>
  );
}

function Ask({
  conversation,
  onAnswer,
}: {
  conversation?: AiConversation;
  onAnswer?: (conversation: AiConversation) => void;
}) {
  const t = useTranslations('Ai.assistant');
  const words = useErrorText('Ai.errors');
  const refusal = useRefusal('Ai.errors');
  const keys = useAiKeys();
  const keyFor = useSubmissionKey();
  const may = useCanAnywhere();
  const options = useAiOptions().data;
  const [question, setQuestion] = useState('');
  const [chosen, setChosen] = useState<ReturnType<typeof lastWeeks> | null>(null);
  const [missing, setMissing] = useState(false);
  const count = conversation?.messages.length ?? 0;
  const send = useChange(
    (body: { question: string; intent: AiIntent | null; from: string; to: string }) => {
      // The same words asked again after an answer are a new question.
      const full = { ...body, submissionKey: keyFor([conversation?.id, count, body]) };
      return conversation
        ? aiService.ask(conversation.id, full)
        : aiService.startConversation(full);
    },
    conversation ? keys.conversation(conversation.id) : undefined,
  );
  if (!options) return null;
  const { today } = options;
  const period = chosen ?? lastWeeks(today);
  const wrong = periodError(period, today);
  const fields = send.error ? toProblem(send.error).fields : {};
  const ask = (text: string, intent: AiIntent | null) => {
    if (wrong) return;
    send.mutate(
      { question: text, intent, ...period },
      {
        onSuccess: (result) => {
          setQuestion('');
          onAnswer?.(result);
        },
      },
    );
  };
  const waiting = conversation?.messages.some(({ job }) => isRunning(job)) ?? false;
  return (
    <Card>
      <form
        noValidate
        className="grid gap-4 p-4 md:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const text = question.trim();
          setMissing(!text);
          if (text) ask(text, null);
        }}
      >
        {send.error ? <Alert live tone="danger" title={refusal(send.error) ?? ''} /> : null}
        <div>
          <p id="suggested" className="mb-2 text-label font-semibold">
            {t('suggested')}
          </p>
          <ul aria-labelledby="suggested" className="flex flex-wrap gap-2">
            {intents
              .filter((intent) => intentRights[intent].some((right) => may(right)))
              .map((intent) => (
                <li key={intent}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-auto min-h-9 py-1.5 text-left whitespace-normal"
                    disabled={send.isPending || waiting}
                    onClick={() => ask(t(`question.${intent}`), intent)}
                  >
                    {t(`question.${intent}`)}
                  </Button>
                </li>
              ))}
          </ul>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <PeriodFields value={period} today={today} error={wrong} onChange={setChosen} />
        </div>
        <Field
          label={t('yourQuestion')}
          hint={t('yourQuestionHint')}
          error={missing ? words('required') : words(fields.question)}
        >
          <Textarea
            rows={2}
            maxLength={aiLimits.question}
            value={question}
            onChange={(event) => {
              setQuestion(event.target.value);
              setMissing(false);
            }}
          />
        </Field>
        <Button
          type="submit"
          loading={send.isPending}
          disabled={waiting}
          className="justify-self-start"
        >
          <Send aria-hidden />
          {t('ask')}
        </Button>
      </form>
    </Card>
  );
}
