'use client';

import { useQuery } from '@tanstack/react-query';
import { Trash2, WandSparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { timetablesService } from '@/api/services/planning';
import type { AcademicReference, Timetable, TimetableEntry, Weekday } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Field } from '@/design-system/components/field';
import { Drawer } from '@/design-system/components/overlay';
import { Select } from '@/design-system/components/select';
import { Alert } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys, useWorkspace } from '@/platform/workspace-context';
import { useDates } from '@/shared/forms/use-dates';
import type { Lookup } from '@/shared/records/reference';
import { useWeekdays } from '@/shared/records/use-weekdays';
import { boardDays, isAt, periodAt, slotKey, type NewLesson, type Slot } from './board';
import type { Editor } from './use-editor';

const noRoom = '—';

interface LessonDrawerProps {
  open: boolean;
  onClose: () => void;
  timetable: Timetable;
  editor: Editor;
  reference: AcademicReference;
  lookup: Lookup;
  slot: Slot;
  entry?: TimetableEntry;
  onSave: (slot: Slot, lesson: NewLesson) => void;
  onRemove: (entry: TimetableEntry) => void;
}

/** Everything about one lesson, without dragging: what, when, where, or not at all. */
export function LessonDrawer(props: LessonDrawerProps) {
  const { open, onClose, timetable, editor, reference, lookup, entry, onSave, onRemove } = props;
  const t = useTranslations('Planning.builder');
  const words = useTranslations('Planning.schedule');
  const errors = useTranslations('Admin.errors');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const weekdays = useWeekdays();
  const { weekStartsOn } = useWorkspace().institution;
  const { template, board } = editor;
  const [slot, setSlot] = useState(props.slot);
  const [subjectId, setSubjectId] = useState(entry?.subjectId ?? '');
  const [roomId, setRoomId] = useState(entry ? entry.roomId : timetable.homeRoomId);
  const [missing, setMissing] = useState(false);

  const period = periodAt(template, slot);
  const course = timetable.subjects.find((item) => item.subject.id === subjectId);
  // A lesson keeps the teacher it has until another subject is chosen.
  const kept = entry && entry.subjectId === subjectId ? entry.teacherId : undefined;
  const teacherId = kept !== undefined ? kept : (course?.teacher?.id ?? null);
  const assigned = course?.teacher?.id ?? null;
  const busy = period ? editor.taken('teacher', teacherId, slot, period) : null;
  const other = board.entries.find((item) => isAt(item, slot) && item.id !== entry?.id);
  const lessonPeriods = (weekday: Weekday) =>
    template.days
      .find((day) => day.weekdays.includes(weekday))
      ?.periods.filter((item) => item.kind === 'lesson') ?? [];

  const section = reference.sections.find((item) => item.id === timetable.section.id);
  const rooms = reference.rooms.filter(
    (room) =>
      room.id === roomId || (room.status === 'active' && room.campusId === section?.campusId),
  );

  const save = (lesson: NewLesson) => {
    onSave(slot, lesson);
    onClose();
  };

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      size="wide"
      title={entry ? t('editLesson') : t('addLesson')}
      description={
        period
          ? `${weekdays[slot.weekday]}, ${localized(period.name)}, ${dates.hours(period.startsAt, period.endsAt)}`
          : weekdays[slot.weekday]
      }
      closeLabel={common('close')}
      footer={
        <>
          {entry ? (
            <Button
              variant="ghost"
              className="mr-auto text-danger"
              onClick={() => {
                onRemove(entry);
                onClose();
              }}
            >
              <Trash2 aria-hidden />
              {t('remove')}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            {common('cancel')}
          </Button>
          <Button
            onClick={() => {
              if (!subjectId) setMissing(true);
              else save({ subjectId, teacherId, roomId });
            }}
          >
            {entry ? t('apply') : t('add')}
          </Button>
        </>
      }
    >
      <div className="grid content-start gap-5 px-5 pt-1 pb-8 sm:px-6">
        {entry || !open ? null : (
          <Suggestions
            timetable={timetable}
            editor={editor}
            slot={slot}
            lookup={lookup}
            onPick={save}
          />
        )}
        <Field
          label={t('subject')}
          required
          error={missing && !subjectId ? errors('required') : undefined}
        >
          <Select
            value={subjectId}
            placeholder={common('choose')}
            onValueChange={setSubjectId}
            options={[
              ...timetable.subjects.map((item) => {
                const placed = board.entries.filter(
                  (row) => row.subjectId === item.subject.id,
                ).length;
                return {
                  value: item.subject.id,
                  label: localized(item.subject.name),
                  detail: t('placed', {
                    placed: format.number(placed),
                    required: format.number(item.requiredPeriods),
                  }),
                };
              }),
              // A subject that has left the plan stays readable until it is replaced.
              ...(entry && !timetable.subjects.some((item) => item.subject.id === entry.subjectId)
                ? [{ value: entry.subjectId, label: lookup.name(entry.subjectId) }]
                : []),
            ]}
          />
        </Field>
        {subjectId ? (
          <div className="grid gap-2">
            <p className="text-label font-semibold">{t('teacher')}</p>
            <p>
              {teacherId
                ? lookup.name(teacherId) ||
                  (course?.teacher ? localized(course.teacher.name) : words('noTeacher'))
                : words('noTeacher')}
            </p>
            {kept !== undefined && assigned && kept !== assigned ? (
              <Button
                variant="secondary"
                size="sm"
                className="justify-self-start"
                onClick={() => save({ subjectId, teacherId: assigned, roomId })}
              >
                {t('useAssigned', { teacher: localized(course!.teacher!.name) })}
              </Button>
            ) : null}
            <p className="text-caption text-ink-muted">{t('teacherHint')}</p>
            {busy ? (
              <Alert
                tone={busy === 'blocked' ? 'danger' : 'warning'}
                title={t(busy === 'blocked' ? 'teacherBusy' : 'teacherAvoids')}
              />
            ) : null}
          </div>
        ) : null}
        <Field label={t('room')} hint={t('roomHint')}>
          <Select
            value={roomId ?? noRoom}
            onValueChange={(value) => setRoomId(value === noRoom ? null : value)}
            options={[
              { value: noRoom, label: words('noRoom') },
              ...rooms.map((room) => {
                const taken = period ? editor.taken('room', room.id, slot, period) : null;
                return {
                  value: room.id,
                  label: localized(room.name),
                  detail: taken
                    ? t(taken === 'blocked' ? 'roomBusy' : 'roomReserved')
                    : room.id === timetable.homeRoomId
                      ? t('ownRoom')
                      : t('seats', { count: format.number(room.capacity ?? 0) }),
                };
              }),
            ]}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('day')}>
            <Select
              value={String(slot.weekday)}
              onValueChange={(value) => {
                const weekday = Number(value) as Weekday;
                const periods = lessonPeriods(weekday);
                setSlot({
                  weekday,
                  periodId:
                    periods.find((item) => item.number === period?.number)?.id ??
                    periods[0]?.id ??
                    slot.periodId,
                });
              }}
              options={boardDays(template, weekStartsOn).map((weekday) => ({
                value: String(weekday),
                label: weekdays[weekday]!,
              }))}
            />
          </Field>
          <Field label={t('period')}>
            <Select
              value={slot.periodId}
              onValueChange={(periodId) => setSlot({ ...slot, periodId })}
              options={lessonPeriods(slot.weekday).map((item) => ({
                value: item.id,
                label: localized(item.name),
                detail: dates.hours(item.startsAt, item.endsAt),
              }))}
            />
          </Field>
        </div>
        {other ? (
          <Alert
            tone="info"
            title={t(entry ? 'willSwap' : 'willReplace', {
              subject: lookup.name(other.subjectId),
            })}
          />
        ) : null}
      </div>
    </Drawer>
  );
}

