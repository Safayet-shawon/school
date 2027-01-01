'use client';

import { Inbox } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AiDraftSummary } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { DemoNotice, DraftBadge } from './parts';
import { draftKeys, draftQueryOf } from './query';
import { useAiDrafts } from './queries';
import { useAiPaths } from './where';

export function DraftRows({
  drafts,
  empty,
}: {
  drafts: readonly AiDraftSummary[];
  empty?: string;
}) {
  const t = useTranslations('Ai');
  const localized = useLocalized();
  const moment = useMoment();
  const { ofTool } = useAiPaths();
  if (drafts.length === 0) {
    return <p className="px-4 pb-5 text-ink-secondary md:px-6">{empty}</p>;
  }
  return (
    <ul className="divide-y divide-line border-t border-line">
      {drafts.map((draft) => {
        const href = draft.status === 'discarded' ? null : ofTool(draft.tool, draft.id);
        return (
          <li
            key={draft.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-6"
          >
            <div className="min-w-0 flex-[1_1_16rem]">
              <p className="font-semibold">{localized(draft.title)}</p>
              <p className="text-label text-ink-secondary">
                {localized(draft.about)} · {t(`tool.${draft.tool}`)} · {moment(draft.updatedAt)}
              </p>
            </div>
            <DraftBadge status={draft.status} />
            {href ? (
              <Button asChild size="sm" variant="secondary">
                <Link href={href}>
                  {t('open')}
                  <span className="sr-only">
                    : {localized(draft.title)}, {localized(draft.about)}
                  </span>
                </Link>
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Texts that still belong to their author alone, and what became of the others. */
export function DraftsPage() {
  const t = useTranslations('Ai.drafts');
  const words = useTranslations('Ai');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const list = useUrlList(draftKeys);
  const query = useAiDrafts(draftQueryOf(list.query));
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <DemoNotice />
      <Card>
        <ListToolbar
          filters={[
            {
              key: 'tool',
              label: words('toolLabel'),
              all: words('allTools'),
              options: (
                ['question_paper', 'lesson_plan', 'guardian_report', 'management_report'] as const
              ).map((value) => ({ value, label: words(`tool.${value}`) })),
            },
            {
              key: 'status',
              label: admin('status'),
              all: t('allOpen'),
              options: (
                ['draft', 'reviewed', 'handed_over', 'published', 'discarded'] as const
              ).map((value) => ({ value, label: words(`draftStatus.${value}`) })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
          {(data) =>
            data.items.length === 0 ? (
              <EmptyList
                filtered={list.filtered}
                onClear={list.clear}
                icon={Inbox}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="-mt-px aria-busy:opacity-60">
                <DraftRows drafts={data.items} />
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}
