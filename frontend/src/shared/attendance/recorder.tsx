'use client';

import { CheckCheck, ClipboardCheck, SearchX, Undo2, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';
import type { AttendanceRegister, AttendanceStatus } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SearchInput } from '@/design-system/components/input';
import { ConfirmDialog, Dialog } from '@/design-system/components/overlay';
import { Alert, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useErrorText } from '@/shared/forms/use-error-text';
import { useMoment } from '@/shared/records/use-moment';
import { countMarks, markProblems, withStatus, type Marks } from './marks';
import { Roll } from './roll';
import { RecorderRow } from './recorder-row';
import { allStatuses, markable, statusLooks } from './status';
import { useRecorder, type Recorder } from './use-recorder';
import { useRegisterWords } from './use-register-words';

/** Taking attendance: mark, look it over, submit. Nobody is ever marked without being told so. */
export function RegisterRecorder({ register }: { register: AttendanceRegister }) {
  const t = useTranslations('Teaching.register');
  const status = useTranslations('Teaching.status');
  const common = useTranslations('Common');
  const admin = useTranslations('Admin.common');
  const format = useFormat();
  const recorder = useRecorder(register);
  const { base, marks, setStatus, setDetail } = recorder;
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AttendanceStatus | 'all'>('all');
  const [reviewing, setReviewing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [before, setBefore] = useState<Marks | null>(null);
  const list = useRef<HTMLUListElement>(null);

  const counts = countMarks(marks);
  const total = base.entries.length;
  const term = search.trim().toLowerCase();
  const rows = base.entries.filter(
    ({ student }) =>
      (filter === 'all' || marks[student.id]?.status === filter) &&
      (!term ||
        String(student.roll ?? '') === term ||
        [student.name.en, student.name.bn, student.institutionalId].some((text) =>
          text.toLowerCase().includes(term),
        )),
  );
  const problems = new Map(
    base.entries.flatMap(({ student }) => {
      const found = {
        ...recorder.refused.get(student.id),
        ...markProblems(marks[student.id]!, base),
      };
      return Object.keys(found).length > 0 ? [[student.id, found] as const] : [];
    }),
  );

  const onStatus = useCallback(
    (id: string, next: AttendanceStatus) => {
      setBefore(null);
      setStatus(id, next);
    },
    [setStatus],
  );

  const show = (next: AttendanceStatus | 'all') => {
    setSearch('');
    setFilter(next);
    setReviewing(false);
    // After the dialog has closed and given the focus back.
    setTimeout(
      () =>
        list.current
          ?.querySelector<HTMLElement>('[data-status]')
          ?.focus({ focusVisible: true } as FocusOptions),
      350,
    );
  };

  if (total === 0) {
    return (
      <Card>
        <StateMessage icon={UsersRound} title={t('noStudents')} description={t('noStudentsBody')} />
      </Card>
    );
  }
  return (
    <>
      <Notices recorder={recorder} />
      <Card aria-label={t('roster')}>
        <div className="grid gap-3 border-b border-line px-4 py-3.5 md:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={search}
              onValueChange={setSearch}
              label={t('search')}
              placeholder={t('search')}
              clearLabel={admin('clearSearch')}
              className="min-w-52 flex-1 lg:max-w-xs"
            />
            {before ? (
              <Button
                variant="secondary"
                className="max-sm:w-full"
                onClick={() => {
                  recorder.replace(before);
                  setBefore(null);
                }}
              >
                <Undo2 aria-hidden />
                {t('undoAll')}
              </Button>
            ) : (
              <Button
                variant="secondary"
                className="max-sm:w-full"
                disabled={counts.unmarked === 0}
                onClick={() => {
                  setBefore(marks);
                  recorder.replace(
                    Object.fromEntries(
                      Object.entries(marks).map(([id, value]) => [
                        id,
                        value.status === 'unmarked' ? withStatus(value, 'present') : value,
                      ]),
                    ),
                  );
                }}
              >
                <CheckCheck aria-hidden />
                {t('markRest', { count: counts.unmarked })}
              </Button>
            )}
          </div>
          <div
            role="group"
            aria-label={t('show')}
            className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5 md:mx-0 md:px-0"
          >
            {(['all', ...allStatuses] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 text-label font-semibold text-ink-secondary transition-colors hover:border-primary-line hover:text-ink aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary md:h-9"
              >
                {value === 'all' ? t('all') : status(value)}
                <span className="tabular-nums">
                  {format.number(value === 'all' ? total : counts[value])}
                </span>
              </button>
            ))}
          </div>
          <p className="text-caption text-ink-muted max-lg:hidden">{t('keys')}</p>
        </div>
        {rows.length === 0 ? (
          <StateMessage
            icon={SearchX}
            title={filter === 'unmarked' && !term ? t('allMarked') : admin('noMatch')}
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
              >
                {t('showAll')}
              </Button>
            }
          />
        ) : (
          <ul ref={list} className="divide-y divide-line">
            {rows.map((entry) => (
              <RecorderRow
                key={entry.student.id}
                entry={entry}
                value={marks[entry.student.id]!}
                errors={problems.get(entry.student.id) ?? none}
                trackEarlyExit={base.policy.trackEarlyExit}
                onStatus={onStatus}
                onDetail={setDetail}
              />
            ))}
          </ul>
        )}
      </Card>

      {/* Within reach of the thumb: above the menu of a phone, at the foot of the screen elsewhere. */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 mt-4 border-y border-line bg-surface px-4 py-3 shadow-float md:bottom-4 md:mx-0 md:rounded-card md:border md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <p aria-live="polite" className="font-semibold tabular-nums">
              {t('marked', {
                marked: format.number(total - counts.unmarked),
                total: format.number(total),
              })}
            </p>
            <p className="flex flex-wrap gap-x-3 text-caption text-ink-secondary">
              {markable.map((value) => {
                const Icon = statusLooks[value].icon;
                return (
                  <span key={value} className="inline-flex items-center gap-1 tabular-nums">
                    <Icon className="size-3.5" aria-hidden />
                    {format.number(counts[value])}
                    <span className="max-sm:sr-only">{status(value)}</span>
                  </span>
                );
              })}
            </p>
          </div>
          <div className="flex gap-2 max-sm:w-full">
            {recorder.dirty ? (
              <Button variant="ghost" onClick={() => setDiscarding(true)}>
                {admin('discard')}
              </Button>
            ) : null}
            <Button
              variant="secondary"
              disabled={!recorder.dirty || recorder.newer || problems.size > 0}
              loading={recorder.draft.isPending}
              onClick={() =>
                recorder.draft.mutate(marks, { onSuccess: () => toast.success(t('draftSaved')) })
              }
              className="max-sm:hidden"
            >
              {t('saveDraft')}
            </Button>
            {base.maySubmit ? (
              <Button
                size="lg"
                className="max-sm:flex-1"
                disabled={recorder.newer}
                onClick={() => setReviewing(true)}
              >
                <ClipboardCheck aria-hidden />
                {t('review')}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <ReviewDialog
        open={reviewing}
        onOpenChange={(open) => {
          if (!recorder.submission.isPending) setReviewing(open);
        }}
        recorder={recorder}
        wrong={problems.size}
        onShow={show}
      />
      <ConfirmDialog
        open={discarding}
        onOpenChange={setDiscarding}
        title={t('discardTitle')}
        description={t('discardBody')}
        confirmLabel={admin('discard')}
        cancelLabel={common('cancel')}
        tone="danger"
        onConfirm={() => {
          recorder.discard();
          setBefore(null);
          setDiscarding(false);
        }}
      />
    </>
  );
}

const none = {};

/** Work that was found again, work of somebody else, and what the API refused. */
function Notices({ recorder }: { recorder: Recorder }) {
  const t = useTranslations('Teaching.register');
  const admin = useTranslations('Admin.common');
  const problems = useTranslations('Problems');
  const words = useErrorText('Teaching.errors');
  const moment = useMoment();
  const { found, problem, newer, base } = recorder;
  const latest = (
    <Button
      variant="secondary"
      size="sm"
      className="mt-2"
      onClick={() => void recorder.takeNewer().catch(() => undefined)}
    >
      {admin('loadLatest')}
    </Button>
  );
  const state = problem?.fields.session;
  return (
    <div className="grid gap-3 not-empty:mb-4">
      {base.blocked ? <Alert tone="warning" title={words(base.blocked)} /> : null}
      {newer ? (
        <Alert live tone="warning" title={t('newer')}>
          <p>{t('newerBody')}</p>
          {latest}
        </Alert>
      ) : problem ? (
        <Alert live tone="danger" title={state ? words(state) : problems(problem.code)}>
          {problem.code === 'record_locked' ? (
            latest
          ) : problem.code === 'network_error' || problem.code === 'server_error' ? (
            <p>{t('nothingLost')}</p>
          ) : null}
        </Alert>
      ) : null}
      {found ? (
        <Alert
          live
          tone={found.kind === 'restored' ? 'info' : 'warning'}
          title={t(found.kind, { at: moment(new Date(found.at).toISOString()) })}
        >
          <Button
            variant="secondary"
            size="sm"
            className="mt-2"
            onClick={() => {
              if (found.kind === 'restored') recorder.discard();
              else recorder.dismissFound();
            }}
          >
            {found.kind === 'restored' ? t('startAgain') : t('understood')}
          </Button>
        </Alert>
      ) : null}
    </div>
  );
}

/** The last look before it is official: the numbers, everyone who is not simply present, and gaps. */
function ReviewDialog({
  open,
  onOpenChange,
  recorder,
  wrong,
  onShow,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recorder: Recorder;
  /** Students with something that has to be corrected first. */
  wrong: number;
  onShow: (status: AttendanceStatus | 'all') => void;
}) {
  const t = useTranslations('Teaching.register');
  const status = useTranslations('Teaching.status');
  const common = useTranslations('Common');
  const problems = useTranslations('Problems');
  const errors = useErrorText('Teaching.errors');
  const localized = useLocalized();
  const format = useFormat();
  const words = useRegisterWords();
  const { base, marks, submission } = recorder;
  const counts = countMarks(marks);
  const others = base.entries.filter(({ student }) => {
    const mark = marks[student.id]!;
    return mark.status !== 'unmarked' && (mark.status !== 'present' || mark.leftAt || mark.note);
  });
  const problem = submission.error ? recorder.problem : null;
  const state = problem?.fields.session;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('reviewTitle')}
      description={`${words.title(base)}. ${words.when(base)}`}
      closeLabel={common('close')}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={submission.isPending}
            onClick={() => onOpenChange(false)}
          >
            {t('goBack')}
          </Button>
          <Button
            size="lg"
            loading={submission.isPending}
            disabled={counts.unmarked > 0 || wrong > 0 || recorder.newer}
            onClick={() =>
              submission.mutate(marks, {
                onSuccess: () => {
                  onOpenChange(false);
                  toast.success(t('submittedNow'));
                },
              })
            }
          >
            {problem ? t('submitAgain') : t('submit')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {problem ? (
          <Alert live tone="danger" title={state ? errors(state) : problems(problem.code)}>
            <p>{t('nothingLost')}</p>
          </Alert>
        ) : null}
        {counts.unmarked > 0 ? (
          <Alert tone="warning" title={t('stillUnmarked', { count: counts.unmarked })}>
            <p>{t('stillUnmarkedBody')}</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={() => onShow('unmarked')}
            >
              {t('showUnmarked')}
            </Button>
          </Alert>
        ) : null}
        {wrong > 0 ? (
          <Alert tone="warning" title={t('wrong', { count: wrong })}>
            <Button variant="secondary" size="sm" className="mt-2" onClick={() => onShow('all')}>
              {t('showAll')}
            </Button>
          </Alert>
        ) : null}
        <dl className="grid grid-cols-4 gap-2 text-center">
          {markable.map((value) => (
            <div key={value} className="rounded-control bg-canvas px-1 py-2.5">
              <dd className="text-heading font-semibold tabular-nums">
                {format.number(counts[value])}
              </dd>
              <dt className="text-caption text-ink-secondary">{status(value)}</dt>
            </div>
          ))}
        </dl>
        {others.length > 0 ? (
          <div>
            <h3 className="mb-1 font-semibold">{t('notPresent')}</h3>
            <ul className="divide-y divide-line">
              {others.map(({ student }) => (
                <li key={student.id} className="flex flex-wrap justify-between gap-x-4 py-2">
                  <span className="min-w-0 font-medium">
                    <Roll roll={student.roll} className="mr-2" />
                    {localized(student.name)}
                  </span>
                  <span
                    className={cn(
                      'text-label text-ink-secondary',
                      marks[student.id]!.status === 'absent' && 'font-semibold text-danger',
                    )}
                  >
                    {words.value(marks[student.id]!)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : counts.unmarked === 0 ? (
          <p className="text-ink-secondary">{t('everyonePresent')}</p>
        ) : null}
        <p className="text-label text-ink-secondary">{t('afterwards')}</p>
      </div>
    </Dialog>
  );
}
