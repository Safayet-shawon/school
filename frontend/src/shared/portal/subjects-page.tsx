'use client';

import { BookOpen, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { OwnSubject } from '@/api/types';
import { Avatar } from '@/design-system/components/avatar';
import { Badge } from '@/design-system/components/badge';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { PageHeader } from '../records/page-header';
import { QueryView } from '../shell/query-view';
import { CardSkeleton } from './parts';
import { useOwnSubjects } from './queries';

/** What is studied this year, and who teaches it. */
export function SubjectsPage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.subjects');
  const query = useOwnSubjects();
  return (
    <>
      <PageHeader title={shell('nav_own_subjects')} description={t('about')} />
      <QueryView query={query} loading={<CardSkeleton rows={6} />}>
        {(subjects) =>
          subjects.length === 0 ? (
            <Card>
              <StateMessage icon={BookOpen} title={t('none')} description={t('noneBody')} />
            </Card>
          ) : (
            <Card>
              <ul className="grid sm:grid-cols-2 xl:grid-cols-3">
                {subjects.map((row) => (
                  <Subject key={row.subject.id} row={row} />
                ))}
              </ul>
            </Card>
          )
        }
      </QueryView>
    </>
  );
}

function Subject({ row }: { row: OwnSubject }) {
  const t = useTranslations('Portal.subjects');
  const localized = useLocalized();
  return (
    <li className="border-b border-line px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lead font-semibold">{localized(row.subject.name)}</h2>
        {row.requirement === 'optional' ? <Badge>{t('optional')}</Badge> : null}
      </div>
      <p className="text-label text-ink-muted">{t('perWeek', { count: row.lessonsPerWeek })}</p>
      <ul className="mt-3 grid gap-2">
        {row.teachers.map((teacher) => (
          <li key={teacher.id} className="flex items-center gap-2.5">
            <Avatar name={localized(teacher.name)} size="sm" />
            <span className="min-w-0 font-medium">{localized(teacher.name)}</span>
          </li>
        ))}
        {row.teachers.length === 0 ? (
          <li className="flex items-center gap-2.5 text-ink-secondary">
            <UserRound className="mx-1.5 size-5 shrink-0" aria-hidden />
            {t('noTeacher')}
          </li>
        ) : null}
      </ul>
    </li>
  );
}
