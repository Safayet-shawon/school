'use client';

import { ChevronRight, UserSearch } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { SearchInput } from '@/design-system/components/input';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { StudentLine } from '@/shared/finance/parts';
import { useFeeAccounts } from '@/shared/finance/queries';
import { useMoney } from '@/shared/finance/use-money';
import { useSettled } from '@/shared/records/use-settled';
import { QueryView } from '@/shared/shell/query-view';

/** Finds a student by name in either script, or by the ID on their card. */
export function StudentSearch({ onChoose }: { onChoose: (studentId: string) => void }) {
  const t = useTranslations('Finance.collect');
  const common = useTranslations('Common');
  const admin = useTranslations('Admin.common');
  const money = useMoney();
  const [text, setText] = useState('');
  const asked = useSettled(text.trim());
  const query = useFeeAccounts({ page: 1, pageSize: 8, ...(asked ? { q: asked } : {}) });
  return (
    <div>
      <div className="px-4 pb-3 md:px-6">
        <SearchInput
          value={text}
          onValueChange={setText}
          label={t('search')}
          placeholder={t('search')}
          clearLabel={admin('clearSearch')}
        />
      </div>
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <StateMessage icon={UserSearch} title={t('nobody')} description={t('nobodyBody')} />
          ) : (
            <ul
              aria-label={t('found')}
              aria-busy={query.isPlaceholderData}
              className="divide-y divide-line border-t border-line aria-busy:opacity-60"
            >
              {data.items.map((row) => (
                <li key={row.student.id}>
                  <button
                    type="button"
                    onClick={() => onChoose(row.student.id)}
                    className="flex w-full items-center gap-4 px-4 py-3.5 text-left hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                  >
                    <span className="min-w-0 flex-1">
                      <StudentLine student={row.student} />
                    </span>
                    <span className="text-right">
                      <span className="block text-caption text-ink-muted">{t('due')}</span>
                      <span className="block font-semibold tabular-nums">
                        {money(row.dueMinor)}
                      </span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
    </div>
  );
}
