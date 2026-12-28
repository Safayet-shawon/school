'use client';

import { ArrowDown, ArrowUp, ListPlus, Plus, Save, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { examinationService } from '@/api/services/examinations';
import type { Paper, PaperSectionInput, Question } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Checkbox } from '@/design-system/components/choice';
import { Field } from '@/design-system/components/field';
import { Input, SearchInput, Textarea } from '@/design-system/components/input';
import { Drawer } from '@/design-system/components/overlay';
import { Select } from '@/design-system/components/select';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { useErrorText } from '@/shared/forms/use-error-text';
import { useSettled } from '@/shared/records/use-settled';
import { QueryView } from '@/shared/shell/query-view';
import { useExam, useExamOverview, useQuestions, useExamKeys } from './queries';

type Content = Paper['content'];
type Known = Record<string, Pick<Question['content'], 'text' | 'kind' | 'topic'>>;

const empty: Content = {
  examId: '',
  examSubjectId: '',
  title: '',
  minutes: 60,
  instructions: '',
  sections: [{ id: 'part-1', title: '', instructions: '', items: [] }],
};

/** Moves one entry of a list. Leaves the list alone at its ends. */
function shifted<T>(list: readonly T[], index: number, by: number) {
  const next = [...list];
  const [taken] = next.splice(index, 1);
  next.splice(index + by, 0, taken!);
  return next;
}

