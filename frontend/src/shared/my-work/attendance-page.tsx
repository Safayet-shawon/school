'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { myStaffService } from '@/api/services/staff';
import type { StaffDay } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { CorrectionForm } from '@/shared/staff/correction-form';
import { MonthCalendar, MonthCounts } from '@/shared/staff/month-calendar';
import { LoadingCard, MonthSteps } from '@/shared/staff/parts';
import { CorrectionItem } from '@/shared/staff/request-items';
import { useMyCorrections, useMyMonth, useRefreshMine } from './queries';

export function MyAttendancePage({ thisMonth }: { thisMonth: string }) {
  const t = useTranslations('Hr.my');
  const asked = useSearchParams().get('month');
  const refresh = useRefreshMine();
  const [month, setMonth] = useState(asked && asked <= thisMonth ? asked : thisMonth);
  const [form, setForm] = useState<{ day: StaffDay | null; open: boolean; round: number }>({
    day: null,
    open: false,
    round: 0,
  });
  const query = useMyMonth(month);
  const corrections = useMyCorrections();
  return (
    <>
      <PageHeader
        title={t('attendance')}
        description={t('attendanceBody')}
        action={<MonthSteps month={month} latest={thisMonth} onChange={setMonth} />}
      />
      <div className="grid grid-cols-1 gap-4">
        <QueryView query={query} loading={<LoadingCard rows={8} />}>
          {(book) => (
            <>
              <MonthCounts summary={book.summary} />
              <MonthCalendar
                key={book.month}
                book={book}
                onCorrect={(day) => setForm(({ round }) => ({ day, open: true, round: round + 1 }))}
              />
            </>
          )}
        </QueryView>
        <Card>
          <CardHeader title={t('corrections')} />
          <QueryView query={corrections} loading={<LoadingCard rows={2} />}>
            {({ items }) =>
              items.length === 0 ? (
                <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noCorrections')}</p>
              ) : (
                <ul className="divide-y divide-line border-t border-line">
                  {items.map((row) => (
                    <CorrectionItem key={row.id} row={row} mine onDone={refresh} />
                  ))}
                </ul>
              )
            }
          </QueryView>
        </Card>
      </div>
      {form.day ? (
        <CorrectionForm
          key={form.round}
          day={form.day}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          send={(body) => myStaffService.correct(body).then(refresh)}
        />
      ) : null}
    </>
  );
}
