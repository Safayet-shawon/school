'use client';

import { Scale } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { staffService as service } from '@/api/services/staff';
import type { StaffPolicy, StaffPolicyInput, StaffPolicyRevision } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Disclosure } from '@/design-system/components/collapsible';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { DateField, NumberField, TextAreaField, TextField } from '@/shared/forms/fields';
import { day, text, whole } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard } from '@/shared/staff/parts';
import { useStaffPolicy } from '@/shared/staff/queries';

interface Values extends Omit<StaffPolicyInput, 'latesPerDay' | 'submissionKey'> {
  latesPerDay: string;
}
const schema = z.object({
  from: day(),
  graceMinutes: whole(0, 60),
  clockDifferenceMinutes: whole(1, 120),
  correctionDays: whole(1, 90),
  unpaidDayDivisor: whole(1, 31),
  latesPerDay: z
    .string()
    .check(
      z.refine(
        (value) => value === '' || (/^\d+$/.test(value) && +value >= 1 && +value <= 31),
        'number',
      ),
    ),
  reason: text(500),
});

/** The rules in whole sentences, because people are paid by them. */
export function RulesPage({ today }: { today: string }) {
  const t = useTranslations('Hr.rules');
  const query = useStaffPolicy();
  const [form, setForm] = useState({ round: 0, open: false });
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          query.data?.may.edit ? (
            <Button
              size="lg"
              className="max-sm:w-full"
              onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}
            >
              <Scale aria-hidden />
              {t('change')}
            </Button>
          ) : null
        }
      />
      <Alert tone="info" title={t('demoTitle')} className="mb-4">
        {t('demoBody')}
      </Alert>
      <QueryView query={query} loading={<LoadingCard />}>
        {(policy) => (
          <>
            <Policy policy={policy} today={today} />
            {form.round > 0 ? (
              <RulesForm
                key={form.round}
                policy={policy}
                today={today}
                open={form.open}
                onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
              />
            ) : null}
          </>
        )}
      </QueryView>
    </>
  );
}

function Policy({ policy, today }: { policy: StaffPolicy; today: string }) {
  const t = useTranslations('Hr.rules');
  const dates = useDates();
  const localized = useLocalized();
  const moment = useMoment();
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card>
        <CardHeader
          title={t('current')}
          description={t('from', { date: dates.date(policy.current.from) })}
        />
        <div className="px-4 pb-5 md:px-6">
          <Sentences row={policy.current} />
          <h3 className="mt-6 mb-2 font-semibold">{t('fixed')}</h3>
          <ul className="grid list-disc gap-2 pl-5">
            {(['workday', 'overnight', 'pairs', 'leave', 'review'] as const).map((key) => (
              <li key={key}>{t(`fixed_${key}`)}</li>
            ))}
            <li>{t('fixed_start', { date: dates.date(policy.attendanceFrom) })}</li>
          </ul>
        </div>
      </Card>
      <Card>
        <CardHeader title={t('history')} description={t('historyBody')} />
        <ol className="divide-y divide-line border-t border-line">
          {policy.revisions.map((row) => (
            <li key={row.id} className="px-4 py-3 md:px-6">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {t('from', { date: dates.date(row.from) })}
                {row.id === policy.current.id ? <Badge tone="success">{t('inUse')}</Badge> : null}
                {row.from > today ? <Badge tone="info">{t('coming')}</Badge> : null}
              </p>
              <p className="text-label wrap-anywhere text-ink-secondary">
                {row.reason} · {localized(row.setBy)}, {moment(row.setAt)}
              </p>
              <Disclosure title={t('show')} triggerClassName="text-label">
                <div className="pb-2 text-label">
                  <Sentences row={row} />
                </div>
              </Disclosure>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

function Sentences({ row }: { row: StaffPolicyRevision }) {
  const t = useTranslations('Hr.rules');
  const format = useFormat();
  const number = (value: number) => format.number(value);
  return (
    <ul className="grid list-disc gap-2 pl-5">
      <li>{t('grace', { minutes: number(row.graceMinutes) })}</li>
      <li>{t('clock', { minutes: number(row.clockDifferenceMinutes) })}</li>
      <li>{t('correction', { days: number(row.correctionDays) })}</li>
      <li>{t('divisor', { days: number(row.unpaidDayDivisor) })}</li>
      <li>
        {row.latesPerDay === null ? t('latesNone') : t('lates', { count: number(row.latesPerDay) })}
      </li>
    </ul>
  );
}

function RulesForm({
  policy,
  today,
  open,
  onOpenChange,
}: {
  policy: StaffPolicy;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Hr.rules');
  const keyFor = useSubmissionKey();
  const save = useChange(service.setPolicy);
  const last = policy.revisions[0] ?? policy.current;
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('change')}
      description={t('changeBody')}
      schema={schema}
      values={{
        from: today,
        graceMinutes: last.graceMinutes,
        clockDifferenceMinutes: last.clockDifferenceMinutes,
        correctionDays: last.correctionDays,
        unpaidDayDivisor: last.unpaidDayDivisor,
        latesPerDay: last.latesPerDay === null ? '' : String(last.latesPerDay),
        reason: '',
      }}
      onSubmit={(values) => {
        const facts = {
          ...values,
          latesPerDay: values.latesPerDay === '' ? null : Number(values.latesPerDay),
        };
        return save
          .mutateAsync({ ...facts, submissionKey: keyFor(facts) })
          .then(() => toast.success(t('saved')));
      }}
    >
      <DateField name="from" label={t('validFrom')} min={today} />
      <NumberField name="graceMinutes" label={t('graceLabel')} hint={t('graceHint')} />
      <NumberField name="clockDifferenceMinutes" label={t('clockLabel')} hint={t('clockHint')} />
      <NumberField name="correctionDays" label={t('correctionLabel')} hint={t('correctionHint')} />
      <NumberField name="unpaidDayDivisor" label={t('divisorLabel')} hint={t('divisorHint')} />
      <TextField
        name="latesPerDay"
        label={t('latesLabel')}
        hint={t('latesHint')}
        inputMode="numeric"
      />
      <TextAreaField name="reason" label={t('reason')} required most={500} />
    </FormDrawer>
  );
}