/** Lessons that pass every rule at this place. The API works them out, in a fixed order. */
function Suggestions({
  timetable,
  editor,
  slot,
  lookup,
  onPick,
}: {
  timetable: Timetable;
  editor: Editor;
  slot: Slot;
  lookup: Lookup;
  onPick: (lesson: NewLesson) => void;
}) {
  const t = useTranslations('Planning.builder');
  const keys = useQueryKeys();
  const { board } = editor;
  const query = useQuery({
    queryKey: keys.admin.planning.suggestions(timetable.id, JSON.stringify(board), slotKey(slot)),
    queryFn: ({ signal }) =>
      timetablesService.suggest(
        {
          timetableId: timetable.id,
          templateId: board.templateId,
          entries: [...board.entries],
          slot: slot as { weekday: Weekday; periodId: string },
        },
        signal,
      ),
    gcTime: 0,
  });
  const found = (query.data ?? []).slice(0, 4);
  return (
    <section aria-labelledby="fits" className="rounded-control bg-canvas p-3.5">
      <h3 id="fits" className="flex items-center gap-2 text-label font-semibold">
        <WandSparkles className="size-4.5 text-primary" aria-hidden />
        {t('fits')}
      </h3>
      <p className="text-caption text-ink-muted">{t('fitsHint')}</p>
      <div aria-live="polite">
        {query.isPending ? (
          <p className="mt-2 text-label text-ink-secondary">{t('looking')}</p>
        ) : query.isError ? (
          <p className="mt-2 text-label text-danger">{t('fitsFailed')}</p>
        ) : found.length === 0 ? (
          <p className="mt-2 text-label text-ink-secondary">{t('fitsNone')}</p>
        ) : (
          <ul className="mt-2.5 grid gap-2">
            {found.map((item) => (
              <li key={`${item.subjectId} ${item.teacherId}`}>
                <button
                  type="button"
                  onClick={() =>
                    onPick({
                      subjectId: item.subjectId,
                      teacherId: item.teacherId,
                      roomId: item.roomId,
                    })
                  }
                  className="flex min-h-12 w-full items-center justify-between gap-3 rounded-control border border-line bg-surface px-3 py-2 text-left transition-colors hover:border-primary hover:bg-primary-soft"
                >
                  <span className="min-w-0">
                    <span className="block text-label font-semibold">
                      {lookup.name(item.subjectId)}
                    </span>
                    <span className="block text-caption text-ink-secondary">
                      {lookup.name(item.teacherId)}
                    </span>
                  </span>
                  <span className="shrink-0 text-caption text-ink-secondary">
                    {t('stillNeeded', { count: item.remaining })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
