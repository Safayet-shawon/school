'use client';

import { useTranslations } from 'next-intl';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import type { CourseChoice } from '@/shared/attendance/course-choice';
import { RegistersTab } from '@/shared/attendance/registers-tab';
import { ReportsTab } from '@/shared/attendance/reports-tab';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { useOwnClasses } from '@/shared/teaching/queries';

/** Past registers, and what they add up to. Only for the teacher's own sections and subjects. */
export function HistoryPage() {
  const t = useTranslations('Teaching.history');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const query = useOwnClasses();
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <WithReference>
        {(reference) => (
          <QueryView
            query={query}
            loading={
              <Card>
                <SkeletonRows rows={6} label={common('loading')} />
              </Card>
            }
          >
            {(classes) => {
              const courses: CourseChoice[] = classes.flatMap((item) => {
                const section = localized(item.section.name);
                return [
                  // The whole school day belongs to the class teacher.
                  ...(item.classTeacher
                    ? [
                        {
                          value: item.section.id,
                          label: t('wholeDay', { section }),
                          sectionId: item.section.id,
                        },
                      ]
                    : []),
                  ...item.subjects.map((subject) => ({
                    value: `${item.section.id} ${subject.id}`,
                    label: `${section}, ${localized(subject.name)}`,
                    sectionId: item.section.id,
                    subjectId: subject.id,
                  })),
                ];
              });
              const props = {
                courses,
                today: reference.today,
                base: '/teacher/attendance',
              } as const;
              return (
                <PageTabs
                  label={t('title')}
                  tabs={[
                    {
                      value: 'registers',
                      label: t('registers'),
                      content: <RegistersTab {...props} />,
                    },
                    { value: 'reports', label: t('reports'), content: <ReportsTab {...props} /> },
                  ]}
                />
              );
            }}
          </QueryView>
        )}
      </WithReference>
    </>
  );
}
