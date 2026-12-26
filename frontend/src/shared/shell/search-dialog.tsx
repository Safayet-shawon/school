'use client';

import { Command } from 'cmdk';
import { ArrowLeftRight, Languages, Megaphone, Search, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog as Primitive } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useCan, useWorkspace } from '@/platform/workspace-context';
import { useLanguageSwitch } from './language-switch';
import { useNav } from './use-nav';
import { useOwnWorkspaces } from './workspace-switcher';

export function SearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Shell');
  const names = useTranslations('WorkspaceNames');
  const notices = useTranslations('Notices');
  const router = useRouter();
  const can = useCan();
  const nav = useNav().flatMap((group) => group.items);
  const language = useLanguageSwitch();
  const { workspace } = useWorkspace();
  const others = useOwnWorkspaces().filter((item) => item.slug !== workspace.slug);
  const [query, setQuery] = useState('');

  const run = (action: () => void) => () => {
    onOpenChange(false);
    setQuery('');
    action();
  };

  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-50 bg-ink/45 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <Primitive.Content
          aria-describedby={undefined}
          className="fixed inset-x-3 top-3 z-50 mx-auto max-w-xl overflow-hidden rounded-card bg-surface shadow-float outline-none data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in md:top-[14vh]"
        >
          <Primitive.Title className="sr-only">{t('searchTitle')}</Primitive.Title>
          <Command label={t('searchTitle')} loop>
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-5 shrink-0 text-ink-muted" aria-hidden />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder={t('searchPlaceholder')}
                className="h-14 w-full bg-transparent text-body outline-none placeholder:text-ink-muted"
              />
            </div>
            <Command.List className="max-h-[min(24rem,60dvh)] overflow-y-auto p-2">
              <Command.Empty className="px-4 py-10 text-center text-ink-secondary">
                {t('searchEmpty', { query })}
              </Command.Empty>
              <Group heading={t('searchPages')}>
                {nav.map((item) => (
                  <Item
                    key={item.key}
                    icon={item.icon}
                    onSelect={run(() => router.push(item.href))}
                  >
                    {t(`nav_${item.key}`)}
                  </Item>
                ))}
              </Group>
              <Group heading={t('searchActions')}>
                {can('notices.publish') && workspace.ready ? (
                  <Item
                    icon={Megaphone}
                    onSelect={run(() => router.push(`/${workspace.slug}/notices?new=1`))}
                  >
                    {notices('publish')}
                  </Item>
                ) : null}
                <Item icon={Languages} onSelect={run(language.switchLanguage)}>
                  {t('switchLanguageLabel')}
                </Item>
              </Group>
              {others.length > 0 ? (
                <Group heading={t('searchWorkspaces')}>
                  {others.map((item) => (
                    <Item
                      key={item.slug}
                      icon={ArrowLeftRight}
                      onSelect={run(() => router.push(`/${item.slug}`))}
                    >
                      {names(item.slug)}
                    </Item>
                  ))}
                </Group>
              ) : null}
            </Command.List>
          </Command>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

function Group({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <Command.Group
      heading={heading}
      className="**:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:pt-3 **:[[cmdk-group-heading]]:pb-1 **:[[cmdk-group-heading]]:text-caption **:[[cmdk-group-heading]]:text-ink-muted"
    >
      {children}
    </Command.Group>
  );
}

function Item({
  icon: Icon,
  onSelect,
  children,
}: {
  icon: LucideIcon;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 font-medium select-none data-[selected=true]:bg-primary-soft"
    >
      <Icon className="size-4.5 text-ink-muted" aria-hidden />
      {children}
    </Command.Item>
  );
}
