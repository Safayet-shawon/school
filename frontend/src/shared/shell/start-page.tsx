'use client';

import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card } from '@/design-system/components/card';
import { Text } from '@/design-system/components/typography';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useWorkspace } from '@/platform/workspace-context';
import { useNav } from './use-nav';

/** The first page for someone who looks after one part of the school. */
export function StartPage() {
  const t = useTranslations('Start');
  const shell = useTranslations('Shell');
  const localized = useLocalized();
  const { session } = useWorkspace();
  const groups = useNav()
    .map((group) => ({ ...group, items: group.items.filter((item) => item.key !== 'overview') }))
    .filter((group) => group.items.length > 0);
  return (
    <div className="max-w-4xl">
      <Text as="h1" variant="title">
        {t('title', { name: localized(session.user.name) })}
      </Text>
      <Text tone="secondary" className="mb-5">
        {t('body')}
      </Text>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {groups.map((group) => (
          <Card
            key={group.key}
            aria-labelledby={`start-${group.key}`}
            className="px-4 py-4 md:px-6"
          >
            <h2 id={`start-${group.key}`} className="text-heading font-semibold">
              {shell(`group_${group.key}`)}
            </h2>
            <ul className="mt-2 divide-y divide-line">
              {group.items.map((item) => (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    className="group flex min-h-12 items-center gap-3 font-medium hover:text-primary"
                  >
                    <item.icon
                      className="size-5 shrink-0 text-ink-muted group-hover:text-primary"
                      strokeWidth={1.75}
                      aria-hidden
                    />
                    <span className="flex-1">{shell(`nav_${item.key}`)}</span>
                    <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
