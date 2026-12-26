'use client';

import { useTranslations } from 'next-intl';
import type { ImportSubject } from '@/api/services/administration';
import { PageHeader } from '../kit/page-header';
import { ImportHistory } from './import-history';
import { ImportWizard } from './import-wizard';

/** One page for the school's setup and one for students, because they are two rights. */
export function ImportsPage({ about }: { about: ImportSubject }) {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.imports');
  return (
    <>
      <PageHeader
        title={nav(about === 'students' ? 'nav_student_imports' : 'nav_imports')}
        description={t(about === 'students' ? 'studentsDescription' : 'description')}
      />
      <div className="grid gap-5">
        <ImportWizard about={about} />
        <ImportHistory about={about} />
      </div>
    </>
  );
}
