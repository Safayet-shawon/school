'use client';

import {
  Ban,
  BookOpen,
  Check,
  FilePen,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Send,
  Undo2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { payrollService as service } from '@/api/services/staff';
import type { PayrollLine, PayrollRun } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Disclosure } from '@/design-system/components/collapsible';
import { Alert } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { BackLink, Figure, Figures } from '@/shared/finance/parts';
import { useMoney, useMonthName } from '@/shared/finance/use-money';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { PayrollBadge, SettlementBadge } from './badges';
import { HistoryList, LoadingCard, PersonLine, StaffStep, useHours } from './parts';
import { PayrollReview } from './payroll-review';
import { PayrollSteps } from './payroll-steps';
import { usePayrollRun, useStaffKeys } from './queries';

/** One payroll with every line, the way it came about, and the one step that is next. */
export function PayrollRunPage({
  runId,
  exportButton,
}: {
  runId: string;
  exportButton?: ReactNode;
}) {
  const t = useTranslations('Hr.payroll');
  const { workspace } = useWorkspace();
  const query = usePayrollRun(runId);
  return (
    <>
      <BackLink href={`/${workspace.slug}/payroll`}>{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard rows={10} />}>
        {(run) => <Run run={run} exportButton={exportButton} />}
      </QueryView>
    </>
  );
}

function Run({ run, exportButton }: { run: PayrollRun; exportButton?: ReactNode }) {
  const t = useTranslations('Hr.payroll');
  const localized = useLocalized();
  const money = useMoney();
  const monthName = useMonthName();
  const moment = useMoment();
  return (
    <div className="grid grid-cols-1 gap-4">
      <PageHeader
        title={t('ofMonth', { month: monthName(run.month) })}
        description={`${run.reference} · ${t('preparedBy', { name: localized(run.preparedBy) })}, ${moment(run.preparedAt)}`}
        action={
          <span className="flex flex-wrap items-center gap-2">
            <PayrollBadge status={run.status} />
            {run.settlement ? <SettlementBadge status={run.settlement} /> : null}
            {exportButton}
          </span>
        }
      />
      <Card className="p-4 empty:hidden md:px-6">
        <PayrollSteps run={run} />
      </Card>
      <NextStep run={run} />
      <Figures>
        <Figure label={t('gross')} value={money(run.grossMinor)} hint={t('grossHint')} />
        <Figure label={t('deductions')} value={money(run.deductionMinor)} />
        <Figure
          label={t('net')}
          value={money(run.netMinor)}
          hint={t('people', { count: run.employees })}
        />
        <Figure
          label={t('settled')}
          value={run.settlement ? money(run.settledMinor) : '—'}
          hint={t(run.settlement ? 'settledHint' : 'notApprovedYet')}
        />
      </Figures>
      <Lines run={run} />
      <Card>
        <CardHeader title={t('history')} />
        <div className="px-4 pb-5 md:px-6">
          <HistoryList lines={run.history} />
        </div>
      </Card>
    </div>
  );
}

