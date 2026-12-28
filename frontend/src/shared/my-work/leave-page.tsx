'use client';

import { Plane, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { myStaffService } from '@/api/services/staff';
import type { OwnStaffLeave } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { DateField, SelectField, TextAreaField, TwoColumns } from '@/shared/forms/fields';
import { choice, day, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard } from '@/shared/staff/parts';
import { LeaveItem } from '@/shared/staff/request-items';
import { LeaveBalances } from '@/shared/staff/leave-balances';
import { useMyLeave, useRefreshMine } from './queries';

interface Values {
  typeId: string;
  from: string;
  to: string;
  reason: string;
}
const schema = z.object({ typeId: choice(), from: day(), to: day(), reason: text(500) }).check(
  z.refine((row) => !row.from || !row.to || row.to >= row.from, {
    error: 'before_start',
    path: ['to'],
  }),
);

export function MyLeavePage({ today }: { today: string }) {
  const t = useTranslations('Hr.my');
  const leave = useTranslations('Hr.leave');
  const refresh = useRefreshMine();
  const query = useMyLeave();
  const [form, setForm] = useState({ round: 0, open: false });
  return (
    <>
      <PageHeader
        title={t('leave')}
        description={t('leaveBody')}
        action={
          <Button
            size="lg"
            className="max-sm:w-full"
            disabled={!query.data?.balances.length}
            onClick={() => setForm(({ round }) => ({ round: round + 1, open: true }))}
          >
            <Plus aria-hidden />
            {t('askLeave')}
          </Button>
        }
      />
      <QueryView query={query} loading={<LoadingCard />}>
        {(data) => (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card className="lg:order-2">
              <CardHeader title={t('balance', { year: data.year })} />
              <div className="px-4 pb-5 md:px-6">
                <LeaveBalances balances={data.balances} />
              </div>
            </Card>
            <Card>
              <CardHeader title={t('requests')} />
              {data.items.length === 0 ? (
                <StateMessage icon={Plane} title={leave('none')} description={t('noLeaveBody')} />
              ) : (
                <ul className="divide-y divide-line border-t border-line">
                  {data.items.map((row) => (
                    <LeaveItem key={row.id} row={row} mine onDone={refresh} />
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </QueryView>
      {form.round > 0 && query.data ? (
        <LeaveForm
          key={form.round}
          data={query.data}
          today={today}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          onSent={refresh}
        />
      ) : null}
    </>
  );
}

function LeaveForm({
  data,
  today,
  open,
  onOpenChange,
  onSent,
}: {
  data: OwnStaffLeave;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent: () => unknown;
}) {
  const t = useTranslations('Hr.my');
  const leave = useTranslations('Hr.leave');
  const localized = useLocalized();
  const keyFor = useSubmissionKey();
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('askLeave')}
      description={t('askLeaveBody')}
      schema={schema}
      submitLabel={t('send')}
      values={{ typeId: '', from: today, to: today, reason: '' }}
      onSubmit={(values) =>
        myStaffService.askLeave({ ...values, submissionKey: keyFor(values) }).then(() => {
          void onSent();
          toast.success(t('leaveSent'));
        })
      }
    >
      <SelectField
        name="typeId"
        label={leave('type')}
        required
        options={data.balances.map(({ type, remainingDays }) => ({
          value: type.id,
          label:
            remainingDays === null
              ? localized(type.name)
              : leave('typeLeft', { type: localized(type.name), count: remainingDays }),
        }))}
      />
      <TwoColumns>
        <DateField name="from" label={leave('from')} />
        <DateField name="to" label={leave('to')} hint={leave('toHint')} />
      </TwoColumns>
      <TextAreaField
        name="reason"
        label={leave('reason')}
        hint={leave('reasonHint')}
        required
        most={500}
      />
    </FormDrawer>
  );
}
