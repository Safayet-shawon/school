'use client';

import {
  ArrowLeft,
  CalendarCheck,
  CircleCheck,
  CircleDot,
  CopyPlus,
  History as HistoryIcon,
  ListChecks,
  MoreHorizontal,
  Redo2,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Undo2,
  WandSparkles,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { toProblem } from '@/api/problem';
import { timetablesService } from '@/api/services/planning';
import type {
  AcademicReference,
  PeriodTemplate,
  ScheduleConflict,
  Timetable,
  TimetableEntry,
  Weekday,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/design-system/components/menu';
import { Select } from '@/design-system/components/select';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { PrintButton, PrintHead } from '@/shared/academic-planning/print-parts';
import { useChange, usePeriodTemplates, useTimetable } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useDates } from '@/shared/forms/use-dates';
import { ProblemAlert } from '@/shared/records/form-drawer';
import { ReasonDialog } from '@/shared/records/reason-dialog';
import type { Lookup } from '@/shared/records/reference';
import { StatusBadge } from '@/shared/records/status-badge';
import { useMoment } from '@/shared/records/use-moment';
import { useWeekdays } from '@/shared/records/use-weekdays';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import {
  isAt,
  periodAt,
  placeLesson,
  slotKey,
  type Board,
  type NewLesson,
  type Slot,
} from './board';
import { ConflictList } from './conflict-panel';
import { DayEditor } from './day-editor';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { LessonDrawer } from './lesson-drawer';
import { PublishDialog } from './publish-dialog';
import { SubjectStrip } from './subject-strip';
import { useEditor, useFocusCell, type Editor } from './use-editor';
import { WeekGrid } from './week-grid';

export function TimetablePage({ timetableId }: { timetableId: string }) {
  const common = useTranslations('Common');
  const query = useTimetable(timetableId);
  const templates = usePeriodTemplates();
  const loading = (
    <Card>
      <SkeletonRows rows={8} label={common('loading')} />
    </Card>
  );
  return (
    <WithReference>
      {(reference, lookup) => (
        <QueryView query={query} page loading={loading}>
          {(timetable) => (
            <Workbench
              key={timetable.id}
              timetable={timetable}
              templates={templates.data ?? [timetable.template]}
              reference={reference}
              lookup={lookup}
            />
          )}
        </QueryView>
      )}
    </WithReference>
  );
}

interface WorkbenchProps {
  timetable: Timetable;
  templates: readonly PeriodTemplate[];
  reference: AcademicReference;
  lookup: Lookup;
}

type Asking = 'approve' | 'return' | 'withdraw' | 'discard' | 'publish' | null;

function Workbench({ timetable, templates, reference, lookup }: WorkbenchProps) {
  const t = useTranslations('Planning.builder');
  const words = useTranslations('Planning.schedule');
  const admin = useTranslations('Admin');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const weekdays = useWeekdays();
  const router = useRouter();
  const client = useQueryClient();
  const keys = useQueryKeys();
  const refusal = useRefusal();
  const editor = useEditor(timetable, templates);
  // An answer may arrive after more was changed, so it needs the editor as it is then.
  const latest = useRef(editor);
  useEffect(() => {
    latest.current = editor;
  });
  const focusCell = useFocusCell();
  const { board, dirty, newer, editable, conflicts, template } = editor;
  const [held, setHeld] = useState<string | null>(null);
  const [day, setDay] = useState<Weekday | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [said, setSaid] = useState('');
  const [opened, setOpened] = useState<{
    key: number;
    open: boolean;
    slot: Slot;
    entry?: TimetableEntry;
  } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const name = localized(timetable.section.name);
  const may = (action: Timetable['actions'][number]) => timetable.actions.includes(action);
  const placeName = (slot: Slot) => {
    const period = periodAt(template, slot);
    return `${weekdays[slot.weekday]}, ${period ? localized(period.name) : ''}`;
  };

  const store = (next: Timetable) =>
    client.setQueryData(keys.admin.planning.timetable(next.id), next);
  const save = useChange((sent: Board) =>
    timetablesService.save(timetable.id, {
      version: editor.version,
      templateId: sent.templateId,
      entries: [...sent.entries],
    }),
  );
  const fill = useChange(() =>
    timetablesService.suggest({
      timetableId: timetable.id,
      templateId: board.templateId,
      entries: [...board.entries],
    }),
  );
  const decide = useChange(
    async ({ step, reason }: { step: Exclude<Asking, null | 'publish'>; reason: string }) => {
      const { id, version } = timetable;
      if (step === 'discard') return void (await timetablesService.discard(id));
      return step === 'withdraw'
        ? timetablesService.withdraw(id, { version, reason })
        : timetablesService.review(id, { version, step, reason });
    },
  );
  const revise = useChange(() =>
    timetablesService.create({
      sectionId: timetable.section.id,
      templateId: timetable.templateId,
      copyFromId: timetable.id,
    }),
  );

  const doSave = () =>
    save.mutate(board, {
      onSuccess: (next, sent) => {
        latest.current.saved(next, sent);
        store(next);
        toast.success(t('saved'));
      },
    });

  const shortcuts = useRef({ undo: editor.undo, redo: editor.redo, save: () => {} });
  useEffect(() => {
    shortcuts.current = {
      undo: editor.undo,
      redo: editor.redo,
      save: () => (dirty && !newer && !save.isPending ? doSave() : undefined),
    };
  });
  useEffect(() => {
    if (!editable) return;
    const press = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setHeld(null);
      if (!(event.ctrlKey || event.metaKey)) return;
      if ((event.target as Element).closest('input, textarea, [role="dialog"]')) return;
      const key = event.key.toLowerCase();
      const act =
        key === 's'
          ? 'save'
          : key === 'y' || (key === 'z' && event.shiftKey)
            ? 'redo'
            : key === 'z'
              ? 'undo'
              : null;
      if (!act) return;
      event.preventDefault();
      shortcuts.current[act]();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [editable]);

  const lessonOf = (subjectId: string): NewLesson => ({
    subjectId,
    teacherId:
      timetable.subjects.find((item) => item.subject.id === subjectId)?.teacher?.id ?? null,
    roomId: timetable.homeRoomId,
  });
  const put = (slot: Slot, lesson: NewLesson) => {
    editor.place(slot, lesson);
    setSaid(t('saidPlaced', { subject: lookup.name(lesson.subjectId), place: placeName(slot) }));
  };
  const move = (entry: TimetableEntry, slot: Slot) => {
    editor.move(entry.id, slot);
    setSaid(t('saidMoved', { subject: lookup.name(entry.subjectId), place: placeName(slot) }));
  };
  const remove = (entry: TimetableEntry) => {
    editor.remove(entry.id);
    setSaid(t('saidRemoved', { subject: lookup.name(entry.subjectId), place: placeName(entry) }));
    focusCell(slotKey(entry));
  };
  const open = (slot: Slot, entry?: TimetableEntry) => {
    if (held && !entry) return put(slot, lessonOf(held));
    setOpened((now) => ({ key: (now?.key ?? 0) + 1, open: true, slot, entry }));
  };
  const showConflict = (conflict: ScheduleConflict) => {
    const entry = board.entries.find((item) => conflict.entryIds.includes(item.id));
    if (!entry) return;
    setDay(entry.weekday);
    focusCell(slotKey(entry));
  };

  const blocking = conflicts.filter((item) => item.severity === 'blocking').length;
  const warnings = conflicts.length - blocking;
  const live = ['draft', 'reviewed'].includes(timetable.status);
  const fitting = templates.filter(
    (item) =>
      item.id === board.templateId ||
      (item.status === 'active' &&
        item.yearId === timetable.yearId &&
        item.shiftId === timetable.shiftId &&
        (item.campusId === null || item.campusId === timetable.campusId)),
  );
  const failed = save.error ?? fill.error ?? revise.error;

  return (
    <div className="wide-sheet">
      <LeaveGuard active={dirty} onLeave={editor.forget} />
      <p className="sr-only" role="status">
        {said}
      </p>
      <div className="print:hidden">
        <Link
          href="/admin/timetables"
          className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline md:min-h-8"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('back')}
        </Link>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-title font-semibold">
              {t('title', { name })}
              {/* A line of its own on a phone, so nothing moves when the font arrives. */}
              <span className="flex max-sm:w-full">
                <StatusBadge status={timetable.state} />
              </span>
            </h1>
            <p className="text-ink-secondary">
              {[
                t('revision', { number: format.number(timetable.revision) }),
                lookup.name(timetable.yearId),
                lookup.name(timetable.shiftId),
                timetable.effectiveFrom
                  ? timetable.effectiveTo
                    ? dates.range(timetable.effectiveFrom, timetable.effectiveTo)
                    : t('since', { date: dates.date(timetable.effectiveFrom) })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            {editable && dirty ? (
              <Button
                onClick={doSave}
                loading={save.isPending}
                disabled={newer}
                className="max-sm:w-full"
              >
                <Save aria-hidden />
                {t('save')}
              </Button>
            ) : null}
            {!dirty && may('approve') ? (
              <Button
                onClick={() => setAsking('approve')}
                disabled={blocking > 0}
                className="max-sm:w-full"
              >
                <CalendarCheck aria-hidden />
                {t('approve')}
              </Button>
            ) : null}
            {!dirty && may('publish') ? (
              <Button
                onClick={() => setAsking('publish')}
                disabled={blocking > 0}
                className="max-sm:w-full"
              >
                <Send aria-hidden />
                {t('publish')}
              </Button>
            ) : null}
            {may('return') ? (
              <Button variant="secondary" onClick={() => setAsking('return')}>
                <RotateCcw aria-hidden />
                {t('return')}
              </Button>
            ) : null}
            {may('revise') ? (
              <Button
                className="max-sm:w-full"
                loading={revise.isPending}
                onClick={() =>
                  revise.mutate(undefined, {
                    onSuccess: (next) => {
                      store(next);
                      router.push(`/admin/timetables/${next.id}`);
                    },
                  })
                }
              >
                <CopyPlus aria-hidden />
                {t('revise')}
              </Button>
            ) : null}
            <PrintButton />
            {may('discard') || may('withdraw') ? (
              <Menu>
                <MenuTrigger asChild>
                  <IconButton label={admin('common.actions')} variant="secondary">
                    <MoreHorizontal aria-hidden />
                  </IconButton>
                </MenuTrigger>
                <MenuContent align="end">
                  {may('withdraw') ? (
                    <MenuItem icon={RotateCcw} onSelect={() => setAsking('withdraw')}>
                      {t('withdraw')}
                    </MenuItem>
                  ) : null}
                  {may('discard') ? (
                    <MenuItem icon={Trash2} tone="danger" onSelect={() => setAsking('discard')}>
                      {t('discard')}
                    </MenuItem>
                  ) : null}
                </MenuContent>
              </Menu>
            ) : null}
          </div>
        </div>
        {failed ? (
          <div className="mb-4">
            {toProblem(failed).code === 'stale_record' ? (
              <ProblemAlert
                problem={toProblem(failed)}
                onReload={() => {
                  save.reset();
                  editor.takeNewer();
                  void client.invalidateQueries({
                    queryKey: keys.admin.planning.timetable(timetable.id),
                  });
                }}
              />
            ) : (
              <Alert live tone="danger" title={refusal(failed)} />
            )}
          </div>
        ) : null}
        <DraftNotice editor={editor} />
        {timetable.status === 'draft' && timetable.events.at(-1)?.action === 'returned' ? (
          <Alert tone="warning" title={t('returned')} className="mb-4">
            {timetable.events.at(-1)?.reason}
          </Alert>
        ) : null}
      </div>

      <PrintHead
        title={t('title', { name })}
        facts={[
          lookup.name(timetable.yearId),
          lookup.name(timetable.shiftId),
          t('revision', { number: format.number(timetable.revision) }),
          timetable.effectiveFrom
            ? t('since', { date: dates.date(timetable.effectiveFrom) })
            : t('notPublished'),
        ]}
        today={reference.today}
      />

      <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_21rem]">
        <Card className="min-w-0 overflow-hidden print:border-0 print:shadow-none">
          {editable ? (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5 md:px-6 print:hidden">
                <IconButton label={t('undo')} disabled={!editor.canUndo} onClick={editor.undo}>
                  <Undo2 aria-hidden />
                </IconButton>
                <IconButton label={t('redo')} disabled={!editor.canRedo} onClick={editor.redo}>
                  <Redo2 aria-hidden />
                </IconButton>
                <Button
                  variant="secondary"
                  loading={fill.isPending}
                  onClick={() =>
                    fill.mutate(undefined, {
                      onSuccess: (found) => {
                        if (found.length === 0) return void toast.info(t('filledNone'));
                        editor.change(
                          found.reduce<readonly TimetableEntry[]>(
                            (entries, { weekday, periodId, subjectId, teacherId, roomId }) =>
                              placeLesson(
                                entries,
                                { weekday, periodId },
                                { subjectId, teacherId, roomId },
                              ),
                            board.entries,
                          ),
                        );
                        toast.success(t('filled', { count: found.length }));
                      },
                    })
                  }
                >
                  <WandSparkles aria-hidden />
                  {t('fill')}
                </Button>
                {fitting.length > 1 ? (
                  <Select
                    aria-label={t('template')}
                    value={board.templateId}
                    onValueChange={(id) => editor.change(board.entries, id)}
                    options={fitting.map((item) => ({
                      value: item.id,
                      label: localized(item.name),
                    }))}
                    className="sm:w-auto sm:min-w-48"
                  />
                ) : null}
                <SaveState editor={editor} />
              </div>
              <SubjectStrip
                subjects={timetable.subjects}
                entries={board.entries}
                held={held}
                onHold={setHeld}
              />
            </>
          ) : null}
          {live ? (
            <button
              type="button"
              onClick={() => {
                panel.current?.focus();
                panel.current?.scrollIntoView({ block: 'start' });
              }}
              className="flex min-h-12 w-full flex-wrap items-center gap-2 border-b border-line px-4 py-2 text-left text-label font-semibold hover:bg-canvas md:px-6 2xl:hidden print:hidden"
            >
              <ListChecks className="size-4.5 text-ink-muted" aria-hidden />
              {t('checkResult')}
              <Badge tone={blocking > 0 ? 'danger' : 'success'}>
                {t('blockingCount', { count: blocking })}
              </Badge>
              {warnings > 0 ? (
                <Badge tone="warning">{t('warningCount', { count: warnings })}</Badge>
              ) : null}
            </button>
          ) : null}
          <WeekGrid
            timetable={timetable}
            editor={editor}
            lookup={lookup}
            held={held ? { subjectId: held, teacherId: lessonOf(held).teacherId } : null}
            onOpen={open}
            onRemove={remove}
            onDrop={(slot, { subjectId, entryId }) => {
              const entry = board.entries.find((item) => item.id === entryId);
              if (entry) move(entry, slot);
              else if (subjectId) put(slot, lessonOf(subjectId));
              setHeld(null);
            }}
          />
          <DayEditor editor={editor} lookup={lookup} day={day} onDay={setDay} onOpen={open} />
        </Card>
        <div className="grid grid-cols-1 gap-4 md:max-2xl:grid-cols-2 print:hidden">
          {live ? (
            <Card aria-labelledby="check-title" className="overflow-hidden">
              <div ref={panel} tabIndex={-1} className="scroll-mt-24 outline-none">
                <CardHeader
                  title={t('checkResult')}
                  titleId="check-title"
                  description={dirty ? t('checkUnsaved') : undefined}
                  className="md:px-5"
                />
              </div>
              <div
                aria-busy={editor.checking}
                className="transition-opacity aria-busy:opacity-60 2xl:max-h-[32rem] 2xl:overflow-y-auto"
              >
                <ConflictList conflicts={conflicts} onShow={showConflict} />
              </div>
            </Card>
          ) : null}
          <Versions timetable={timetable} />
        </div>
      </div>

      {opened ? (
        <LessonDrawer
          key={opened.key}
          open={opened.open}
          slot={opened.slot}
          entry={opened.entry}
          timetable={timetable}
          editor={editor}
          reference={reference}
          lookup={lookup}
          onClose={() => {
            setOpened((now) => now && { ...now, open: false });
            focusCell(slotKey(opened.slot));
          }}
          onRemove={remove}
          onSave={(slot, lesson) => {
            const { entry } = opened;
            if (!entry) return put(slot, lesson);
            // One step for whoever undoes it: the lesson changes and moves together.
            const from = { weekday: entry.weekday, periodId: entry.periodId };
            editor.change(
              board.entries.map((item) => {
                if (item.id === entry.id) return { ...item, ...lesson, ...slot };
                return isAt(item, slot) ? { ...item, ...from } : item;
              }),
            );
            setSaid(
              t('saidChanged', { subject: lookup.name(lesson.subjectId), place: placeName(slot) }),
            );
          }}
        />
      ) : null}
      {asking === 'publish' ? (
        <PublishDialog
          open
          onClose={() => setAsking(null)}
          items={[timetable]}
          entries={timetable.entries}
          today={reference.today}
        />
      ) : null}
      {asking && asking !== 'publish' ? (
        <ReasonDialog
          key={asking}
          open
          onOpenChange={(next) => {
            if (next) return;
            decide.reset();
            setAsking(null);
          }}
          title={t(`${asking}Title`, { name })}
          description={t(`${asking}Body`)}
          confirmLabel={t(asking)}
          tone={asking === 'approve' ? 'primary' : 'danger'}
          reason={asking === 'approve' ? 'optional' : asking === 'discard' ? 'none' : 'required'}
          loading={decide.isPending}
          problem={refusal(decide.error)}
          onConfirm={(reason) =>
            decide.mutate(
              { step: asking, reason },
              {
                onSuccess: (next) => {
                  toast.success(t(`${asking}Done`, { name }));
                  setAsking(null);
                  if (next) store(next);
                  else {
                    editor.forget();
                    router.push('/admin/timetables');
                  }
                },
              },
            )
          }
        />
      ) : null}
      <p className="sr-only">{words('lessons', { count: board.entries.length })}</p>
    </div>
  );
}

/** Says in words and with a sign whether anything would be lost. */
function SaveState({ editor }: { editor: Editor }) {
  const t = useTranslations('Planning.builder');
  const { dirty, isKept, checking } = editor;
  return (
    <p
      aria-live="polite"
      className="ml-auto flex items-center gap-1.5 text-label text-ink-secondary max-sm:w-full"
    >
      {dirty ? (
        <CircleDot className="size-4 shrink-0 text-warning" aria-hidden />
      ) : (
        <CircleCheck className="size-4 shrink-0 text-success" aria-hidden />
      )}
      <span>
        <span className="font-semibold">{t(dirty ? 'unsaved' : 'savedAll')}</span>
        {checking ? <span> · {t('checking')}</span> : null}
        {dirty && isKept && !checking ? <span> · {t('unsavedKept')}</span> : null}
      </span>
    </p>
  );
}

/** Unsaved work that came back, or that no longer fits because someone else saved. */
function DraftNotice({ editor }: { editor: Editor }) {
  const t = useTranslations('Planning.builder');
  const moment = useMoment();
  const { found, newer } = editor;
  if (newer) {
    return (
      <Alert live tone="warning" title={t('newerTitle')} className="mb-4">
        <p>{t('newerBody')}</p>
        <Button variant="secondary" size="sm" className="mt-2" onClick={editor.takeNewer}>
          {t('takeNewer')}
        </Button>
      </Alert>
    );
  }
  if (!found) return null;
  const time = moment(new Date(found.at).toISOString());
  return found.kind === 'restored' ? (
    <Alert live tone="info" title={t('restoredTitle')} className="mb-4">
      <p>{t('restoredBody', { time })}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={editor.dismissFound}>
          {t('keepRestored')}
        </Button>
        <Button variant="ghost" size="sm" onClick={editor.discard}>
          {t('discardRestored')}
        </Button>
      </div>
    </Alert>
  ) : (
    <Alert live tone="warning" title={t('outdatedTitle')} className="mb-4">
      <p>{t('outdatedBody', { time })}</p>
      <Button variant="secondary" size="sm" className="mt-2" onClick={editor.dismissFound}>
        {t('understood')}
      </Button>
    </Alert>
  );
}

/** Who did what to this version, and the other versions of the same section. */
function Versions({ timetable }: { timetable: Timetable }) {
  const t = useTranslations('Planning.builder');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const moment = useMoment();
  return (
    <Card aria-labelledby="versions-title" className="overflow-hidden">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <HistoryIcon className="size-5 text-ink-muted" aria-hidden />
            {t('history')}
          </span>
        }
        titleId="versions-title"
        className="md:px-5"
      />
      <ol className="divide-y divide-line border-t border-line">
        {[...timetable.events].reverse().map((event, index) => (
          <li key={index} className="px-4 py-2.5 text-label md:px-5">
            <p>
              <span className="font-semibold">{t(`event_${event.action}`)}</span>{' '}
              {localized(event.actor)}
            </p>
            <p className="text-caption text-ink-muted">{moment(event.at)}</p>
            {event.reason ? <p className="text-ink-secondary">{event.reason}</p> : null}
          </li>
        ))}
      </ol>
      {timetable.versions.length > 1 ? (
        <>
          <h3 className="border-t border-line px-4 pt-3 pb-1 text-label font-semibold md:px-5">
            {t('versions')}
          </h3>
          <ul className="pb-2">
            {timetable.versions.map((version) => (
              <li key={version.id}>
                <Link
                  href={`/admin/timetables/${version.id}`}
                  aria-current={version.id === timetable.id ? 'page' : undefined}
                  className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 text-label hover:bg-canvas aria-[current=page]:bg-primary-soft md:px-5"
                >
                  <span>
                    {t('revision', { number: format.number(version.revision) })}
                    {version.effectiveFrom ? (
                      <span className="block text-caption text-ink-muted">
                        {version.effectiveTo
                          ? dates.range(version.effectiveFrom, version.effectiveTo)
                          : t('since', { date: dates.date(version.effectiveFrom) })}
                      </span>
                    ) : null}
                  </span>
                  <StatusBadge status={version.state} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Card>
  );
}