/** Puts a paper together from questions of the bank. Without the right to edit it only shows it. */
export function PaperEditor({
  paper,
  onSaved,
}: {
  paper: Paper | null;
  onSaved?: (paper: Paper) => void;
}) {
  const t = useTranslations('Examinations.papers');
  const keys = useExamKeys();
  const localized = useLocalized();
  const format = useFormat();
  const words = useErrorText('Examinations.errors');
  const refusal = useRefusal('Examinations.errors');
  const keyFor = useSubmissionKey();
  const [content, setContent] = useState<Content>(paper?.content ?? empty);
  const [known, setKnown] = useState<Known>(() =>
    Object.fromEntries((paper?.questions ?? []).map((row) => [row.id, row])),
  );
  const [picking, setPicking] = useState<string | null>(null);
  const edits = paper === null || paper.may.edit;
  const dirty = edits && JSON.stringify(content) !== JSON.stringify(paper?.content ?? empty);
  const save = useChange(
    (next: Content) => {
      const body = { ...next, submissionKey: keyFor([paper?.summary.version, next]) };
      return paper
        ? examinationService.changePaper(paper.summary.id, {
            ...body,
            version: paper.summary.version,
          })
        : examinationService.addPaper(body);
    },
    ({ summary }) => keys.paper(summary.id),
  );
  const fields = save.error ? toProblem(save.error).fields : {};
  const set = (change: Partial<Content>) => setContent((now) => ({ ...now, ...change }));
  const setSection = (id: string, change: Partial<PaperSectionInput>) =>
    setContent((now) => ({
      ...now,
      sections: now.sections.map((row) => (row.id === id ? { ...row, ...change } : row)),
    }));
  const total = content.sections
    .flatMap(({ items }) => items)
    .reduce((sum, item) => sum + (Number.isFinite(item.marks) ? item.marks : 0), 0);
  const chosen = content.sections.flatMap(({ items }) => items.map(({ questionId }) => questionId));
  const about = (sectionId: string, questionId: string | null) =>
    dirty
      ? []
      : (paper?.problems ?? []).filter(
          (row) => row.sectionId === sectionId && row.questionId === questionId,
        );
  const differs = !dirty && paper?.problems.some((row) => row.code === 'marks_differ');

  return (
    <>
      {save.error ? (
        <Alert live tone="danger" title={refusal(save.error) ?? ''} className="mb-4" />
      ) : null}
      <Card className="mb-4">
        <CardHeader title={t('facts')} />
        <div className="grid gap-5 px-4 pb-5 sm:grid-cols-2 md:px-6">
          {/* The examination cannot be changed after the first save. */}
          {paper ? (
            <>
              <p>
                <span className="block text-label text-ink-secondary">{t('exam')}</span>
                <span className="font-semibold">{localized(paper.summary.exam.name)}</span>
              </p>
              <p>
                <span className="block text-label text-ink-secondary">{t('subject')}</span>
                <span className="font-semibold">
                  {localized(paper.summary.subject.name)}, {localized(paper.summary.class.name)}
                </span>
              </p>
            </>
          ) : (
            <ExamFields content={content} set={set} fields={fields} />
          )}
          <Field label={t('paperTitle')} required error={words(fields.title)}>
            <Input
              value={content.title}
              maxLength={120}
              disabled={!edits}
              onChange={(event) => set({ title: event.target.value })}
            />
          </Field>
          <Field label={t('length')} required error={words(fields.minutes)}>
            <Input
              type="number"
              inputMode="numeric"
              min={5}
              value={Number.isFinite(content.minutes) ? content.minutes : ''}
              disabled={!edits}
              onChange={(event) => set({ minutes: event.target.valueAsNumber })}
            />
          </Field>
          <Field
            label={t('instructions')}
            error={words(fields.instructions)}
            className="sm:col-span-2"
          >
            <Textarea
              rows={2}
              value={content.instructions}
              disabled={!edits}
              onChange={(event) => set({ instructions: event.target.value })}
            />
          </Field>
        </div>
      </Card>
      {content.sections.map((section, place) => (
        <Card key={section.id} className="mb-4">
          <div className="grid gap-4 border-b border-line px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end md:px-6">
            <Field
              label={t('partTitle', { number: format.number(place + 1) })}
              required
              error={words(fields[`sections.${place}.title`])}
            >
              <Input
                value={section.title}
                maxLength={120}
                disabled={!edits}
                onChange={(event) => setSection(section.id, { title: event.target.value })}
              />
            </Field>
            <Field
              label={t('partInstructions')}
              error={words(fields[`sections.${place}.instructions`])}
            >
              <Input
                value={section.instructions}
                disabled={!edits}
                onChange={(event) => setSection(section.id, { instructions: event.target.value })}
              />
            </Field>
            {edits && content.sections.length > 1 ? (
              <IconButton
                label={t('removePart', { number: format.number(place + 1) })}
                onClick={() =>
                  set({ sections: content.sections.filter((row) => row.id !== section.id) })
                }
              >
                <Trash2 aria-hidden />
              </IconButton>
            ) : null}
          </div>
          {section.items.length === 0 ? (
            <p className="px-4 py-5 text-ink-secondary md:px-6">{t('emptyPart')}</p>
          ) : (
            <ol className="divide-y divide-line">
              {section.items.map((item, index) => {
                const question = known[item.questionId];
                const number = format.number(index + 1);
                const move = (by: number) =>
                  setSection(section.id, { items: shifted(section.items, index, by) });
                return (
                  <li
                    key={`${item.questionId}-${index}`}
                    className="flex flex-wrap items-start gap-3 px-4 py-3 md:px-6"
                  >
                    <span className="w-7 pt-2 font-semibold tabular-nums">{number}.</span>
                    <div className="min-w-56 flex-1 pt-2">
                      <p className="whitespace-pre-line">{question?.text}</p>
                      <p className="text-label text-ink-secondary">{question?.topic}</p>
                      {about(section.id, item.questionId).map((row) => (
                        <p
                          key={row.code}
                          className={
                            row.severity === 'blocking'
                              ? 'text-label text-danger'
                              : 'text-label text-warning'
                          }
                        >
                          {t(`problem.${row.code}`)}
                        </p>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <Input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min={0}
                        aria-label={t('marksFor', { number })}
                        value={Number.isFinite(item.marks) ? item.marks : ''}
                        disabled={!edits}
                        className="w-20 text-right"
                        onChange={(event) =>
                          setSection(section.id, {
                            items: section.items.map((row, at) =>
                              at === index ? { ...row, marks: event.target.valueAsNumber } : row,
                            ),
                          })
                        }
                      />
                      {edits ? (
                        <>
                          <IconButton
                            label={t('up', { number })}
                            disabled={index === 0}
                            onClick={() => move(-1)}
                          >
                            <ArrowUp aria-hidden />
                          </IconButton>
                          <IconButton
                            label={t('down', { number })}
                            disabled={index === section.items.length - 1}
                            onClick={() => move(1)}
                          >
                            <ArrowDown aria-hidden />
                          </IconButton>
                          <IconButton
                            label={t('removeQuestion', { number })}
                            onClick={() =>
                              setSection(section.id, {
                                items: section.items.filter((_, at) => at !== index),
                              })
                            }
                          >
                            <Trash2 aria-hidden />
                          </IconButton>
                        </>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {edits ? (
            <div className="border-t border-line px-4 py-3 md:px-6">
              <Button
                variant="secondary"
                disabled={!content.examSubjectId}
                onClick={() => setPicking(section.id)}
              >
                <ListPlus aria-hidden />
                {t('addQuestions')}
              </Button>
            </div>
          ) : null}
        </Card>
      ))}
      {edits ? (
        <Button
          variant="secondary"
          onClick={() =>
            set({
              sections: [
                ...content.sections,
                {
                  // Numbers only grow, so a part that was removed never lends its name again.
                  id: `part-${
                    Math.max(
                      0,
                      ...content.sections.map((row) => Number(row.id.split('-')[1]) || 0),
                    ) + 1
                  }`,
                  title: '',
                  instructions: '',
                  items: [],
                },
              ],
            })
          }
        >
          <Plus aria-hidden />
          {t('addPart')}
        </Button>
      ) : null}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-line bg-surface px-4 py-3 shadow-float md:bottom-4 md:mx-0 md:rounded-card md:border md:px-6">
        <p>
          <span className="font-semibold">
            {t('totals', { count: chosen.length, marks: format.number(total) })}
          </span>
          {differs ? (
            <span className="ml-2">
              <Badge tone="warning">
                {t('expected', { marks: format.number(paper!.summary.expectedMarks) })}
              </Badge>
            </span>
          ) : null}
          {dirty ? (
            <span className="block text-label text-ink-secondary">{t('unsaved')}</span>
          ) : null}
        </p>
        {edits ? (
          <Button
            loading={save.isPending}
            disabled={!dirty}
            onClick={() =>
              save.mutate(content, {
                onSuccess: (next) => {
                  toast.success(t('saved'));
                  onSaved?.(next);
                },
              })
            }
          >
            <Save aria-hidden />
            {t('save')}
          </Button>
        ) : null}
      </div>
      {picking ? (
        <Picker
          content={content}
          chosen={chosen}
          onClose={() => setPicking(null)}
          onAdd={(questions) => {
            setKnown((now) => ({
              ...now,
              ...Object.fromEntries(questions.map((row) => [row.id, row.content])),
            }));
            const section = content.sections.find((row) => row.id === picking)!;
            setSection(picking, {
              items: [
                ...section.items,
                ...questions.map((row) => ({ questionId: row.id, marks: row.content.marks })),
              ],
            });
            setPicking(null);
          }}
        />
      ) : null}
      <LeaveGuard active={dirty && !save.isPending} onLeave={() => undefined} />
    </>
  );
}

function ExamFields({
  content,
  set,
  fields,
}: {
  content: Content;
  set: (change: Partial<Content>) => void;
  fields: Record<string, string>;
}) {
  const t = useTranslations('Examinations.papers');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const words = useErrorText('Examinations.errors');
  const exams = (useExamOverview().data?.exams ?? []).filter(
    ({ stage }) => stage !== 'cancelled' && stage !== 'published',
  );
  return (
    <>
      <Field label={t('exam')} required error={words(fields.examId)}>
        <Select
          value={content.examId}
          placeholder={common('choose')}
          onValueChange={(examId) =>
            set({
              examId,
              examSubjectId: '',
              sections: content.sections.map((row) => ({ ...row, items: [] })),
            })
          }
          options={exams.map((row) => ({ value: row.id, label: localized(row.name) }))}
        />
      </Field>
      {content.examId ? (
        <SubjectField
          key={content.examId}
          content={content}
          set={set}
          error={words(fields.examSubjectId)}
        />
      ) : null}
    </>
  );
}

function SubjectField({
  content,
  set,
  error,
}: {
  content: Content;
  set: (change: Partial<Content>) => void;
  error: string | undefined;
}) {
  const t = useTranslations('Examinations.papers');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const exam = useExam(content.examId).data;
  const nameOf = (id: string) => {
    const found = exam?.names.find((row) => row.id === id);
    return found ? localized(found.name) : '';
  };
  return (
    <Field label={t('subject')} required error={error}>
      <Select
        value={content.examSubjectId}
        placeholder={common('choose')}
        disabled={!exam}
        // Questions belong to a subject and a class, so another choice starts the parts again.
        onValueChange={(examSubjectId) =>
          set({ examSubjectId, sections: content.sections.map((row) => ({ ...row, items: [] })) })
        }
        options={(exam?.config.subjects ?? []).map((row) => ({
          value: row.id,
          label: `${nameOf(row.subjectId)}, ${nameOf(row.classId)}`,
        }))}
      />
    </Field>
  );
}

/** The active questions of exactly this subject and class. One that is in the paper is marked. */
function Picker({
  content,
  chosen,
  onAdd,
  onClose,
}: {
  content: Content;
  chosen: readonly string[];
  onAdd: (questions: Question[]) => void;
  onClose: () => void;
}) {
  const t = useTranslations('Examinations.papers');
  const words = useTranslations('Examinations');
  const common = useTranslations('Common');
  const format = useFormat();
  const exam = useExam(content.examId).data;
  const subject = exam?.config.subjects.find((row) => row.id === content.examSubjectId);
  const [search, setSearch] = useState('');
  const settled = useSettled(search.trim());
  const [picked, setPicked] = useState<Question[]>([]);
  const query = useQuestions(
    {
      page: 1,
      pageSize: 50,
      status: 'active',
      subjectId: subject?.subjectId,
      classId: subject?.classId,
      ...(settled ? { search: settled } : {}),
    },
    Boolean(subject),
  );
  return (
    <Drawer
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      size="wide"
      title={t('addQuestions')}
      description={t('pickBody')}
      closeLabel={common('close')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {common('cancel')}
          </Button>
          <Button disabled={picked.length === 0} onClick={() => onAdd(picked)}>
            {t('addPicked', { count: picked.length })}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 px-5 pb-8 sm:px-6">
        <SearchInput
          value={search}
          onValueChange={setSearch}
          label={t('searchQuestions')}
          placeholder={t('searchQuestions')}
          clearLabel={t('clearSearch')}
        />
        <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <p className="py-6 text-ink-secondary">{t('noQuestions')}</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.items.map((question) => {
                  const used = chosen.includes(question.id);
                  return (
                    <li key={question.id} className="py-2">
                      <Checkbox
                        label={question.content.text}
                        hint={`${words(`questionKind.${question.content.kind}`)} · ${words(
                          `difficulty.${question.content.difficulty}`,
                        )} · ${format.number(question.content.marks)}${used ? ` · ${t('alreadyIn')}` : ''}`}
                        disabled={used}
                        checked={used || picked.some((row) => row.id === question.id)}
                        onCheckedChange={(checked) =>
                          setPicked((now) =>
                            checked
                              ? [...now, question]
                              : now.filter((row) => row.id !== question.id),
                          )
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            )
          }
        </QueryView>
      </div>
    </Drawer>
  );
}
