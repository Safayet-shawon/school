'use client';

import { useTranslations } from 'next-intl';
import { Disclosure } from '@/design-system/components/collapsible';
import { useWorkspace } from '@/platform/workspace-context';

/** Says what is coming without pretending it can be opened. */
export function PlannedAreas() {
  const t = useTranslations('Shell');
  const areas = useTranslations('Workspaces.areas');
  const { workspace } = useWorkspace();
  if (workspace.areas.length === 0) return null;
  return (
    <Disclosure
      title={t('planned')}
      triggerClassName="px-3 text-label font-medium text-ink-secondary hover:bg-canvas"
    >
      <ul className="grid gap-0.5 px-3 pb-2">
        {workspace.areas.map((area) => (
          <li key={area} className="py-1.5 text-label text-ink-muted">
            {areas(area)}
          </li>
        ))}
      </ul>
    </Disclosure>
  );
}
