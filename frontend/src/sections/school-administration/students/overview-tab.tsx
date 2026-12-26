'use client';

import { CircleAlert, CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { StudentProfile } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card, CardHeader } from '@/design-system/components/card';
import { useLocalized } from '@/i18n/localized';
import { useDigits, useFormat } from '@/i18n/use-format';
import { useCanAnywhere } from '@/platform/workspace-context';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { Facts } from '../kit/facts';
import { StatusBadge } from '../kit/status-badge';
import { usePersonalFacts } from './use-personal-facts';
import { usePlaceText } from '@/shared/student-records/use-place-text';

export function OverviewTab({ student }: { student: StudentProfile }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Current student={student} />
      <div className="grid gap-4">
        <Open student={student} />
        <Contacts student={student} />
        <Later />
      </div>
    </div>
  );
}

function Current({ student }: { student: StudentProfile }) {
  const t = useTranslations('Students.profile');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const format = useFormat();
  const place = usePlaceText();
  const open = student.enrollments.filter(
    ({ status }) => status === 'active' || status === 'upcoming',
  );
  const shown = open.length > 0 ? open.toReversed() : student.enrollments.slice(0, 1);
  if (shown.length === 0) {
    return (
      <Card>
        <CardHeader title={t('enrollment')} description={t('notEnrolled')} />
      </Card>
    );
  }
  return (
    <div className="grid gap-4">
      {shown.map(({ id, status, placement, roll }) => (
        <Card key={id}>
          <CardHeader
            title={t(status === 'active' ? 'now' : status === 'upcoming' ? 'next' : 'last')}
            action={<StatusBadge status={status} />}
          />
          <div className="px-4 pb-4 md:px-6">
            <Facts
              items={[
                [records('year'), localized(placement.year.name)],
                ...(placement.session
                  ? ([[records('session'), localized(placement.session.name)]] as const)
                  : []),
                [records('class'), place.class(placement)],
                [records('shift'), place.where(placement)],
                [records('roll'), format.number(roll)],
              ]}
            />
          </div>
        </Card>
      ))}
    </div>
  );
}

/** What the office still has to do for this student. */
function Open({ student }: { student: StudentProfile }) {
  const t = useTranslations('Students.profile');
  const left = [
    ...(student.registration === 'documents_due' ? (['open_documents'] as const) : []),
    ...(student.guardian === 'pending' ? (['open_guardian_pending'] as const) : []),
    ...(student.guardian === 'none' ? (['open_guardian_none'] as const) : []),
  ];
  return (
    <Card>
      <CardHeader title={t('open')} />
      <ul className="grid gap-2 px-4 pb-5 md:px-6">
        {left.map((key) => (
          <li key={key} className="flex items-start gap-2.5">
            <CircleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
            {t(key)}
          </li>
        ))}
        {left.length === 0 ? (
          <li className="flex items-start gap-2.5">
            <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
            {t('openNone')}
          </li>
        ) : null}
      </ul>
    </Card>
  );
}

function Contacts({ student }: { student: StudentProfile }) {
  const t = useTranslations('Students.profile');
  const records = useTranslations('Records');
  const words = useRecordWords();
  const localized = useLocalized();
  const digits = useDigits();
  const current = student.guardians?.filter(
    ({ status }) => status === 'verified' || status === 'pending',
  );
  return (
    <Card>
      <CardHeader
        title={t('contacts')}
        description={
          !current ? t('contactsHidden') : current.length === 0 ? t('contactsNone') : undefined
        }
      />
      {current && current.length > 0 ? (
        <ul className="divide-y divide-line px-4 pb-3 md:px-6">
          {current.map((link) => (
            <li
              key={link.id}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2.5"
            >
              <div>
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {localized(link.name)}
                  {link.primary ? <Badge tone="info">{records('firstContact')}</Badge> : null}
                </p>
                <p className="text-label text-ink-secondary">
                  {words.relationship(link.relationship)}, {digits(link.phone)}
                </p>
              </div>
              <StatusBadge status={link.status} />
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

/** Says plainly which records are not here, so nobody looks for them or thinks they are empty. */
function Later() {
  const t = useTranslations('Students.profile');
  const seesAttendance = useCanAnywhere()('attendance.view');
  const kinds = ['attendance', 'results', 'fees', 'discipline'] as const;
  return (
    <Card>
      <CardHeader title={t('later')} description={t('laterBody')} />
      <ul className="flex flex-wrap gap-2 px-4 pb-5 md:px-6">
        {kinds
          .filter((kind) => kind !== 'attendance' || seesAttendance)
          .map((kind) => (
            <li key={kind}>
              <Badge>{t(`later_${kind}`)}</Badge>
            </li>
          ))}
      </ul>
    </Card>
  );
}

export function PersonalTab({ student }: { student: StudentProfile }) {
  const t = useTranslations('Students.profile');
  const personal = usePersonalFacts();
  return (
    <Card className="max-w-3xl">
      <CardHeader title={t('personal')} description={t('personalBody')} />
      <div className="px-4 pb-4 md:px-6">
        <Facts items={personal({ name: student.name, ...student.personal })} />
      </div>
    </Card>
  );
}
