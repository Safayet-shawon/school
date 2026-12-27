'use client';

import { ClipboardList } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AttendanceState } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useWorkspace } from '@/platform/workspace-context';
import { DateSteps } from '@/shared/academic-planning/date-steps';
import {
  EmptyList,
  ListPagination,
  ListToolbar,
  type FilterValues,
} from '@/shared/records/list-tools';
import { QueryView } from '@/shared/shell/query-view';
import type { CourseChoice } from './course-choice';
import { periodOf, type Span } from './period';
import { useRegisters } from './queries';
import { RegisterRows } from './register-list';
import type { AttendanceBase } from './register-page';

const states = ['scheduled', 'draft', 'submitted'] as const satisfies AttendanceState[];
const pageSize = 15;

/** Every register of a week or a month, also those nobody has taken. */
export function RegistersTab({
  courses,
  today,
  base,
}: {
  courses: readonly CourseChoice[];
  today: string;
  base: AttendanceBase;
}) {
  const t = useTranslations('Teaching.history');
  const state = useTranslations('Teaching.state');
  const common = useTranslations('Common');
  const { weekStartsOn } = useWorkspace().institution;
  const [span, setSpan] = useState<Span>('week');
  const [day, setDay] = useState(today);
  const [page, setPage] = useState(1);
  const [values, setValues] = useState<FilterValues>({});
  const course = courses.find((item) => item.value === values.course);
  const query = useRegisters({
    ...periodOf(span, day, weekStartsOn),
    sectionId: course?.sectionId,
    subjectId: course?.subjectId,
    state: states.find((item) => item === values.state),
    pending: values.state === 'missing' ? true : undefined,
    page,
    pageSize,
  });
  const filtered = Object.values(values).some(Boolean);
  const clear = () => {
    setValues({});
    setPage(1);
  };
  return (
    <Card aria-label={t('registers')}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 md:px-6">
        <Segmented
          label={t('span')}
          value={span}
          onValueChange={(next) => {
            setSpan(next);
            setPage(1);
          }}
          options={[
            { value: 'week', label: t('week') },
            { value: 'month', label: t('month') },
          ]}
        />
        <DateSteps
          span={span}
          day={day}
          today={today}
          weekStartsOn={weekStartsOn}
          onChange={(next) => {
            setDay(next);
            setPage(1);
          }}
        />
      </div>
      <ListToolbar
        filters={[
          { key: 'course', label: t('course'), all: t('allCourses'), options: courses },
          {
            key: 'state',
            label: t('state'),
            all: t('anyState'),
            options: [
              { value: 'missing', label: state('overdue') },
              ...states.map((value) => ({ value, label: state(value) })),
            ],
          },
        ]}
        values={values}
        onChange={(key, value) => {
          setValues((now) => ({ ...now, [key]: value }));
          setPage(1);
        }}
        onClear={filtered ? clear : undefined}
      />
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={filtered}
              onClear={clear}
              icon={ClipboardList}
              title={t('noRegisters')}
              description={t('noRegistersBody')}
            />
          ) : (
            <div
              aria-busy={query.isPlaceholderData}
              className="transition-opacity aria-busy:opacity-60"
            >
              <RegisterRows registers={data.items} base={base} />
              <ListPagination pageInfo={data.pageInfo} onPageChange={setPage} />
            </div>
          )
        }
      </QueryView>
    </Card>
  );
}
