'use client';

import { NotebookPen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { OwnHomework } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { PageHeader } from '../records/page-header';
import { QueryView } from '../shell/query-view';
import { HomeworkItem } from './homework-items';
import { CardSkeleton, WithDay } from './parts';
import { useOwnHomework } from './queries';

type View = 'open' | 'marked';

/** Work given by the teachers and what they marked. Nothing here can be changed. */
export function HomeworkPage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.homework');
  const query = useOwnHomework();
  return (
    <>
      <PageHeader title={shell('nav_own_homework')} description={t('about')} />
      <WithDay>
        {({ date }) => (
          <QueryView query={query} loading={<CardSkeleton />}>
            {(rows) => <List rows={rows} today={date} />}
          </QueryView>
        )}
      </WithDay>
    </>
  );
}

function List({ rows, today }: { rows: readonly OwnHomework[]; today: string }) {
  const t = useTranslations('Portal.homework');
  const [view, setView] = useState<View>('open');
  const open = rows
    .filter(({ mark }) => mark === 'pending')
    .toSorted((a, b) => a.dueOn.localeCompare(b.dueOn));
  const marked = rows
    .filter(({ mark }) => mark !== 'pending')
    .toSorted((a, b) => b.dueOn.localeCompare(a.dueOn));
  const shown = view === 'open' ? open : marked;
  return (
    <Card className="max-w-4xl">
      <div className="border-b border-line px-4 py-3 md:px-6">
        <Segmented<View>
          label={t('show')}
          value={view}
          onValueChange={setView}
          options={[
            { value: 'open', label: t('open', { count: open.length }) },
            { value: 'marked', label: t('marked', { count: marked.length }) },
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <StateMessage
          icon={NotebookPen}
          title={t(view === 'open' ? 'noneOpen' : 'noneMarked')}
          description={t(view === 'open' ? 'noneOpenBody' : 'noneMarkedBody')}
        />
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((row) => (
            <HomeworkItem key={row.id} row={row} today={today} />
          ))}
        </ul>
      )}
    </Card>
  );
}
