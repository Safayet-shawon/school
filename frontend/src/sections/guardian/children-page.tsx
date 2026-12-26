'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronRight, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ownRecordService } from '@/api/services/students';
import { Avatar } from '@/design-system/components/avatar';
import { Card } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { usePlaceText } from '@/shared/student-records/use-place-text';
import { useRecordWords } from '@/shared/student-records/use-record-words';

export function ChildrenPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Own');
  const common = useTranslations('Common');
  const words = useRecordWords();
  const place = usePlaceText();
  const localized = useLocalized();
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.own.children,
    queryFn: ({ signal }) => ownRecordService.children(signal),
  });
  return (
    <>
      <Text as="h1" variant="title">
        {nav('nav_children')}
      </Text>
      <p className="mb-5 text-ink-secondary">{t('childrenBody')}</p>
      <Card className="max-w-3xl">
        <QueryView query={query} loading={<SkeletonRows rows={2} label={common('loading')} />}>
          {(children) =>
            children.length === 0 ? (
              <StateMessage
                icon={UsersRound}
                title={t('noChildren')}
                description={t('noChildrenBody')}
              />
            ) : (
              <ul className="divide-y divide-line">
                {children.map((child) => (
                  <li key={child.id}>
                    <Link
                      href={`/guardian/children/${child.id}`}
                      className="flex items-center gap-4 px-4 py-4 hover:bg-canvas md:px-6"
                    >
                      <Avatar name={localized(child.name)} size="lg" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{localized(child.name)}</span>
                        <span className="block text-ink-secondary">
                          {child.enrollment ? place.class(child.enrollment.placement) : t('none')}
                        </span>
                        {child.relationship ? (
                          <span className="block text-label text-ink-muted">
                            {t('yourRelationship', {
                              relationship: words.relationship(child.relationship),
                            })}
                          </span>
                        ) : null}
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}
