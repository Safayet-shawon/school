'use client';

import { ClipboardCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { DutyList } from './duty-list';
import { useOwnExaminations } from './queries';
import { RegisterTable } from './register-list';
import { SessionList } from './schedule-items';

const base = '/teacher/examinations';

/** A teacher's own part of the examinations: registers to fill in, sittings and duties. */
export function TeacherExamsPage({ today }: { today: string }) {
  const t = useTranslations('Examinations.teacher');
  const common = useTranslations('Common');
  const query = useOwnExaminations();
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {({ registers, schedule, duties }) => {
          const open = registers.filter(({ may }) => may.enter);
          const rest = registers.filter(({ may }) => !may.enter);
          const ahead = schedule.filter(({ date }) => date >= today);
          return (
            <div className="grid gap-4">
              <Card>
                <CardHeader title={t('toDo')} description={t('toDoBody')} />
                {open.length === 0 ? (
                  <StateMessage
                    icon={ClipboardCheck}
                    title={t('nothing')}
                    description={t('nothingBody')}
                  />
                ) : (
                  <RegisterTable items={open} base={base} caption={t('toDo')} />
                )}
              </Card>
              <div className="grid items-start gap-4 xl:grid-cols-2">
                <Card>
                  <CardHeader
                    title={t('duties')}
                    action={
                      <Button asChild variant="secondary" size="sm">
                        <Link href={`${base}/duties`}>{t('allDuties')}</Link>
                      </Button>
                    }
                  />
                  <DutyList duties={duties.slice(0, 3)} />
                </Card>
                <Card>
                  <CardHeader title={t('sittings')} />
                  <SessionList items={ahead.slice(0, 6)} empty={t('noSittings')} />
                </Card>
              </div>
              {rest.length > 0 ? (
                <Card>
                  <CardHeader title={t('others')} description={t('othersBody')} />
                  <RegisterTable items={rest} base={base} caption={t('others')} />
                </Card>
              ) : null}
            </div>
          );
        }}
      </QueryView>
    </>
  );
}

export function TeacherDutiesPage() {
  const t = useTranslations('Examinations.teacher');
  const common = useTranslations('Common');
  const query = useOwnExaminations();
  return (
    <>
      <PageHeader title={t('duties')} description={t('dutiesBody')} />
      <Card>
        <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
          {({ duties }) => <DutyList duties={duties} />}
        </QueryView>
      </Card>
    </>
  );
}
