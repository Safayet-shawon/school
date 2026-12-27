'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { Link } from '@/i18n/navigation';
import { useCanAnywhere } from '@/platform/workspace-context';
import { RoutineBrowser } from '@/shared/academic-planning/routine-browser';
import { PageHeader } from '@/shared/records/page-header';

export function RoutinesPage() {
  const t = useTranslations('Planning.routines');
  const may = useCanAnywhere();
  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={t('title')}
          description={t('description')}
          action={
            may('timetables.manage') ? (
              <Button asChild>
                <Link href="/admin/timetables">{t('build')}</Link>
              </Button>
            ) : undefined
          }
        />
      </div>
      <RoutineBrowser />
    </>
  );
}
