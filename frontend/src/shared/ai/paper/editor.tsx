'use client';

import type { QueryKey } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Check, Pencil, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toProblem } from '@/api/problem';
import { aiService } from '@/api/services/ai';
import type {
  AiPaperDraft,
  AiPaperDraftInput,
  AiPaperItem,
  AiPaperItemInput,
  QuestionKind,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Field } from '@/design-system/components/field';
import { Input, Textarea } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import { addMarks, questionKinds, sameMarks } from '@/platform/ai/paper-plan';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { Letters } from '@/shared/forms/letters';
import { useErrorText } from '@/shared/forms/use-error-text';

type Content = Omit<AiPaperDraftInput, 'version' | 'submissionKey'>;

const contentOf = (draft: AiPaperDraft): Content => ({
  title: draft.title,
  minutes: draft.minutes,
  instructions: draft.instructions,
  sections: draft.sections.map(({ id, title, instructions, items }) => ({
    id,
    title,
    instructions,
    items: items.map(({ id, kind, chapterId, topic, difficulty, marks, text, options }) => ({
      id,
      kind,
      chapterId,
      topic,
      difficulty,
      marks,
      text,
      options,
    })),
  })),
});

function shifted<T>(list: readonly T[], index: number, by: number) {
  const next = [...list];
  const [taken] = next.splice(index, 1);
  next.splice(index + by, 0, taken!);
  return next;
}

/** A name no question of the paper has, also not one that was taken out a moment ago. */
const newId = () => `own-${crypto.randomUUID().slice(0, 8)}`;