/** What can be done now and by whom. When it waits for somebody else, it says for whom and why. */
function NextStep({ run }: { run: PayrollRun }) {
  const t = useTranslations('Hr.payroll');
  const monthName = useMonthName();
  const money = useMoney();
  const record = useStaffKeys().run(run.id);
  const month = monthName(run.month);
  const facts = (step: string) => [run.id, run.version, step];
  const command = (submissionKey: string) => ({ version: run.version, submissionKey });
  const blocking = run.lines.filter((line) => line.issues.some((issue) => issue.blocking)).length;
  const { may } = run;
  return (
    <Card className="grid gap-4 p-4 md:p-6">
      <div>
        <h2 className="text-heading font-semibold">{t(`now_${run.status}`)}</h2>
        <p className="text-ink-secondary">{t(`now_${run.status}_body`)}</p>
      </div>
      {run.outdated ? (
        <Alert tone="warning" title={t('outdated')}>
          {t('outdatedBody')}
        </Alert>
      ) : null}
      {!run.outdated && blocking > 0 && may.edit ? (
        <Alert tone="warning" title={t('blocked', { count: blocking })}>
          {t('blockedBody')}
        </Alert>
      ) : null}
      {run.waitsFor ? (
        <Alert tone="info" title={t(`waits_${run.waitsFor}`)}>
          {t('waitsBody')}
        </Alert>
      ) : null}
      {run.journalNumber ? (
        <p className="flex items-center gap-2 text-label text-ink-secondary">
          <BookOpen className="size-4" aria-hidden />
          {t('journal', { number: run.journalNumber, revision: run.revision })}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 empty:hidden max-sm:*:w-full">
        {may.submit ? (
          <StaffStep
            size="lg"
            label={t('submit')}
            icon={<Send aria-hidden />}
            title={t('submitTitle', { month })}
            description={t('submitBody', { amount: money(run.netMinor), count: run.employees })}
            facts={facts('submit')}
            send={(_, key) => service.submit(run.id, command(key))}
            record={record}
            done={t('submitted')}
          />
        ) : null}
        {may.decide ? (
          <>
            <StaffStep
              size="lg"
              label={t('approve')}
              icon={<Check aria-hidden />}
              title={t('approveTitle', { month })}
              description={t('approveBody', { amount: money(run.netMinor), count: run.employees })}
              reason="optional"
              facts={facts('approve')}
              send={(note, key) =>
                service.decide(run.id, { ...command(key), decision: 'approved', note })
              }
              record={record}
              done={t('approved')}
            />
            <StaffStep
              size="lg"
              variant="secondary"
              label={t('return')}
              icon={<RotateCcw aria-hidden />}
              title={t('returnTitle', { month })}
              description={t('returnBody')}
              reason="required"
              facts={facts('return')}
              send={(note, key) =>
                service.decide(run.id, { ...command(key), decision: 'returned', note })
              }
              record={record}
              done={t('returned')}
            />
          </>
        ) : null}
        {may.publish ? (
          <StaffStep
            size="lg"
            label={t('publish')}
            icon={<Megaphone aria-hidden />}
            title={t('publishTitle', { month })}
            description={t('publishBody', { count: run.employees })}
            facts={facts('publish')}
            send={(_, key) => service.publish(run.id, command(key))}
            record={record}
            done={t('published')}
          />
        ) : null}
        {may.edit ? (
          <StaffStep
            size="lg"
            variant={run.outdated ? 'primary' : 'secondary'}
            label={t('refresh')}
            icon={<RefreshCw aria-hidden />}
            title={t('refreshTitle')}
            description={t('refreshBody')}
            facts={facts('refresh')}
            send={(_, key) => service.refresh(run.id, command(key))}
            record={record}
            done={t('refreshed')}
          />
        ) : null}
        {may.cancel ? (
          <StaffStep
            size="lg"
            variant="ghost"
            tone="danger"
            label={t('cancel')}
            icon={<Ban aria-hidden />}
            title={t('cancelTitle', { month })}
            description={t('cancelBody')}
            reason="required"
            facts={facts('cancel')}
            send={(reason, key) => service.cancel(run.id, { ...command(key), reason })}
            record={record}
            done={t('cancelled')}
          />
        ) : null}
        {may.reverse ? (
          <StaffStep
            size="lg"
            variant="secondary"
            tone="danger"
            label={t('reverse')}
            icon={<Undo2 aria-hidden />}
            title={t('reverseTitle', { month })}
            description={t('reverseBody')}
            reason="required"
            facts={facts('reverse')}
            send={(reason, key) => service.reverse(run.id, { ...command(key), reason })}
            record={record}
            done={t('reversed')}
          />
        ) : null}
      </div>
    </Card>
  );
}

const needsLook = (line: PayrollLine) => line.issues.length > 0;

function Lines({ run }: { run: PayrollRun }) {
  const t = useTranslations('Hr.payroll');
  const [show, setShow] = useState<'all' | 'look'>('all');
  const look = run.lines.filter(needsLook);
  // What needs somebody stands first, whatever is shown.
  const rows = show === 'look' ? look : [...look, ...run.lines.filter((line) => !needsLook(line))];
  return (
    <Card>
      <CardHeader
        title={t('lines')}
        description={t('linesBody')}
        action={
          look.length > 0 ? (
            <Segmented
              label={t('lines')}
              value={show}
              onValueChange={setShow}
              options={[
                { value: 'all', label: t('all', { count: run.lines.length }) },
                { value: 'look', label: t('look', { count: look.length }) },
              ]}
            />
          ) : null
        }
      />
      <ul className="divide-y divide-line border-t border-line">
        {rows.map((line) => (
          <Line key={line.employee.id} run={run} line={line} />
        ))}
      </ul>
    </Card>
  );
}

function Line({ run, line }: { run: PayrollRun; line: PayrollLine }) {
  const t = useTranslations('Hr.payroll');
  const issues = useTranslations('Hr.payrollIssue');
  const localized = useLocalized();
  const money = useMoney();
  const { workspace } = useWorkspace();
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(false);
  const name = localized(line.employee.name);
  return (
    <li className="px-4 py-3.5 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <PersonLine person={line.employee} />
        <span className="text-right max-sm:w-full max-sm:text-left">
          <span className="block text-title leading-tight font-semibold tabular-nums">
            {money(line.netMinor)}
          </span>
          <span className="block text-label text-ink-secondary tabular-nums">
            {t('grossLess', {
              gross: money(line.grossMinor),
              deductions: money(line.deductionMinor),
            })}
          </span>
        </span>
      </div>
      {line.issues.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {line.issues.map((issue) => (
            <li key={issue.code}>
              <Badge tone={issue.blocking ? 'danger' : 'warning'} className="whitespace-normal">
                {issues(issue.code)}
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      <Disclosure
        title={
          <span>
            {t('breakdown')}
            <span className="sr-only">: {name}</span>
          </span>
        }
        triggerClassName="text-label"
        className="mt-1"
      >
        <Breakdown line={line} />
      </Disclosure>
      <div className="flex flex-wrap items-center gap-2 pt-1 empty:hidden">
        {run.may.edit && !line.own ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setRound((now) => now + 1);
              setOpen(true);
            }}
          >
            <FilePen aria-hidden />
            {t('review')}
            <span className="sr-only">: {name}</span>
          </Button>
        ) : null}
        {run.may.edit && line.own ? (
          <p className="text-label text-ink-secondary">{t('ownLine')}</p>
        ) : null}
        {run.status === 'published' ? (
          <Button asChild size="sm" variant="secondary">
            <Link href={`/${workspace.slug}/payroll/${run.id}/payslips/${line.employee.id}`}>
              {t('payslip')}
              <span className="sr-only">: {name}</span>
            </Link>
          </Button>
        ) : null}
      </div>
      {round > 0 ? (
        <PayrollReview key={round} run={run} line={line} open={open} onOpenChange={setOpen} />
      ) : null}
    </li>
  );
}

/** Every taka with its reason. Nothing is taken that does not stand here. */
function Breakdown({ line }: { line: PayrollLine }) {
  const t = useTranslations('Hr.payroll');
  const kinds = useTranslations('Hr.deduction');
  const localized = useLocalized();
  const money = useMoney();
  const format = useFormat();
  const hours = useHours();
  const { attendance } = line;
  const row = (key: string, name: ReactNode, amount: ReactNode, muted = false) => (
    <li key={key} className="flex items-baseline justify-between gap-4 py-2">
      <span className={muted ? 'min-w-0 text-ink-secondary' : 'min-w-0'}>{name}</span>
      <span className={`shrink-0 tabular-nums ${muted ? 'text-ink-muted' : 'font-semibold'}`}>
        {amount}
      </span>
    </li>
  );
  return (
    <div className="grid gap-x-8 gap-y-4 pt-1 pb-3 lg:grid-cols-2">
      <ul className="divide-y divide-line">
        {row('base', t('base'), money(line.baseMinor))}
        {line.allowances.map((item, index) =>
          row(`a${index}`, localized(item.name), money(item.amountMinor)),
        )}
        {line.adjustments.map((item, index) =>
          row(
            `j${index}`,
            <>
              {t(item.kind)}
              <span className="block text-label wrap-anywhere text-ink-secondary">
                {item.reason} · {localized(item.by)}
              </span>
            </>,
            money(item.kind === 'addition' ? item.amountMinor : -item.amountMinor),
          ),
        )}
        {line.withheld.map((item, index) =>
          row(`w${index}`, localized(item.name), money(-item.amountMinor)),
        )}
        {line.attendanceDeductions.map((item) =>
          row(
            item.kind,
            <>
              {kinds(item.kind)}
              <span className="block text-label text-ink-secondary">
                {t('formula', {
                  days: format.number(item.days),
                  base: money(item.baseMinor),
                  divisor: format.number(item.divisor),
                })}
              </span>
              <span className="block text-label wrap-anywhere text-ink-secondary">
                {t(item.decision)}
                {item.decidedBy ? ` · ${localized(item.decidedBy)}` : ''}
                {item.reason ? ` · ${item.reason}` : ''}
              </span>
            </>,
            money(-item.amountMinor),
            item.decision !== 'applied',
          ),
        )}
      </ul>
      <dl className="grid grid-cols-2 content-start gap-x-4 gap-y-2 text-label sm:grid-cols-3">
        {(
          [
            ['dutyDays', format.number(attendance.dutyDays)],
            ['presentDays', format.number(attendance.presentDays)],
            ['lateDays', format.number(attendance.lateDays)],
            ['absentDays', format.number(attendance.absentDays)],
            ['paidLeaveDays', format.number(attendance.paidLeaveDays)],
            ['unpaidLeaveDays', format.number(attendance.unpaidLeaveDays)],
            ['incompleteDays', format.number(attendance.incompleteDays)],
            ['notRecordedDays', format.number(attendance.notRecordedDays)],
            ['worked', hours(attendance.workedMinutes)],
          ] as const
        ).map(([key, value]) => (
          <div key={key}>
            <dt className="text-ink-secondary">{t(`days_${key}`)}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
