'use client';

import { Globe, Printer, Save, UserMinus, Wand2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { examinationService } from '@/api/services/examinations';
import type {
  ExamScheduleItem,
  ExamSummary,
  Seat,
  SeatingPlan,
  SeatingRequest,
  SeatingRoom,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Checkbox } from '@/design-system/components/choice';
import { Disclosure } from '@/design-system/components/collapsible';
import { Field } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { toast } from '@/design-system/components/toast';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useExamSchedule, useSeating, useExamKeys } from '@/shared/examinations/queries';
import { SessionLine } from '@/shared/examinations/schedule-items';
import { StepButton } from '@/shared/examinations/step-button';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { choose, ExamChoice } from './exam-choice';
import { SeatGrid, type SeatPerson } from './seat-grid';
import { SeatingPrint } from './seating-print';

export function SeatingPage() {
  const t = useTranslations('Examinations.seating');
  return (
    <>
      <div className="print:hidden">
        <PageHeader title={t('title')} description={t('about')} />
      </div>
      <ExamChoice more={(exam) => <SessionChoice exam={exam} />}>
        {(exam, today) => <Session exam={exam} today={today} />}
      </ExamChoice>
    </>
  );
}

/** The sittings of one examination that are published, and the one the address asks for. */
function useSessions(exam: ExamSummary) {
  const asked = useSearchParams().get('sessionId');
  const query = useExamSchedule({ from: exam.startsOn, to: exam.endsOn, examId: exam.id });
  const sessions = (query.data ?? []).filter((item) => item.published && item.exam.id === exam.id);
  return {
    query,
    sessions,
    session: sessions.find((item) => item.sessionId === asked) ?? sessions[0],
  };
}

function SessionChoice({ exam }: { exam: ExamSummary }) {
  const t = useTranslations('Examinations.seating');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const { sessions, session } = useSessions(exam);
  const label = (item: ExamScheduleItem) =>
    `${dates.date(item.date)}: ${localized(item.subject.name)}, ${localized(item.class.name)}`;
  return (
    <Field label={t('session')}>
      <Select
        value={session?.sessionId ?? ''}
        placeholder={common('choose')}
        onValueChange={(id) => choose('sessionId', id)}
        options={sessions.map((item) => ({ value: item.sessionId, label: label(item) }))}
      />
    </Field>
  );
}

function Session({ exam, today }: { exam: ExamSummary; today: string }) {
  const t = useTranslations('Examinations.seating');
  const common = useTranslations('Common');
  const { query, session } = useSessions(exam);
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={5} label={common('loading')} />
        </Card>
      }
    >
      {() =>
        session ? (
          <Plan
            key={session.sessionId}
            examId={exam.id}
            sessionId={session.sessionId}
            today={today}
          />
        ) : (
          <Alert tone="info" title={t('noSession')} />
        )
      }
    </QueryView>
  );
}

function Plan({ examId, sessionId, today }: { examId: string; sessionId: string; today: string }) {
  const common = useTranslations('Common');
  const query = useSeating(examId, sessionId);
  const [printing, setPrinting] = useState(false);
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={8} label={common('loading')} />
        </Card>
      }
    >
      {(plan) =>
        printing ? (
          <SeatingPrint plan={plan} today={today} onClose={() => setPrinting(false)} />
        ) : (
          <Editor key={plan.version} plan={plan} onPrint={() => setPrinting(true)} />
        )
      }
    </QueryView>
  );
}

/** Five to a row and as many rows as are needed is a start. It never goes beyond the room. */
const firstShape = (roomId: string, capacity: number, students: number): SeatingRoom => {
  const columns = Math.min(5, Math.max(1, capacity));
  const rows = Math.min(Math.floor(capacity / columns), Math.ceil(students / columns));
  return { roomId, columns, rows: Math.max(1, rows) };
};

