'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { homePath } from '@/platform/session/client';
import { Emblem } from '@/platform/tenancy/emblem';
import { useWorkspace } from '@/platform/workspace-context';
import { PlannedAreas } from './planned-areas';
import { useNav, type NavGroupView } from './use-nav';
import { WorkspaceSwitcher } from './workspace-switcher';

/** Visible only while the sidebar is wide. The narrow rail keeps short labels under its icons. */
const wideOnly = 'hidden lg:group-data-[collapsed=false]/shell:block';

const itemStyles =
  'flex min-h-15 flex-col items-center justify-center gap-1 rounded-control px-0.5 text-center text-caption font-medium text-ink-secondary transition-colors duration-(--dur-fast) hover:bg-canvas hover:text-ink aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold aria-[current=page]:text-primary data-active:font-semibold data-active:text-primary lg:group-data-[collapsed=false]/shell:min-h-10 lg:group-data-[collapsed=false]/shell:flex-row lg:group-data-[collapsed=false]/shell:justify-start lg:group-data-[collapsed=false]/shell:gap-3 lg:group-data-[collapsed=false]/shell:px-3 lg:group-data-[collapsed=false]/shell:text-label lg:group-data-[collapsed=false]/shell:data-active:text-ink max-lg:data-active:bg-primary-soft group-data-[collapsed=true]/shell:data-active:bg-primary-soft';

/** Opens the first page of a section. The open section lists its other pages below. */
function SidebarGroup({ group }: { group: NavGroupView }) {
  const t = useTranslations('Shell');
  const Icon = group.icon;
  return (
    <li>
      <Link
        href={group.items[0]!.href}
        data-active={group.current || undefined}
        className={itemStyles}
      >
        <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
        {t(`group_${group.key}`)}
      </Link>
      {group.current ? (
        <ul className={cn(wideOnly, 'mt-0.5 mb-2 ml-5.5 border-l border-line pl-2')}>
          {group.items.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={item.current ? 'page' : undefined}
                className="flex min-h-9 items-center rounded-control px-3 text-label font-medium text-ink-secondary transition-colors duration-(--dur-fast) hover:bg-canvas hover:text-ink aria-[current=page]:bg-primary-soft aria-[current=page]:font-semibold aria-[current=page]:text-primary"
              >
                {t(`nav_${item.key}`)}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

const frameStyles =
  'sticky top-0 hidden h-dvh flex-col overflow-hidden border-r border-line bg-surface md:col-start-1 md:row-start-1 md:flex print:hidden';

/** The empty frame of the menu, for as long as the menu itself is on its way. */
export function SidebarPlace() {
  return (
    <div aria-hidden className={frameStyles}>
      <div className="h-18 shrink-0 border-b border-line" />
    </div>
  );
}

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const t = useTranslations('Shell');
  const localized = useLocalized();
  const nav = useNav();
  const { institution, session } = useWorkspace();
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside className={frameStyles}>
      <Link
        href={homePath(session, institution)}
        aria-label={localized(institution.name)}
        className="flex h-18 shrink-0 items-center justify-center gap-3 border-b border-line px-4 focus-visible:-outline-offset-2 lg:group-data-[collapsed=false]/shell:justify-start"
      >
        <Emblem emblem={institution.emblem} height={44} priority className="h-11 w-auto shrink-0" />
        <span
          className={cn(wideOnly, 'text-label leading-5 font-semibold text-balance bn:leading-6')}
        >
          {localized(institution.shortName)}
        </span>
      </Link>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1 py-4 lg:group-data-[collapsed=false]/shell:px-3">
        <div className={cn(wideOnly, 'mb-4')}>
          <WorkspaceSwitcher />
        </div>
        <nav aria-label={t('mainNav')}>
          <ul className="grid grid-cols-1 gap-1">
            {nav.map((group) =>
              group.key === 'main' || group.items.length === 1 ? (
                group.items.map((item) => (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      aria-current={item.current ? 'page' : undefined}
                      className={itemStyles}
                    >
                      <item.icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
                      {t(`nav_${item.key}`)}
                    </Link>
                  </li>
                ))
              ) : (
                <SidebarGroup key={group.key} group={group} />
              ),
            )}
          </ul>
        </nav>
        <div className={cn(wideOnly, 'mt-6')}>
          <PlannedAreas />
        </div>
      </div>

      <div className="hidden border-t border-line p-3 lg:block">
        <Button
          variant="ghost"
          aria-label={collapsed ? t('expand') : t('collapse')}
          aria-expanded={!collapsed}
          onClick={onToggle}
          className="w-full px-3 text-label font-medium lg:group-data-[collapsed=false]/shell:justify-start"
        >
          <ToggleIcon strokeWidth={1.75} aria-hidden />
          <span className={wideOnly}>{t('collapse')}</span>
        </Button>
      </div>
    </aside>
  );
}
