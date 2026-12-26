'use client';

import { GraduationCap, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Enrollment, StudentProfile } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { StateMessage } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { StatusBadge } from '../kit/status-badge';
import { useDates } from '../kit/use-dates';
import { usePlaceText } from '@/shared/student-records/use-place-text';

const NewEnrollment = whenOpened(() =>
  import('./student-forms').then((module) => module.NewEnrollment),
);
const ChangeEnrollment = whenOpened(() =>
  import('./student-forms').then((module) => module.ChangeEnrollment),
);

/** Every year of a student in this school. Only the open ones can still be corrected. */
export function EnrollmentTab({ student }: { student: StudentProfile }) {
  const t = useTranslations('Students.enrollment');
  const profile = useTranslations('Students.profile');
  const records = useTranslations('Records');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const place = usePlaceText();
  const [adding, setAdding] = useState({ open: false, key: 0 });
  const [changing, setChanging] = useState<{ open: boolean; key: number; row: Enrollment | null }>({
    open: false,
    key: 0,
    row: null,
  });
  const mayEnroll = student.allowed.includes('enroll');
  const isOpen = (row: Enrollment) => row.status === 'active' || row.status === 'upcoming';
  return (
    <Card>
      <CardHeader
        title={t('title')}
        description={student.hiddenEnrollments ? t('hidden') : t('body')}
        action={
          mayEnroll ? (
            <Button
              variant="secondary"
              onClick={() => setAdding(({ key }) => ({ open: true, key: key + 1 }))}
            >
              <Plus aria-hidden />
              {profile('enroll')}
            </Button>
          ) : null
        }
      />
      {student.enrollments.length === 0 ? (
        <StateMessage icon={GraduationCap} title={t('none')} />
      ) : (
        <DataTable
          caption={t('title')}
          className="border-t border-line"
          rows={student.enrollments}
          getKey={(row) => row.id}
          columns={[
            {
              key: 'year',
              header: records('year'),
              role: 'lead',
              cell: (row) => (
                <span className="font-semibold">{localized(row.placement.year.name)}</span>
              ),
            },
            {
              key: 'class',
              header: records('class'),
              cell: (row) => (
                <div>
                  <span className="block">{place.class(row.placement)}</span>
                  <span className="block text-label text-ink-muted">
                    {place.where(row.placement)}
                  </span>
                </div>
              ),
            },
            {
              key: 'roll',
              header: records('roll'),
              align: 'end',
              cell: (row) => format.number(row.roll),
            },
            {
              key: 'dates',
              header: t('dates'),
              cell: (row) =>
                row.endsOn ? dates.range(row.startsOn, row.endsOn) : dates.date(row.startsOn),
            },
            { key: 'source', header: t('source'), cell: (row) => t(`source_${row.source}`) },
            {
              key: 'status',
              header: words('status'),
              cell: (row) => <StatusBadge status={row.status} />,
            },
            ...(mayEnroll && student.enrollments.some(isOpen)
              ? [
                  {
                    key: 'change',
                    header: words('actions'),
                    role: 'action' as const,
                    cell: (row: Enrollment) =>
                      isOpen(row) ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setChanging(({ key }) => ({ open: true, key: key + 1, row }))
                          }
                        >
                          {t('change')}
                        </Button>
                      ) : null,
                  },
                ]
              : []),
          ]}
        />
      )}
      <NewEnrollment
        key={adding.key}
        open={adding.open}
        onOpenChange={(open: boolean) => setAdding((current) => ({ ...current, open }))}
        student={student}
      />
      <ChangeEnrollment
        key={`change-${changing.key}`}
        open={changing.open}
        onOpenChange={(open: boolean) => setChanging((current) => ({ ...current, open }))}
        student={student}
        enrollment={changing.row}
      />
    </Card>
  );
}
