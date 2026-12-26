'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CircleCheck, Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { studentsService } from '@/api/services/students';
import type { Registration } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere, useQueryKeys, useWorkspace } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { Facts } from '../kit/facts';
import { StatusBadge } from '../kit/status-badge';
import { useDates } from '../kit/use-dates';

/** What the office sees right after an enrollment: that it worked, and the page to hand over. */
export function EnrolledView({ registration }: { registration: Registration }) {
  const t = useTranslations('Students.registration');
  const name = useLocalized()(registration.name);
  const maySee = useCanAnywhere()('students.view');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="flex items-start gap-3 print:hidden">
        <CircleCheck className="mt-1 size-7 shrink-0 text-success" aria-hidden />
        <div>
          <h1 ref={heading} tabIndex={-1} className="text-title font-semibold outline-none">
            {t('done', { name })}
          </h1>
          <p className="text-ink-secondary">{t('doneBody')}</p>
        </div>
      </div>
      <Sheet registration={registration} />
      <div className="flex flex-wrap gap-2 max-sm:grid print:hidden">
        {maySee ? (
          <Button asChild>
            <Link href={`/admin/students/${registration.studentId}`}>{t('openProfile')}</Link>
          </Button>
        ) : null}
        <PrintButton />
        <Button asChild variant="ghost">
          <Link href="/admin/admission/applications?status=accepted">{t('nextApplications')}</Link>
        </Button>
      </div>
    </div>
  );
}

export function RegistrationPage({ studentId }: { studentId: string }) {
  const t = useTranslations('Students.registration');
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.admin.registration(studentId),
    queryFn: ({ signal }) => studentsService.registration(studentId, signal),
  });
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/admin/students/${studentId}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('back')}
        </Link>
        <PrintButton />
      </div>
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(registration) => <Sheet registration={registration} titled />}
      </QueryView>
    </div>
  );
}

function PrintButton() {
  const records = useTranslations('Records');
  return (
    <Button variant="secondary" onClick={() => window.print()}>
      <Printer aria-hidden />
      {records('print')}
    </Button>
  );
}

/** One page of paper: who was enrolled, where, and what is still open. */
function Sheet({ registration, titled }: { registration: Registration; titled?: boolean }) {
  const t = useTranslations('Students.registration');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const format = useFormat();

  const dates = useDates();
  const { institution } = useWorkspace();
  const { placement, roll, startsOn } = registration.enrollment;
  const Title = titled ? 'h1' : 'h2';
  return (
    <Card className="px-5 py-6 sm:px-8 print:border-0 print:p-0 print:shadow-none">
      <p className="font-semibold text-ink">{localized(institution.name)}</p>
      <p className="text-label text-ink-muted">{localized(institution.address)}</p>
      <Title className="mt-5 text-title font-semibold">{t('title')}</Title>
      <p className="mb-3 text-ink-secondary">{t('note')}</p>
      <Facts
        items={[
          [
            records('student'),
            <span key="name" className="block sm:text-right">
              <span className="block">{registration.name.bn}</span>
              <span className="block">{registration.name.en}</span>
            </span>,
          ],
          [records('studentId'), registration.institutionalId],
          [records('dateOfBirth'), dates.date(registration.dateOfBirth)],
          [records('year'), localized(placement.year.name)],
          ...(placement.session
            ? ([[records('session'), localized(placement.session.name)]] as const)
            : []),
          [
            t('class'),
            [
              localized(placement.class.name),
              placement.group && localized(placement.group.name),
              records('sectionNamed', { name: localized(placement.section.name) }),
            ]
              .filter(Boolean)
              .join(', '),
          ],
          [
            records('shift'),
            `${localized(placement.shift.name)}, ${localized(placement.campus.name)}`,
          ],
          [records('roll'), format.number(roll)],
          [t('from'), dates.date(startsOn)],
          ...(registration.applicationReference
            ? ([[t('reference'), registration.applicationReference]] as const)
            : []),
          [t('papers'), t(`papers_${registration.registration}`)],
          [t('account'), <StatusBadge key="account" status={registration.accountStatus} />],
          [
            t('fees'),
            <span key="fees" className="font-normal text-ink-secondary">
              {t('feesLater')}
            </span>,
          ],
        ]}
      />
      <p className="mt-16 hidden w-64 border-t border-ink pt-1 text-label print:block">
        {t('signature')}
      </p>
    </Card>
  );
}