/** The whole paper on one page. A question opens for editing where it stands. */
export function DraftEditor({
  draft,
  record,
  onDirty,
}: {
  draft: AiPaperDraft;
  record: QueryKey;
  onDirty: (dirty: boolean) => void;
}) {
  const t = useTranslations('Ai.editor');
  const format = useFormat();
  const words = useErrorText('Ai.errors');
  const refusal = useRefusal('Ai.errors');
  const keyFor = useSubmissionKey();
  const saved = contentOf(draft);
  const [content, setContent] = useState<Content>(saved);
  const [open, setOpen] = useState<string | null>(null);
  const edits = draft.may.edit;
  const dirty = edits && JSON.stringify(content) !== JSON.stringify(saved);
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  const save = useChange(
    (next: Content) =>
      aiService.savePaper(draft.id, {
        ...next,
        version: draft.version,
        submissionKey: keyFor([draft.version, next]),
      }),
    record,
  );
  const fields = save.error ? toProblem(save.error).fields : {};
  const known = new Map(
    draft.sections.flatMap(({ items }) => items.map((item) => [item.id, item] as const)),
  );
  const set = (change: Partial<Content>) => setContent((now) => ({ ...now, ...change }));
  const setSection = (id: string, change: Partial<Content['sections'][number]>) =>
    setContent((now) => ({
      ...now,
      sections: now.sections.map((row) => (row.id === id ? { ...row, ...change } : row)),
    }));
  const marks = addMarks(
    content.sections.flatMap(({ items }) =>
      items.map((item) => (Number.isFinite(item.marks) ? item.marks : 0)),
    ),
  );
  const count = content.sections.reduce((sum, { items }) => sum + items.length, 0);
  const planned = draft.config.totalMarks;
  const general = draft.problems.filter(({ sectionId }) => sectionId === null);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(content, { onSuccess: () => toast.success(t('saved')) });
      }}
    >
      <LeaveGuard active={dirty} onLeave={() => setContent(saved)} />
      {save.error ? (
        <Alert live tone="danger" title={refusal(save.error) ?? ''} className="mb-4" />
      ) : null}
      {!dirty && general.length > 0 ? (
        <Alert tone="danger" title={t('problems')} className="mb-4">
          {general.map(({ code }) => t(`problem.${code}`)).join(' ')}
        </Alert>
      ) : null}
      <Card className="mb-4 grid gap-5 p-4 sm:grid-cols-[minmax(0,1fr)_8rem] md:p-6">
        <Field label={t('title')} required error={words(fields.title)}>
          <Input
            value={content.title}
            maxLength={limits.name}
            disabled={!edits}
            onChange={(event) => set({ title: event.target.value })}
          />
        </Field>
        <Field label={t('minutes')} required error={words(fields.minutes)}>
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
      </Card>
      {content.sections.map((section, place) => {
        const name = format.number(place + 1);
        const empty = draft.problems.some(
          (row) => row.sectionId === section.id && row.itemId === null,
        );
        const setItem = (id: string, change: Partial<AiPaperItemInput>) =>
          setSection(section.id, {
            items: section.items.map((row) => (row.id === id ? { ...row, ...change } : row)),
          });
        return (
          <Card key={section.id} className="mb-4">
            <div className="grid gap-4 border-b border-line p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end md:px-6">
              <Field
                label={t('part', { number: name })}
                required
                error={words(fields[`sections.${place}.title`])}
              >
                <Input
                  value={section.title}
                  maxLength={limits.name}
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
                  label={t('removePart', { number: name })}
                  onClick={() =>
                    set({ sections: content.sections.filter((row) => row.id !== section.id) })
                  }
                >
                  <Trash2 aria-hidden />
                </IconButton>
              ) : null}
            </div>
            {!dirty && empty ? (
              <p className="px-4 pt-3 text-label text-danger md:px-6">
                {t('problem.empty_section')}
              </p>
            ) : null}
            <ol className="divide-y divide-line">
              {section.items.map((item, index) => {
                const row = {
                  item,
                  number: format.number(index + 1),
                  about: `${section.title}, ${format.number(index + 1)}`,
                  saved: known.get(item.id),
                  problems: dirty ? [] : draft.problems.filter(({ itemId }) => itemId === item.id),
                };
                return (
                  <li key={item.id} className="px-4 py-4 md:px-6">
                    {open === item.id ? (
                      <ItemForm
                        {...row}
                        at={`sections.${place}.items.${index}`}
                        fields={fields}
                        set={(change) => setItem(item.id, change)}
                        onDone={() => setOpen(null)}
                      />
                    ) : (
                      <ItemRow
                        {...row}
                        draft={draft}
                        record={record}
                        dirty={dirty}
                        first={index === 0}
                        last={index === section.items.length - 1}
                        onEdit={() => setOpen(item.id)}
                        onMove={(by) =>
                          setSection(section.id, { items: shifted(section.items, index, by) })
                        }
                        onRemove={() =>
                          setSection(section.id, {
                            items: section.items.filter(({ id }) => id !== item.id),
                          })
                        }
                      />
                    )}
                  </li>
                );
              })}
            </ol>
            {edits ? (
              <div className="border-t border-line px-4 py-3 md:px-6">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const last = section.items.at(-1);
                    const id = newId();
                    setSection(section.id, {
                      items: [
                        ...section.items,
                        {
                          id,
                          kind: last?.kind ?? 'short',
                          chapterId: last?.chapterId ?? draft.config.chapterIds[0] ?? null,
                          topic: last?.topic ?? '',
                          difficulty: last?.difficulty ?? 'medium',
                          marks: last?.marks ?? 1,
                          text: '',
                          options: last?.kind === 'mcq' ? ['', '', '', ''] : [],
                        },
                      ],
                    });
                    setOpen(id);
                  }}
                >
                  <Plus aria-hidden />
                  {t('add')}
                  <span className="sr-only">: {section.title}</span>
                </Button>
              </div>
            ) : null}
          </Card>
        );
      })}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-line bg-surface px-4 py-3 shadow-float md:bottom-4 md:mx-0 md:rounded-card md:border md:px-6">
        <p role="status" className="font-semibold">
          {t('totals', { count, marks: format.number(marks) })}
          {sameMarks(marks, planned) ? null : (
            <span className="ml-2">
              <Badge tone="warning">{t('planned', { marks: format.number(planned) })}</Badge>
            </span>
          )}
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

