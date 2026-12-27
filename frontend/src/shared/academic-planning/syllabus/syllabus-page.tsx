'use client';

import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BadgeCheck,
  BookOpen,
  CircleCheck,
  Circle,
  FilePlus2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { curriculumService } from '@/api/services/planning';
import type {
  AcademicReference,
  ChapterProgress,
  Curriculum,
  SectionProgress,
  SyllabusChapter,
  SyllabusProgress,
} from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Disclosure } from '@/design-system/components/collapsible';
import { Select } from '@/design-system/components/select';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { useErrorText } from '@/shared/forms/use-error-text';
import { ReasonDialog } from '@/shared/records/reason-dialog';
import type { Lookup } from '@/shared/records/reference';
import { StatusBadge } from '@/shared/records/status-badge';
import { useMoment } from '@/shared/records/use-moment';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { limits } from '../limits';
import { useChange, useSyllabus, useSyllabusProgress } from '../queries';
import { useRefusal } from '../use-refusal';
import { ProgressBar } from './progress-bar';
import type { SyllabusBase } from './syllabus-list';

const ChapterForm = whenOpened(() => import('./chapter-form').then((module) => module.ChapterForm));
const ProgressForm = whenOpened(() =>
  import('./progress-form').then((module) => module.ProgressForm),
);

export function SyllabusPage({
  curriculumId,
  base,
  sectionId,
}: {
  curriculumId: string;
  base: SyllabusBase;
  /** The section a link asks for. */
  sectionId?: string;
}) {
  const common = useTranslations('Common');
  const query = useSyllabus(curriculumId);
  return (
    <WithReference>
      {(reference, lookup) => (
        <QueryView
          query={query}
          loading={
            <Card>
              <SkeletonRows rows={8} label={common('loading')} />
            </Card>
          }
        >
          {(syllabus) => (
            <Syllabus
              syllabus={syllabus}
              base={base}
              reference={reference}
              lookup={lookup}
              asked={sectionId}
            />
          )}
        </QueryView>
      )}
    </WithReference>
  );
}

interface SyllabusProps {
  syllabus: Curriculum;
  base: SyllabusBase;
  reference: AcademicReference;
  lookup: Lookup;
}

