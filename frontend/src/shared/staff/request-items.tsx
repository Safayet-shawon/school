'use client';

import { ArrowRight, Check, Undo2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { myStaffService, staffService } from '@/api/services/staff';
import type { StaffCorrection, StaffDayResult, StaffLeave } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { useMoment } from '@/shared/records/use-moment';
import { DayBadge, RequestBadge } from './badges';
import { PersonLine, StaffStep, useClock, useHours } from './parts';

/** Who asked, who decided and why. The same lines for a correction and for leave. */
function RequestFrame({
  row,
  title,
  mine,
  children,
  actions,
}: {
  row: StaffCorrection | StaffLeave;
  title: string;
  mine?: boolean;
  children: ReactNode;
  actions: ReactNode;
}) {
  const t = useTranslations('Hr.request');
  const localized = useLocalized();
  const moment = useMoment();
  return (
    <li className="grid gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div>
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{title}</h2>
          <RequestBadge status={row.status} />
        </div>
        {mine ? null : <PersonLine person={row.employee} />}
      </div>
      <div className="min-w-0">
        {children}
        <p className="mt-2 wrap-anywhere">{row.reason}</p>
        <p className="mt-1 text-label text-ink-secondary">
          {t('askedBy', { name: localized(row.requestedBy), when: moment(row.requestedAt) })}
        </p>
        {row.decidedBy && row.decidedAt ? (
          <p className="text-label wrap-anywhere text-ink-secondary">
            {t(row.status === 'cancelled' ? 'cancelledBy' : 'decidedBy', {
              name: localized(row.decidedBy),
              when: moment(row.decidedAt),
            })}
            {row.decisionNote ? ` · ${row.decisionNote}` : ''}
          </p>
        ) : null}
        {/* The own request waits for somebody else, and the page says so instead of hiding it. */}
        {!mine && row.own && row.status === 'pending' ? (
          <p className="mt-2 text-label font-semibold">{t('own')}</p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2 empty:hidden">{actions}</div>
      </div>
    </li>
  );
}

function Decide({
  row,
  about,
  approveBody,
  send,
}: {
  row: StaffCorrection | StaffLeave;
  about: string;
  approveBody: string;
  send: (body: Parameters<typeof staffService.decideLeave>[1]) => Promise<unknown>;
}) {
  const t = useTranslations('Hr.request');
  if (!row.may.decide) return null;
  const step = (decision: 'approved' | 'rejected') => (note: string, submissionKey: string) =>
    send({ version: row.version, submissionKey, decision, note });
  return (
    <>
      <StaffStep
        label={t('approve')}
        about={about}
        icon={<Check aria-hidden />}
        title={t('approveTitle', { name: about })}
        description={approveBody}
        reason="optional"
        facts={[row.id, row.version, 'approved']}
        send={step('approved')}
        done={t('approved')}
      />
      <StaffStep
        label={t('reject')}
        about={about}
        icon={<X aria-hidden />}
        variant="secondary"
        tone="danger"
        title={t('rejectTitle', { name: about })}
        description={t('rejectBody')}
        reason="required"
        facts={[row.id, row.version, 'rejected']}
        send={step('rejected')}
        done={t('rejected')}
      />
    </>
  );
}

function TakeBack({
  row,
  about,
  send,
}: {
  row: StaffCorrection | StaffLeave;
  about: string;
  send: (body: Parameters<typeof myStaffService.cancelLeave>[1]) => Promise<unknown>;
}) {
  const t = useTranslations('Hr.request');
  if (!row.may.cancel) return null;
  return (
    <StaffStep
      label={t('takeBack')}
      about={about}
      icon={<Undo2 aria-hidden />}
      variant="secondary"
      title={t('takeBackTitle')}
      description={t('takeBackBody')}
      reason="optional"
      facts={[row.id, row.version, 'cancelled']}
      send={(reason, submissionKey) => send({ version: row.version, submissionKey, reason })}
      done={t('takenBack')}
    />
  );
}

function DayResult({ label, result }: { label: string; result: StaffDayResult }) {
  const clock = useClock();
  const hours = useHours();
  return (
    <div className="min-w-0 rounded-control bg-canvas p-3">
      <p className="text-label text-ink-secondary">{label}</p>
      <DayBadge status={result.status} />
      <p className="mt-1 text-label tabular-nums">
        {clock(result.firstIn)} – {clock(result.lastOut)}
      </p>
      <p className="text-label text-ink-secondary">{hours(result.workedMinutes)}</p>
    </div>
  );
}

/** A day before and after, and exactly which punches make the difference. */
export function CorrectionItem({
  row,
  mine,
  onDone,
}: {
  row: StaffCorrection;
  mine?: boolean;
  onDone?: () => unknown;
}) {
  const t = useTranslations('Hr.correction');
  const dates = useDates();
  const localized = useLocalized();
  const clock = useClock();
  const after = async <T,>(result: Promise<T>) => {
    const value = await result;
    void onDone?.();
    return value;
  };
  const date = dates.date(row.date);
  return (
    <RequestFrame
      row={row}
      mine={mine}
      title={t('ofDay', { date })}
      actions={
        <>
          <Decide
            row={row}
            about={`${localized(row.employee.name)}, ${date}`}
            approveBody={t('approveBody')}
            send={(body) => staffService.decideCorrection(row.id, body)}
          />
          {mine ? (
            <TakeBack
              row={row}
              about={date}
              send={(body) => after(myStaffService.cancelCorrection(row.id, body))}
            />
          ) : null}
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 large-text:grid-cols-1">
        <DayResult label={t('before')} result={row.before} />
        <ArrowRight className="size-4 text-ink-muted" aria-hidden />
        <DayResult label={t('after')} result={row.after} />
      </div>
      <ul className="mt-2 list-disc pl-5 text-label">
        {row.additions.map((added, index) => (
          <li key={index}>
            {t(added.nextDay ? 'addedNextDay' : 'added', {
              direction: t(added.direction),
              time: dates.clock(added.time),
            })}
          </li>
        ))}
        {row.ignored.map((punch) => (
          <li key={punch.id}>
            {t('leftOut', { direction: t(punch.direction), time: clock(punch.at) })}
          </li>
        ))}
      </ul>
    </RequestFrame>
  );
}

export function LeaveItem({
  row,
  mine,
  onDone,
}: {
  row: StaffLeave;
  mine?: boolean;
  onDone?: () => unknown;
}) {
  const t = useTranslations('Hr.leave');
  const localized = useLocalized();
  const dates = useDates();
  const format = useFormat();
  const range = dates.range(row.from, row.to);
  const left = row.balance?.remainingDays;
  return (
    <RequestFrame
      row={row}
      mine={mine}
      title={localized(row.type.name)}
      actions={
        <>
          <Decide
            row={row}
            about={`${localized(row.employee.name)}, ${range}`}
            approveBody={t('approveBody', { count: row.days })}
            send={(body) => staffService.decideLeave(row.id, body)}
          />
          {mine ? (
            <TakeBack
              row={row}
              about={range}
              send={(body) =>
                myStaffService.cancelLeave(row.id, body).then((result) => {
                  void onDone?.();
                  return result;
                })
              }
            />
          ) : null}
        </>
      }
    >
      <p className="font-semibold">{range}</p>
      <p className="text-label text-ink-secondary">
        {[
          t('dutyDays', { count: row.days }),
          t(row.paid ? 'paid' : 'unpaid'),
          left === null || left === undefined
            ? null
            : t('left', { days: format.number(left), type: localized(row.type.name) }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </RequestFrame>
  );
}