interface ItemProps {
  item: AiPaperItemInput;
  number: string;
  /** Names the question for somebody who cannot see where the button stands. */
  about: string;
  saved: AiPaperItem | undefined;
  problems: AiPaperDraft['problems'];
}

function ItemRow({
  item,
  number,
  about,
  saved,
  problems,
  draft,
  record,
  dirty,
  first,
  last,
  onEdit,
  onMove,
  onRemove,
}: ItemProps & {
  draft: AiPaperDraft;
  record: QueryKey;
  dirty: boolean;
  first: boolean;
  last: boolean;
  onEdit: () => void;
  onMove: (by: number) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('Ai.editor');
  const kinds = useTranslations('Ai');
  const format = useFormat();
  return (
    <div className="flex items-start gap-3">
      <span className="w-6 shrink-0 font-semibold tabular-nums">{number}.</span>
      <div className="min-w-0 flex-1">
        <p className="break-words whitespace-pre-line">{item.text || t('noText')}</p>
        {item.options.length > 0 ? (
          <ol className="mt-1 grid list-[lower-alpha] gap-x-6 pl-5 sm:grid-cols-2">
            {item.options.map((option, index) => (
              <li key={index} className="break-words">
                {option}
              </li>
            ))}
          </ol>
        ) : null}
        <p className="mt-1.5 text-label text-ink-secondary">
          {kinds(`kind.${item.kind}`)} · {item.topic} ·{' '}
          {kinds(`paper.difficulties.${item.difficulty}`)} ·{' '}
          <strong className="font-semibold text-ink">
            {t('marks', { marks: format.number(item.marks) })}
          </strong>
          {saved && saved.origin !== 'generated' ? ` · ${t(`origin.${saved.origin}`)}` : ''}
          {saved?.questionId ? ` · ${t('inBank')}` : ''}
        </p>
        {problems.map(({ code, severity }) => (
          <p
            key={code}
            className={`text-label ${severity === 'blocking' ? 'text-danger' : 'text-warning'}`}
          >
            {t(`problem.${code}`)}
          </p>
        ))}
        {draft.may.edit ? (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            <Button type="button" size="sm" variant="secondary" onClick={onEdit}>
              <Pencil aria-hidden />
              {t('edit')}
              <span className="sr-only">: {about}</span>
            </Button>
            {saved ? (
              <Again draft={draft} itemId={item.id} about={about} record={record} dirty={dirty} />
            ) : null}
            <IconButton
              label={t('up', { about })}
              type="button"
              disabled={first}
              onClick={() => onMove(-1)}
            >
              <ArrowUp aria-hidden />
            </IconButton>
            <IconButton
              label={t('down', { about })}
              type="button"
              disabled={last}
              onClick={() => onMove(1)}
            >
              <ArrowDown aria-hidden />
            </IconButton>
            <IconButton label={t('remove', { about })} type="button" onClick={onRemove}>
              <Trash2 aria-hidden />
            </IconButton>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Asks for another question in this one place. All the others stay as they are. */
function Again({
  draft,
  itemId,
  about,
  record,
  dirty,
}: {
  draft: AiPaperDraft;
  itemId: string;
  about: string;
  record: QueryKey;
  dirty: boolean;
}) {
  const t = useTranslations('Ai.editor');
  const refusal = useRefusal('Ai.errors');
  const keyFor = useSubmissionKey();
  const again = useChange(async () => {
    await aiService.regenerateQuestion(draft.id, {
      version: draft.version,
      itemId,
      submissionKey: keyFor([draft.version, itemId]),
    });
    // The draft now names the job that is writing, and the page follows that one.
    return aiService.paper(draft.id);
  }, record);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={dirty || !draft.may.regenerate}
        loading={again.isPending}
        onClick={() => again.mutate()}
      >
        <RefreshCw aria-hidden />
        {t('again')}
        <span className="sr-only">: {about}</span>
      </Button>
      {again.error ? (
        <span role="alert" className="basis-full text-label text-danger">
          {refusal(again.error)}
        </span>
      ) : null}
    </>
  );
}

function ItemForm({
  item,
  number,
  saved,
  at,
  fields,
  set,
  onDone,
}: ItemProps & {
  at: string;
  fields: Record<string, string | undefined>;
  set: (change: Partial<AiPaperItemInput>) => void;
  onDone: () => void;
}) {
  const t = useTranslations('Ai.editor');
  const ai = useTranslations('Ai');
  const words = useErrorText('Ai.errors');
  const format = useFormat();
  return (
    <fieldset className="grid gap-4">
      <legend className="mb-3 font-semibold">{t('question', { number })}</legend>
      <Field
        label={t('text')}
        required
        count={<Letters text={item.text} most={limits.question} />}
        error={words(fields[`${at}.text`])}
      >
        <Textarea
          rows={item.kind === 'creative' ? 8 : 3}
          autoFocus
          value={item.text}
          onChange={(event) => set({ text: event.target.value })}
        />
      </Field>
      {item.kind === 'mcq' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {item.options.map((option, index) => (
            <div key={index} className="flex items-end gap-1">
              <Field
                label={t('option', { number: format.number(index + 1) })}
                error={words(fields[`${at}.options.${index}`])}
                className="min-w-0 flex-1"
              >
                <Input
                  value={option}
                  maxLength={limits.option}
                  onChange={(event) =>
                    set({
                      options: item.options.map((row, place) =>
                        place === index ? event.target.value : row,
                      ),
                    })
                  }
                />
              </Field>
              <IconButton
                type="button"
                label={t('removeOption', { number: format.number(index + 1) })}
                disabled={item.options.length <= 2}
                onClick={() => set({ options: item.options.filter((_, place) => place !== index) })}
              >
                <Trash2 aria-hidden />
              </IconButton>
            </div>
          ))}
          <Button
            type="button"
            variant="ghost"
            className="self-end justify-self-start"
            disabled={item.options.length >= 6}
            onClick={() => set({ options: [...item.options, ''] })}
          >
            <Plus aria-hidden />
            {t('addOption')}
          </Button>
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-4">
        {/* The kind of a written question is settled. A question somebody adds can be any. */}
        {saved ? null : (
          <Field label={t('kind')}>
            <Select
              options={questionKinds.map((value) => ({ value, label: ai(`kind.${value}`) }))}
              value={item.kind}
              onValueChange={(kind) =>
                set({
                  kind: kind as QuestionKind,
                  options: kind === 'mcq' ? ['', '', '', ''] : [],
                })
              }
            />
          </Field>
        )}
        <Field
          label={t('topic')}
          required
          error={words(fields[`${at}.topic`])}
          className="sm:col-span-2"
        >
          <Input
            value={item.topic}
            maxLength={limits.name}
            onChange={(event) => set({ topic: event.target.value })}
          />
        </Field>
        <Field label={t('difficulty')}>
          <Select
            options={(['easy', 'medium', 'hard'] as const).map((value) => ({
              value,
              label: ai(`paper.difficulties.${value}`),
            }))}
            value={item.difficulty}
            onValueChange={(value) => set({ difficulty: value as AiPaperItemInput['difficulty'] })}
          />
        </Field>
        <Field label={t('marksLabel')} required error={words(fields[`${at}.marks`])}>
          <Input
            type="number"
            inputMode="decimal"
            step="any"
            min={0}
            value={Number.isFinite(item.marks) ? item.marks : ''}
            onChange={(event) => set({ marks: event.target.valueAsNumber })}
          />
        </Field>
      </div>
      <p className="text-label text-ink-secondary">{t('answerElsewhere')}</p>
      <Button type="button" variant="secondary" className="justify-self-start" onClick={onDone}>
        <Check aria-hidden />
        {t('done')}
      </Button>
    </fieldset>
  );
}
