'use client';

import { FileQuestion, Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { examinationService } from '@/api/services/examinations';
import type { Question } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { ExamBadge } from './badges';
import { useExamOptions, useQuestions } from './queries';
import { questionKeys, questionQueryOf } from './query';
import { choicesOf, difficulties, questionKinds } from './question-choices';
import { QuestionForm } from './question-form';
import { StepButton } from './step-button';

const statuses = ['draft', 'active', 'retired'] as const;

/** The questions somebody may work with. Answers stay closed until they are asked for. */
export function QuestionBankPage() {
  const t = useTranslations('Examinations.questions');
  const words = useTranslations('Examinations');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const list = useUrlList(questionKeys);
  const query = useQuestions(questionQueryOf(list.query));
  const options = useExamOptions().data;
  const choices = choicesOf(options);
  const [form, setForm] = useState<{ key: number; open: boolean; question: Question | null }>({
    key: 0,
    open: false,
    question: null,
  });
  const edit = (question: Question | null) =>
    setForm(({ key }) => ({ key: key + 1, open: true, question }));
  const named = (rows: readonly { id: string; name: Parameters<typeof localized>[0] }[]) =>
    rows.map(({ id, name }) => ({ value: id, label: localized(name) }));
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          <Button
            size="lg"
            className="max-sm:w-full"
            onClick={() => edit(null)}
            disabled={!options}
          >
            <Plus aria-hidden />
            {t('add')}
          </Button>
        }
      />
      <Card>
        <ListToolbar
          search={{ value: list.search, onChange: list.setSearch, label: t('search') }}
          filters={[
            {
              key: 'subjectId',
              label: words('subject'),
              all: words('allSubjects'),
              options: named(choices.subjects),
            },
            {
              key: 'classId',
              label: words('class'),
              all: admin('allClasses'),
              options: named(choices.classes),
            },
            {
              key: 'kind',
              label: t('kind'),
              all: t('allKinds'),
              options: questionKinds.map((value) => ({
                value,
                label: words(`questionKind.${value}`),
              })),
              later: true,
            },
            {
              key: 'difficulty',
              label: t('difficulty'),
              all: t('allDifficulties'),
              options: difficulties.map((value) => ({
                value,
                label: words(`difficulty.${value}`),
              })),
              later: true,
            },
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: statuses.map((value) => ({
                value,
                label: words(`questionStatus.${value}`),
              })),
              later: true,
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={FileQuestion}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
                <ul className="divide-y divide-line">
                  {data.items.map((question) => (
                    <Row key={question.id} question={question} edit={() => edit(question)} />
                  ))}
                </ul>
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
      {options && form.key > 0 ? (
        <QuestionForm
          key={form.key}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          question={form.question}
          options={options}
        />
      ) : null}
    </>
  );
}

function Row({ question, edit }: { question: Question; edit: () => void }) {
  const t = useTranslations('Examinations.questions');
  const words = useTranslations('Examinations');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const { content } = question;
  const move = (status: 'active' | 'retired') => (
    <StepButton
      label={t(status === 'active' ? 'activate' : 'retire')}
      about={content.topic}
      size="sm"
      variant="secondary"
      title={t(status === 'active' ? 'activateTitle' : 'retireTitle')}
      description={t(status === 'active' ? 'activateBody' : 'retireBody')}
      facts={[question.id, question.version, status]}
      send={(_, submissionKey) =>
        examinationService.setQuestionStatus(question.id, {
          version: question.version,
          submissionKey,
          status,
        })
      }
    />
  );
  return (
    <li className="grid gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-1.5">
          <ExamBadge kind="questionStatus" value={question.status} />
          <Badge>{words(`questionKind.${content.kind}`)}</Badge>
          <Badge>{words(`difficulty.${content.difficulty}`)}</Badge>
          <span className="text-label font-semibold">
            {t('marksCount', { marks: content.marks })}
          </span>
        </p>
        <p className="mt-1.5 whitespace-pre-line">{content.text}</p>
        <p className="mt-1 text-label text-ink-secondary">
          {localized(question.subject.name)} · {localized(question.class.name)}
          {question.chapter ? ` · ${localized(question.chapter.name)}` : ''} · {content.topic} ·{' '}
          {localized(question.author)}
        </p>
        {question.similar > 0 ? (
          <p className="text-label text-warning">{t('similar', { count: question.similar })}</p>
        ) : null}
        {question.usedIn ? (
          <p className="text-label text-ink-secondary">{t('usedIn', { count: question.usedIn })}</p>
        ) : null}
        <details className="mt-1">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-label font-semibold text-primary md:min-h-8">
            {t('showAnswer')}
          </summary>
          <div className="grid gap-2 border-l-2 border-line pl-3 text-label">
            {content.options.length > 0 ? (
              <ul>
                {content.options.map((option, index) => (
                  <li key={index} className={option.correct ? 'font-semibold' : undefined}>
                    {option.text}
                    {option.correct ? ` (${t('right')})` : ''}
                  </li>
                ))}
              </ul>
            ) : null}
            {content.answer ? <p className="whitespace-pre-line">{content.answer}</p> : null}
            {content.guideline ? (
              <p className="text-ink-secondary">
                {t('guideline')}: {content.guideline}
              </p>
            ) : null}
            {question.revisions.length > 1 ? (
              <ol className="grid gap-1 text-ink-secondary">
                {question.revisions.map((row) => (
                  <li key={row.revision}>
                    {t('revision', { number: format.number(row.revision) })}, {localized(row.by)},{' '}
                    {moment(row.at)}: {row.text}
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        </details>
      </div>
      {question.mayEdit ? (
        <div className="flex flex-wrap gap-2">
          {question.status !== 'retired' ? (
            <Button variant="secondary" size="sm" onClick={edit}>
              <Pencil aria-hidden />
              {t('edit')}
              <span className="sr-only">: {content.topic}</span>
            </Button>
          ) : null}
          {question.status === 'draft' ? move('active') : null}
          {question.status === 'active' ? move('retired') : null}
        </div>
      ) : null}
    </li>
  );
}
