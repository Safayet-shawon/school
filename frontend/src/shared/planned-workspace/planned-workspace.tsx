import { useTranslations } from 'next-intl';
import { useFormat } from '@/i18n/use-format';
import { Card, CardHeader } from '@/design-system/components/card';
import { Text } from '@/design-system/components/typography';
import type { WorkspaceDefinition } from '@/platform/navigation/workspaces';
import { NoticesCard } from '../notices/notices-card';

/** The start page of a workspace whose phase has not been built yet. */
export function PlannedWorkspace({ workspace }: { workspace: WorkspaceDefinition }) {
  const t = useTranslations('Workspaces');
  const roles = useTranslations('Roles');
  const phase = useFormat().number(Number(workspace.phase), { minimumIntegerDigits: 2 });
  return (
    <>
      <Text as="h1" variant="title">
        {roles(workspace.role)}
      </Text>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card>
          <CardHeader title={t('plannedTitle', { phase })} description={t('plannedBody')} />
          <ul className="mx-4 mb-4 divide-y divide-line border-t border-line md:mx-6 md:mb-5">
            {workspace.areas.map((area) => (
              <li key={area} className="py-3">
                {t(`areas.${area}`)}
              </li>
            ))}
          </ul>
        </Card>
        <NoticesCard />
      </div>
    </>
  );
}
