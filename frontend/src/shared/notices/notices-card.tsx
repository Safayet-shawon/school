'use client';

import { Megaphone } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Link } from '@/i18n/navigation';
import { useWorkspace } from '@/platform/workspace-context';
import { NoticeItem } from './notice-item';
import { firstNotices } from './first-view';
import { useNotices } from './queries';
import { QueryView } from '../shell/query-view';

export function NoticesCard({ className }: { className?: string }) {
  const t = useTranslations('Notices');
  const common = useTranslations('Common');
  const { workspace } = useWorkspace();
  const query = useNotices(firstNotices);
  return (
    <Card aria-labelledby="notices-title" className={className}>
      <CardHeader
        titleId="notices-title"
        title={t('cardTitle')}
        action={
          <Button asChild variant="ghost" size="sm" className="-mr-3">
            <Link
              href={`/${workspace.slug}/notices`}
              aria-label={`${common('viewAll')}: ${t('title')}`}
            >
              {common('viewAll')}
            </Link>
          </Button>
        }
      />
      <QueryView query={query} loading={<SkeletonRows rows={3} label={common('loading')} />}>
        {(page) =>
          page.items.length === 0 ? (
            <StateMessage icon={Megaphone} title={t('empty')} description={t('emptyBody')} />
          ) : (
            <ul className="mx-4 divide-y divide-line border-t border-line md:mx-6">
              {page.items.map((notice) => (
                <li key={notice.id} className="py-4">
                  <NoticeItem notice={notice} />
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
    </Card>
  );
}
