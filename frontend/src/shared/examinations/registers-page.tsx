'use client';

import { useTranslations } from 'next-intl';
import { PageHeader } from '@/shared/records/page-header';
import type { ExamBase } from './query';
import { RegisterList } from './register-list';

/** All marks registers, or only the ones that wait for a check or for an approval. */
export function RegistersPage({
  base,
  view,
}: {
  base: ExamBase;
  view?: 'verification' | 'approval';
}) {
  const t = useTranslations('Examinations.registers');
  return (
    <>
      <PageHeader title={t(view ?? 'all')} description={t(`${view ?? 'all'}Body`)} />
      <RegisterList base={base} view={view} />
    </>
  );
}
