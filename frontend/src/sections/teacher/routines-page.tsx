'use client';

import { useTranslations } from 'next-intl';
import { RoutineBrowser } from '@/shared/academic-planning/routine-browser';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { OwnRoutineView } from './own-routine';

export function TeacherRoutinesPage() {
  const t = useTranslations('Planning.own');
  return (
    <>
      <div className="print:hidden">
        <PageHeader title={t('title')} description={t('description')} />
      </div>
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'mine', label: t('mine'), content: <OwnRoutineView /> },
          { value: 'classes', label: t('classes'), content: <RoutineBrowser /> },
        ]}
      />
    </>
  );
}
