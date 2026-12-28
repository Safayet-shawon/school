'use client';

import { ChevronRight, DoorOpen, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/design-system/components/badge';
import { Card } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { RegisterBadge } from '@/shared/attendance/status';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { useOwnClasses } from '@/shared/teaching/queries';

/** The sections somebody teaches or leads. Other sections of the school are not named here. */
export function ClassesPage() {
  const t = useTranslations('Teaching.classes');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const query = useOwnClasses();
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <Card aria-label={t('title')}>
        <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
          {(classes) =>
            classes.length === 0 ? (
              <StateMessage icon={DoorOpen} title={t('none')} description={t('noneBody')} />
            ) : (
              <ul className="divide-y divide-line">
                {classes.map((item) => (
                  <li key={item.section.id}>
                    <Link
                      href={`/teacher/classes/${item.section.id}`}
                      className="group flex items-center gap-4 px-4 py-4 transition-colors hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="text-heading font-semibold">
                            {localized(item.section.name)}
                          </span>
                          {item.classTeacher ? (
                            <Badge tone="info">{t('classTeacher')}</Badge>
                          ) : null}
                        </span>
                        <span className="block text-ink-secondary">
                          {item.subjects.map((subject) => localized(subject.name)).join(', ') ||
                            t('noSubject')}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-label text-ink-secondary">
                          <span className="inline-flex items-center gap-1.5">
                            <UsersRound className="size-4" aria-hidden />
                            {t('students', { count: item.students })}
                          </span>
                          <span>{localized(item.shift.name)}</span>
                          {item.room ? <span>{localized(item.room.name)}</span> : null}
                        </span>
                        {item.today ? (
                          <span className="mt-2 flex flex-wrap items-center gap-2 text-label text-ink-secondary">
                            {t('attendanceToday')}
                            <RegisterBadge register={item.today} />
                          </span>
                        ) : null}
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}
