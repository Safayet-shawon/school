'use client';

import { useTranslations } from 'next-intl';
import { PageHeader } from '../kit/page-header';
import { ImportHistory } from './import-history';
import { ImportWizard } from './import-wizard';

export function ImportsPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.imports');
  return (
    <>
      <PageHeader title={nav('nav_imports')} description={t('description')} />
      <div className="grid gap-5">
        <ImportWizard />
        <ImportHistory />
      </div>
    </>
  );
}