function Syllabus({
  syllabus,
  base,
  reference,
  lookup,
  asked,
}: SyllabusProps & { asked?: string }) {
  const t = useTranslations('Planning.syllabus');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const router = useRouter();
  const refusal = useRefusal();
  const [asking, setAsking] = useState<'approve' | 'discard' | null>(null);
  const [sectionId, setSectionId] = useState(
    (syllabus.sections.find(({ section }) => section.id === asked) ?? syllabus.sections[0])?.section
      .id ?? '',
  );
  const may = (action: Curriculum['actions'][number]) => syllabus.actions.includes(action);

  const approve = useChange((note: string) =>
    curriculumService.approve(syllabus.id, { version: syllabus.version, note }),
  );
  const discard = useChange(() => curriculumService.discard(syllabus.id));
  const revise = useChange(() =>
    curriculumService.create({
      yearId: syllabus.yearId,
      classId: syllabus.class.id,
      subjectId: syllabus.subject.id,
    }),
  );
  const name = `${localized(syllabus.subject.name)}, ${localized(syllabus.class.name)}`;
  const tracked = syllabus.status === 'approved' && syllabus.sections.length > 0;

  return (
    <div className="grid grid-cols-1 gap-4">
      <div>
        <Link
          href={base}
          className="mb-3 inline-flex min-h-11 items-center gap-2 font-medium text-primary underline-offset-4 hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('all')}
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-title font-semibold">{name}</h1>
              <StatusBadge status={syllabus.status} />
            </div>
            <p className="text-ink-secondary">
              {t('version', { number: format.number(syllabus.revision) })} ·{' '}
              {lookup.name(syllabus.yearId)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            {may('discard') ? (
              <Button variant="ghost" onClick={() => setAsking('discard')}>
                <Trash2 aria-hidden />
                {t('discard')}
              </Button>
            ) : null}
            {may('revise') ? (
              <Button
                variant="secondary"
                loading={revise.isPending}
                onClick={() =>
                  revise.mutate(undefined, {
                    onSuccess: ({ id }) => router.push(`${base}/${id}`),
                    onError: (error) => toast.error(refusal(error) ?? ''),
                  })
                }
              >
                <FilePlus2 aria-hidden />
                {t('revise')}
              </Button>
            ) : null}
            {may('approve') ? (
              <Button
                disabled={syllabus.chapters.length === 0}
                onClick={() => setAsking('approve')}
                className="max-sm:flex-1"
              >
                <BadgeCheck aria-hidden />
                {t('approve')}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {syllabus.status === 'draft' ? (
        <Alert tone="info" title={t(may('approve') ? 'draftApprover' : 'draftTitle')}>
          {t('draftBody')}
        </Alert>
      ) : null}
      {syllabus.status === 'superseded' ? (
        <Alert tone="info" title={t('oldTitle')}>
          {t('oldBody')}
        </Alert>
      ) : null}

      {tracked ? (
        <Tracked
          syllabus={syllabus}
          lookup={lookup}
          reference={reference}
          sectionId={sectionId}
          onSection={setSectionId}
        />
      ) : (
        <Chapters syllabus={syllabus} reference={reference} lookup={lookup} />
      )}

      <Card aria-label={t('versions')}>
        <CardHeader title={t('versions')} />
        <ul className="divide-y divide-line border-t border-line">
          {syllabus.versions.map((item) => (
            <li
              key={item.id}
              className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 md:px-6"
            >
              <span>
                {item.id === syllabus.id ? (
                  <span className="font-semibold">
                    {t('version', { number: format.number(item.revision) })}
                  </span>
                ) : (
                  <Link
                    href={`${base}/${item.id}`}
                    className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {t('version', { number: format.number(item.revision) })}
                  </Link>
                )}
                {item.approvedAt ? (
                  <span className="ml-3 text-label text-ink-muted">
                    {t('approvedOn', { date: format.dateTime(new Date(item.approvedAt), 'date') })}
                  </span>
                ) : null}
              </span>
              <StatusBadge status={item.status} />
            </li>
          ))}
        </ul>
        {syllabus.approvedBy ? (
          <p className="border-t border-line px-4 py-3 text-label text-ink-secondary md:px-6">
            {t('approvedBy', { name: localized(syllabus.approvedBy) })}
            {syllabus.note ? ` · ${syllabus.note}` : null}
          </p>
        ) : null}
      </Card>

      <ReasonDialog
        open={asking === 'approve'}
        onOpenChange={(open) => {
          approve.reset();
          setAsking(open ? 'approve' : null);
        }}
        title={t('approveTitle', { name })}
        description={t('approveBody')}
        confirmLabel={t('approve')}
        reason="optional"
        loading={approve.isPending}
        problem={refusal(approve.error)}
        onConfirm={(note) =>
          approve.mutate(note, {
            onSuccess: () => {
              setAsking(null);
              toast.success(t('approved'));
            },
          })
        }
      />
      <ReasonDialog
        open={asking === 'discard'}
        onOpenChange={(open) => {
          discard.reset();
          setAsking(open ? 'discard' : null);
        }}
        title={t('discardTitle')}
        description={t('discardBody')}
        confirmLabel={words('remove')}
        tone="danger"
        reason="none"
        loading={discard.isPending}
        problem={refusal(discard.error)}
        onConfirm={() =>
          discard.mutate(undefined, {
            onSuccess: () => {
              toast.success(t('discarded'));
              router.replace(base);
            },
          })
        }
      />
    </div>
  );
}

/** The approved syllabus, seen through what one section has reached. */
function Tracked({
  syllabus,
  reference,
  lookup,
  sectionId,
  onSection,
}: Omit<SyllabusProps, 'base'> & { sectionId: string; onSection: (id: string) => void }) {
  const t = useTranslations('Planning.syllabus');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const query = useSyllabusProgress(syllabus.id, sectionId);
  return (
    <>
      {syllabus.sections.length > 1 ? (
        <div className="flex flex-wrap items-center gap-3">
          <span aria-hidden className="font-medium">
            {t('progressOf')}
          </span>
          <Select
            aria-label={t('progressOf')}
            value={sectionId}
            onValueChange={onSection}
            options={syllabus.sections.map(({ section }) => ({
              value: section.id,
              label: localized(section.name),
            }))}
            className="sm:w-64"
          />
        </div>
      ) : null}
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(progress) => (
          <div className="grid grid-cols-1 gap-4" aria-busy={query.isPlaceholderData}>
            <Summary summary={progress.summary} />
            <Chapters
              syllabus={syllabus}
              reference={reference}
              lookup={lookup}
              progress={progress}
              sectionId={sectionId}
            />
          </div>
        )}
      </QueryView>
    </>
  );
}

function Summary({ summary }: { summary: SectionProgress }) {
  const t = useTranslations('Planning.syllabus');
  const localized = useLocalized();
  const format = useFormat();
  const percent = t('percent', { value: format.number(summary.percent) });
  const facts = [
    [t('completed'), summary.completed],
    [t('pending'), summary.pending],
    [t('late'), summary.behind],
  ] as const;
  return (
    <Card aria-label={t('progress')} className="p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <p className="text-label text-ink-secondary">{localized(summary.section.name)}</p>
          <p className="text-figure font-semibold tabular-nums">{percent}</p>
        </div>
        <dl className="flex gap-8">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-caption text-ink-secondary">{label}</dt>
              <dd className="text-heading font-semibold tabular-nums">{format.number(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="my-3">
        <ProgressBar percent={summary.percent} expected={summary.expected} />
      </div>
      <p className="text-label text-ink-secondary">
        {t('expected', { value: format.number(summary.expected) })} {t('rule')}
      </p>
    </Card>
  );
}

interface ChaptersProps {
  syllabus: Curriculum;
  reference: AcademicReference;
  lookup: Lookup;
  progress?: SyllabusProgress;
  sectionId?: string;
}

function Chapters({ syllabus, reference, lookup, progress, sectionId }: ChaptersProps) {
  const t = useTranslations('Planning.syllabus');
  const errors = useErrorText();
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const refusal = useRefusal();
  const edits = syllabus.actions.includes('edit');
  const [form, setForm] = useState({ key: 0, open: false, index: 0 });
  const [updating, setUpdating] = useState<{ key: number; open: boolean; id: string }>({
    key: 0,
    open: false,
    id: '',
  });
  const [removing, setRemoving] = useState<number | null>(null);
  const save = useChange((chapters: SyllabusChapter[]) =>
    curriculumService.save(syllabus.id, { version: syllabus.version, chapters }),
  );
  const { chapters } = syllabus;
  const show = (index: number) => setForm(({ key }) => ({ key: key + 1, open: true, index }));
  const move = (from: number, to: number) => {
    const next = [...chapters];
    next.splice(to, 0, ...next.splice(from, 1));
    save.mutate(next, { onError: (error) => toast.error(refusal(error) ?? '') });
  };
  const terms = reference.terms.filter((term) => chapters.some((item) => item.termId === term.id));
  const progressOf = (id: string) => progress?.chapters.find((item) => item.chapterId === id);
  const updated = chapters.find((item) => item.id === updating.id);
  const updatedProgress = progressOf(updating.id);

  return (
    <>
      {chapters.length === 0 ? (
        <Card>
          <StateMessage
            icon={BookOpen}
            title={t('noChapters')}
            description={t(edits ? 'noChaptersBody' : 'noChaptersRead')}
            action={
              edits ? (
                <Button onClick={() => show(0)}>
                  <Plus aria-hidden />
                  {t('newChapter')}
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        terms.map((term) => {
          const own = chapters.flatMap((item, index) =>
            item.termId === term.id ? [{ item, index }] : [],
          );
          const lessons = own.reduce((sum, { item }) => sum + item.plannedLessons, 0);
          return (
            <Card key={term.id} aria-label={localized(term.name)}>
              <CardHeader
                title={localized(term.name)}
                description={`${t('chapterCount', { count: own.length })} · ${t('lessonCount', { count: lessons })}`}
              />
              <ol className="divide-y divide-line border-t border-line">
                {own.map(({ item, index }, at) => (
                  <Chapter
                    key={item.id}
                    chapter={item}
                    number={format.number(index + 1)}
                    today={reference.today}
                    progress={progressOf(item.id)}
                    onUpdate={
                      progress?.mayUpdate
                        ? () =>
                            setUpdating(({ key }) => ({ key: key + 1, open: true, id: item.id }))
                        : undefined
                    }
                    tools={
                      edits ? (
                        <span className="flex shrink-0">
                          <IconButton
                            label={t('moveUp', { name: localized(item.title) })}
                            disabled={at === 0 || save.isPending}
                            onClick={() => move(index, own[at - 1]!.index)}
                          >
                            <ArrowUp aria-hidden />
                          </IconButton>
                          <IconButton
                            label={t('moveDown', { name: localized(item.title) })}
                            disabled={at === own.length - 1 || save.isPending}
                            onClick={() => move(index, own[at + 1]!.index)}
                          >
                            <ArrowDown aria-hidden />
                          </IconButton>
                          <IconButton
                            label={words('editNamed', { name: localized(item.title) })}
                            onClick={() => show(index)}
                          >
                            <Pencil aria-hidden />
                          </IconButton>
                          <IconButton
                            label={t('remove', { name: localized(item.title) })}
                            onClick={() => setRemoving(index)}
                          >
                            <Trash2 aria-hidden />
                          </IconButton>
                        </span>
                      ) : null
                    }
                  />
                ))}
              </ol>
            </Card>
          );
        })
      )}
      {edits && chapters.length > 0 ? (
        <div className="grid justify-items-start gap-2">
          <Button
            variant="secondary"
            disabled={chapters.length >= limits.chapters}
            onClick={() => show(chapters.length)}
            className="max-sm:w-full"
          >
            <Plus aria-hidden />
            {t('newChapter')}
          </Button>
          {chapters.length >= limits.chapters ? (
            <p className="text-label text-ink-secondary">{errors('too_many_chapters')}</p>
          ) : null}
        </div>
      ) : null}
      <ChapterForm
        key={`chapter ${form.key}`}
        open={form.open}
        onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
        reference={reference}
        lookup={lookup}
        syllabus={syllabus}
        index={form.index}
      />
      {updated && updatedProgress && sectionId ? (
        <ProgressForm
          key={`progress ${updating.key}`}
          open={updating.open}
          onOpenChange={(open) => setUpdating((now) => ({ ...now, open }))}
          curriculumId={syllabus.id}
          sectionId={sectionId}
          chapter={updated}
          progress={updatedProgress}
        />
      ) : null}
      <ReasonDialog
        open={removing !== null}
        onOpenChange={(open) => {
          save.reset();
          if (!open) setRemoving(null);
        }}
        title={t('removeTitle', {
          name: removing === null ? '' : localized(chapters[removing]?.title ?? { en: '', bn: '' }),
        })}
        description={t('removeBody')}
        confirmLabel={words('remove')}
        tone="danger"
        reason="none"
        loading={save.isPending}
        problem={refusal(save.error)}
        onConfirm={() =>
          save.mutate(
            chapters.filter((_, index) => index !== removing),
            { onSuccess: () => setRemoving(null) },
          )
        }
      />
    </>
  );
}

function Chapter({
  chapter,
  number,
  today,
  progress,
  onUpdate,
  tools,
}: {
  chapter: SyllabusChapter;
  number: string;
  today: string;
  progress?: ChapterProgress;
  onUpdate?: () => void;
  tools?: ReactNode;
}) {
  const t = useTranslations('Planning.syllabus');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const moment = useMoment();
  const late =
    progress !== undefined && progress.status !== 'completed' && chapter.targetDate < today;
  return (
    <li className="px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-72 gap-3">
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-label font-semibold text-primary tabular-nums"
          >
            {number}
          </span>
          <div className="min-w-0">
            <h3 className="font-semibold">{localized(chapter.title)}</h3>
            <p className="text-label text-ink-secondary">
              {progress
                ? t('taughtOf', {
                    taught: format.number(progress.lessonsTaught),
                    planned: format.number(chapter.plannedLessons),
                  })
                : t('lessonCount', { count: chapter.plannedLessons })}{' '}
              ·{' '}
              <span className={late ? 'font-semibold text-warning' : undefined}>
                {t(late ? 'wasDue' : 'dueBy', { date: dates.date(chapter.targetDate) })}
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:pl-11">
          {progress ? <StatusBadge status={progress.status} /> : null}
          {onUpdate ? (
            <Button variant="secondary" size="sm" onClick={onUpdate}>
              {t('update')}
              <span className="sr-only">: {localized(chapter.title)}</span>
            </Button>
          ) : null}
          {tools}
        </div>
      </div>
      <div className="sm:pl-11">
        {chapter.objectives ? (
          <p className="mt-2 max-w-3xl whitespace-pre-line">{chapter.objectives}</p>
        ) : null}
        {chapter.topics.length > 0 ? (
          <ul className="mt-2 grid gap-x-6 gap-y-1 text-label sm:grid-cols-2">
            {chapter.topics.map((topic) => {
              const done = progress?.topicIds.includes(topic.id);
              const Icon = done ? CircleCheck : Circle;
              return (
                <li key={topic.id} className="flex items-start gap-2">
                  <Icon
                    className={`mt-0.5 size-4 shrink-0 ${done ? 'text-success' : 'text-line-strong'}`}
                    aria-hidden
                  />
                  <span>
                    {localized(topic.title)}
                    {done ? <span className="sr-only"> ({t('done')})</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
        {progress && progress.history.length > 0 ? (
          <Disclosure
            title={t('history', { count: progress.history.length })}
            className="mt-1"
            triggerClassName="text-label text-ink-secondary"
          >
            <ol className="grid gap-3 border-l-2 border-line pl-4 text-label">
              {progress.history.map((line, index) => (
                <li key={index}>
                  <span className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={line.status} />
                    {t('lessonCount', { count: line.lessonsTaught })}
                  </span>
                  <span className="block text-ink-muted">
                    {localized(line.by)}, {moment(line.at)} ·{' '}
                    {t('version', { number: format.number(line.revision) })}
                  </span>
                  {line.note ? <span className="block">{line.note}</span> : null}
                </li>
              ))}
            </ol>
          </Disclosure>
        ) : null}
      </div>
    </li>
  );
}