function Editor({ plan, onPrint }: { plan: SeatingPlan; onPrint: () => void }) {
  const t = useTranslations('Examinations.seating');
  const keys = useExamKeys();
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const refusal = useRefusal('Examinations.errors');
  const examId = plan.exam.id;
  const { sessionId } = plan.session;
  // The rooms the schedule names are proposed. Others can be added.
  const [rooms, setRooms] = useState<SeatingRoom[]>(() =>
    plan.state === 'none'
      ? plan.session.rooms.flatMap(({ id }) => {
          const found = plan.choices.find(({ room }) => room.id === id);
          return found
            ? firstShape(
                id,
                found.capacity,
                Math.ceil(plan.students.length / plan.session.rooms.length),
              )
            : [];
        })
      : plan.rooms,
  );
  const [seats, setSeats] = useState<Seat[]>(plan.seats);
  const [order, setOrder] = useState<SeatingRequest['order']>('roll');
  const [picked, setPicked] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const edits = plan.may.edit;
  const dirty =
    touched && JSON.stringify([rooms, seats]) !== JSON.stringify([plan.rooms, plan.seats]);

  const suggest = useChange(() =>
    examinationService.suggestSeating(examId, sessionId, { rooms, order }),
  );
  const save = useChange(
    () =>
      examinationService.saveSeating(examId, sessionId, { version: plan.version, rooms, seats }),
    keys.seating(examId, sessionId),
  );
  const people = new Map<string, SeatPerson>(
    plan.students.map(({ student, section }) => [
      student.id,
      {
        id: student.id,
        name: localized(student.name),
        // The whole sitting is one class, so a seat only names the section.
        short: `${format.number(student.roll)} · ${localized(section.name).replace(`${localized(plan.session.class.name)}, `, '')}`,
      },
    ]),
  );
  const nameOf = (roomId: string) => {
    const found = plan.choices.find(({ room }) => room.id === roomId)?.room;
    const named = found ?? plan.session.rooms.find(({ id }) => id === roomId);
    return named ? localized(named.name) : roomId;
  };
  const seated = new Set(seats.map(({ studentId }) => studentId));
  const waiting = [...people.values()].filter(({ id }) => !seated.has(id));
  const change = (nextRooms: SeatingRoom[], nextSeats: Seat[]) => {
    setTouched(true);
    setRooms(nextRooms);
    // Nobody stays on a place that is gone.
    setSeats(
      nextSeats.filter((seat) =>
        nextRooms.some(
          (room) =>
            room.roomId === seat.roomId && seat.row <= room.rows && seat.column <= room.columns,
        ),
      ),
    );
  };
  const press = (roomId: string, row: number, column: number, there: string | null) => {
    if (!picked) {
      if (there) setPicked(there);
      return;
    }
    if (picked === there) {
      setPicked(null);
      return;
    }
    const from = seats.find((seat) => seat.studentId === picked);
    change(rooms, [
      ...seats.filter((seat) => seat.studentId !== picked && seat.studentId !== there),
      { studentId: picked, roomId, row, column },
      // Whoever sat there takes the other place, or waits for a new one.
      ...(there && from ? [{ ...from, studentId: there }] : []),
    ]);
    setPicked(there && !from ? there : null);
  };
  const chosen = (id: string) => rooms.some((row) => row.roomId === id);
  const roomRow = ({ room, capacity, busy }: SeatingPlan['choices'][number]) => {
    const own = rooms.find((row) => row.roomId === room.id);
    const name = localized(room.name);
    const setShape = (key: 'rows' | 'columns', value: number) => {
      if (!Number.isInteger(value) || value < 1 || value > (key === 'rows' ? 40 : 30)) {
        return;
      }
      change(
        rooms.map((row) => (row.roomId === room.id ? { ...row, [key]: value } : row)),
        seats,
      );
    };
    return (
      <li
        key={room.id}
        className={cn(
          'flex flex-wrap items-center justify-between gap-x-6 gap-y-2',
          own && 'px-4 py-2 md:px-6',
        )}
      >
        <Checkbox
          label={name}
          hint={busy ? t('busy') : t('capacity', { count: format.number(capacity) })}
          disabled={busy && !own}
          checked={Boolean(own)}
          onCheckedChange={(checked) =>
            change(
              checked
                ? [...rooms, firstShape(room.id, capacity, Math.max(waiting.length, 5))]
                : rooms.filter((row) => row.roomId !== room.id),
              seats,
            )
          }
        />
        {own ? (
          <span className="flex flex-wrap items-center gap-2 text-label">
            {(['rows', 'columns'] as const).map((key) => (
              <label key={key} className="flex items-center gap-2">
                {t(key)}
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={key === 'rows' ? 40 : 30}
                  aria-label={`${name}: ${t(key)}`}
                  defaultValue={own[key]}
                  className="w-20"
                  onChange={(event) => setShape(key, event.target.valueAsNumber)}
                />
              </label>
            ))}
          </span>
        ) : null}
      </li>
    );
  };
  const person = picked ? people.get(picked) : undefined;
  const failed = save.error ?? suggest.error;
  const problems = dirty ? [] : plan.problems;

  return (
    <div className="grid grid-cols-1 gap-4">
      {failed ? <Alert live tone="danger" title={refusal(failed) ?? ''} /> : null}
      <Card className="p-4 md:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <SessionLine item={plan.session} withExam={false} />
          <Badge
            tone={
              plan.state === 'published'
                ? 'success'
                : plan.state === 'changed'
                  ? 'warning'
                  : 'neutral'
            }
          >
            {t(`state.${plan.state}`)}
          </Badge>
        </div>
        <p className="mt-3 font-semibold" aria-live="polite">
          {t('seated', {
            done: format.number(people.size - waiting.length),
            all: format.number(people.size),
          })}
        </p>
        {problems.length > 0 ? (
          <ul className="mt-2 grid gap-1 text-label">
            {problems.map((problem, index) => (
              <li
                key={index}
                className={problem.severity === 'blocking' ? 'text-danger' : 'text-warning'}
              >
                {t(`problem.${problem.code}`, { count: problem.count })}
                {problem.roomId ? ` ${nameOf(problem.roomId)}.` : ''}
                {problem.studentId ? ` ${people.get(problem.studentId)?.name ?? ''}` : ''}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2 max-sm:[&>*]:w-full">
          {edits ? (
            <Button
              loading={save.isPending}
              disabled={!dirty}
              onClick={() => save.mutate(undefined, { onSuccess: () => toast.success(t('saved')) })}
            >
              <Save aria-hidden />
              {t('save')}
            </Button>
          ) : null}
          {plan.may.publish ? (
            <StepButton
              label={t('publish')}
              icon={Globe}
              variant={dirty ? 'secondary' : 'primary'}
              disabled={dirty}
              title={t('publishTitle')}
              description={t('publishBody')}
              reason={plan.versions.length > 0 ? 'required' : 'optional'}
              facts={['seating', examId, sessionId, plan.version]}
              done={t('published')}
              record={keys.seating(examId, sessionId)}
              send={(note, submissionKey) =>
                examinationService.publishSeating(examId, sessionId, {
                  version: plan.version,
                  submissionKey,
                  note,
                })
              }
            />
          ) : null}
          {plan.seats.length > 0 ? (
            <Button variant="secondary" disabled={dirty} onClick={onPrint}>
              <Printer aria-hidden />
              {t('print')}
            </Button>
          ) : null}
        </div>
      </Card>
      {edits ? (
        <Card>
          <CardHeader title={t('rooms')} description={t('roomsBody')} />
          <ul className="divide-y divide-line border-t border-line">
            {plan.choices.filter(({ room }) => chosen(room.id)).map(roomRow)}
          </ul>
          <div className="border-t border-line px-4 py-1 md:px-6">
            <Disclosure title={t('moreRooms')} defaultOpen={rooms.length === 0}>
              <ul className="grid pb-3 sm:grid-cols-2 xl:grid-cols-3">
                {plan.choices.filter(({ room }) => !chosen(room.id)).map(roomRow)}
              </ul>
            </Disclosure>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-4 md:px-6">
            <Segmented<SeatingRequest['order']>
              label={t('order')}
              value={order}
              onValueChange={setOrder}
              options={[
                { value: 'roll', label: t('orderBy.roll') },
                { value: 'mixed', label: t('orderBy.mixed') },
              ]}
            />
            <Button
              variant="secondary"
              disabled={rooms.length === 0}
              loading={suggest.isPending}
              onClick={() =>
                suggest.mutate(undefined, {
                  onSuccess: ({ seats: next, unassigned }) => {
                    setPicked(null);
                    change(rooms, next);
                    if (unassigned.length > 0) {
                      toast.error(t('notEnough', { count: unassigned.length }));
                    }
                  },
                })
              }
            >
              <Wand2 aria-hidden />
              {t('suggest')}
            </Button>
            <p className="text-label text-ink-secondary">{t(`orderHint.${order}`)}</p>
          </div>
        </Card>
      ) : null}
      {rooms.length > 0 ? (
        <Card>
          <CardHeader title={t('places')} description={edits ? t('placesBody') : undefined} />
          {edits ? (
            <div
              aria-live="polite"
              className="sticky top-0 z-10 flex min-h-14 flex-wrap items-center justify-between gap-2 border-y border-line bg-surface px-4 py-2 md:px-6"
            >
              <p>
                {person ? (
                  <>
                    <span className="font-semibold">{person.name}</span> ({person.short}):{' '}
                    {t('chooseSeat')}
                  </>
                ) : (
                  t('chooseStudent')
                )}
              </p>
              {picked ? (
                <span className="flex gap-2">
                  {seated.has(picked) ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        change(
                          rooms,
                          seats.filter((seat) => seat.studentId !== picked),
                        );
                        setPicked(null);
                      }}
                    >
                      <UserMinus aria-hidden />
                      {t('takeOut')}
                    </Button>
                  ) : null}
                  <Button size="sm" variant="ghost" onClick={() => setPicked(null)}>
                    {t('putDown')}
                  </Button>
                </span>
              ) : null}
            </div>
          ) : null}
          {waiting.length > 0 ? (
            <section className="border-b border-line px-4 py-4 md:px-6">
              <h3 className="font-semibold">{t('waiting', { count: waiting.length })}</h3>
              <ul className="mt-2 flex max-h-56 flex-wrap gap-2 overflow-y-auto">
                {waiting.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      disabled={!edits}
                      aria-pressed={picked === row.id}
                      onClick={() => setPicked(picked === row.id ? null : row.id)}
                      className="min-h-11 rounded-control border border-line-strong bg-surface px-3 text-left text-label enabled:hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white"
                    >
                      <span className="font-semibold">{row.name}</span> {row.short}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <div className="grid grid-cols-1 gap-6 px-4 py-5 md:px-6">
            {rooms.map((room) => {
              const own = seats.filter((seat) => seat.roomId === room.roomId);
              return (
                <section key={room.roomId}>
                  <h3 className="font-semibold">{nameOf(room.roomId)}</h3>
                  <p className="mb-2 text-label text-ink-secondary">
                    {t('inRoom', { count: own.length })} · {t('front')}
                  </p>
                  <SeatGrid
                    room={room}
                    name={nameOf(room.roomId)}
                    seats={own}
                    people={people}
                    picked={picked}
                    disabled={!edits}
                    onPress={(row, column, there) => press(room.roomId, row, column, there)}
                  />
                </section>
              );
            })}
          </div>
        </Card>
      ) : null}
      {plan.versions.length > 0 ? (
        <Card className="px-4 py-2 md:px-6">
          <Disclosure title={t('versions')}>
            <ol className="grid gap-3 pt-2 pb-4">
              {plan.versions.map((row) => (
                <li key={row.version}>
                  <p className="font-semibold">
                    {t('versionNumber', { number: format.number(row.version) })}
                  </p>
                  <p className="text-label text-ink-secondary">
                    {localized(row.by)}, {moment(row.publishedAt)} ·{' '}
                    {t('inRoom', { count: row.seats.length })} ·{' '}
                    {row.rooms.map(({ roomId }) => nameOf(roomId)).join(', ')}
                  </p>
                  {row.reason ? <p className="text-label">{row.reason}</p> : null}
                </li>
              ))}
            </ol>
          </Disclosure>
        </Card>
      ) : null}
      <LeaveGuard active={dirty && !save.isPending} onLeave={() => undefined} />
    </div>
  );
}
