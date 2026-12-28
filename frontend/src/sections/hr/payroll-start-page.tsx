'use client';

import { ArrowRight, CalendarCheck2, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { payrollService as service } from '@/api/services/staff';
import type { PayrollCandidates } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Checkbox, RadioCards } from '@/design-system/components/choice';
import { Alert, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink } from '@/shared/finance/parts';
import { useMonthName } from '@/shared/finance/use-money';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard, PersonLine } from '@/shared/staff/parts';
import { useCandidates } from '@/shared/staff/queries';

/** The first step of a payroll: which month, and who. The amounts follow from what is written. */
export function PayrollStartPage() {
  const t = useTranslations('Hr.start');
  const [month, setMonth] = useState<string>();
  const query = useCandidates(month);
  return (
    <>
      <BackLink href="/hr/payroll">{t('back')}</BackLink>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView query={query} loading={<LoadingCard rows={8} />}>
        {(data) =>
          data.months.length === 0 ? (
            <Card>
              <StateMessage
                icon={CalendarCheck2}
                title={t('noMonth')}
                description={t('noMonthBody')}
              />
            </Card>
          ) : (
            <Choose key={data.month} data={data} onMonth={setMonth} />
          )
        }
      </QueryView>
    </>
  );
}

function Choose({ data, onMonth }: { data: PayrollCandidates; onMonth: (month: string) => void }) {
  const t = useTranslations('Hr.start');
  const why = useTranslations('Hr.notEligible');
  const localized = useLocalized();
  const monthName = useMonthName();
  const router = useRouter();
  const refusal = useRefusal('Hr.errors');
  const keyFor = useSubmissionKey();
  const ready = data.items.filter(({ reason }) => reason === null);
  const others = data.items.filter(({ reason }) => reason !== null);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const chosen = ready.filter(({ employee }) => !left.has(employee.id));
  const start = useChange(() => {
    const facts = { month: data.month, employeeIds: chosen.map(({ employee }) => employee.id) };
    return service.start({ ...facts, submissionKey: keyFor(facts) });
  });
  const problem = start.error ? refusal(start.error) : null;
  const toggle = (ids: readonly string[], on: boolean) =>
    setLeft((now) => {
      const next = new Set(now);
      for (const id of ids) {
        if (on) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  return (
    <div className="grid grid-cols-1 gap-4">
      <Card>
        <CardHeader title={t('month')} description={t('monthBody')} />
        <div className="px-4 pb-5 md:px-6">
          <RadioCards
            aria-label={t('month')}
            className="sm:grid-cols-3"
            value={data.month}
            onValueChange={onMonth}
            options={data.months.map((value) => ({ value, label: monthName(value) }))}
          />
        </div>
      </Card>
      <Card>
        <CardHeader
          title={t('people')}
          description={t('peopleBody', { chosen: chosen.length, all: ready.length })}
        />
        {ready.length === 0 ? (
          <StateMessage icon={Users} title={t('nobody')} description={t('nobodyBody')} />
        ) : (
          <>
            <div className="border-t border-line px-4 md:px-6">
              <Checkbox
                label={t('everybody')}
                checked={
                  chosen.length === ready.length
                    ? true
                    : chosen.length > 0
                      ? 'indeterminate'
                      : false
                }
                onCheckedChange={(on) =>
                  toggle(
                    ready.map(({ employee }) => employee.id),
                    on === true,
                  )
                }
              />
            </div>
            <ul className="grid border-t border-line px-4 md:grid-cols-2 md:gap-x-8 md:px-6">
              {ready.map(({ employee }) => (
                <li key={employee.id} className="border-b border-line">
                  <Checkbox
                    label={localized(employee.name)}
                    hint={[employee.employeeId, localized(employee.title)]
                      .filter(Boolean)
                      .join(' · ')}
                    checked={!left.has(employee.id)}
                    onCheckedChange={(on) => toggle([employee.id], on === true)}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="grid gap-3 px-4 py-4 md:px-6">
          {problem ? (
            <Alert live tone="danger" title={t('notStarted')}>
              {problem}
            </Alert>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-label text-ink-secondary">{t('nextBody')}</p>
            <Button
              size="lg"
              className="max-sm:w-full"
              disabled={chosen.length === 0}
              loading={start.isPending}
              onClick={() =>
                start.mutate(undefined, {
                  onSuccess: (run) => {
                    toast.success(t('started'));
                    router.push(`/hr/payroll/${run.id}`);
                  },
                })
              }
            >
              {t('start')}
              <ArrowRight aria-hidden />
            </Button>
          </div>
        </div>
      </Card>
      {others.length > 0 ? (
        <Card>
          <CardHeader title={t('others')} description={t('othersBody')} />
          <ul className="divide-y divide-line border-t border-line">
            {others.map(({ employee, reason }) => (
              <li
                key={employee.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6"
              >
                <PersonLine person={employee} />
                <span className="flex flex-wrap items-center gap-3">
                  <Badge tone="warning">{why(reason!)}</Badge>
                  {reason === 'details_missing' || reason === 'no_salary' ? (
                    <Link
                      href={`/hr/employees/${employee.id}${reason === 'no_salary' ? '?tab=salary' : ''}`}
                      className="inline-flex min-h-11 items-center text-label font-semibold text-primary hover:underline"
                    >
                      {t('fix')}
                      <span className="sr-only">: {localized(employee.name)}</span>
                    </Link>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
