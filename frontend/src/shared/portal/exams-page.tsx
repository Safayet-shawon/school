'use client';

import { CalendarRange } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { OwnExam } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card, CardHeader } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useDates } from '../forms/use-dates';
import { PageHeader } from '../records/page-header';
import { useMoment } from '../records/use-moment';
import { QueryView } from '../shell/query-view';
import { AdmitCardState, SittingLine } from './exam-parts';
import { CardSkeleton } from './parts';
import { useOwnExams } from './queries';

/** Published schedules only: which paper, when, and in which seat. */
export function ExamsPage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.exams');
  const query = useOwnExams();
  return (
    <>
      <PageHeader title={shell('nav_own_exam_schedule')} description={t('about')} />
      <QueryView query={query} loading={<CardSkeleton rows={5} />}>
        {(exams) =>
          exams.length === 0 ? (
            <Card className="max-w-4xl">
              <StateMessage icon={CalendarRange} title={t('none')} description={t('noneBody')} />
            </Card>
          ) : (
            <div className="grid max-w-4xl gap-4">
              {exams.map((exam) => (
                <Exam key={exam.examId} exam={exam} />
              ))}
            </div>
          )
        }
      </QueryView>
    </>
  );
}

function Exam({ exam }: { exam: OwnExam }) {
  const t = useTranslations('Portal.exams');
  const localized = useLocalized();
  const dates = useDates();
  const moment = useMoment();
  const id = `exam-${exam.examId}`;
  return (
    <Card aria-labelledby={id}>
      <CardHeader
        titleId={id}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {localized(exam.exam)}
            {exam.over ? <Badge>{t('over')}</Badge> : null}
          </span>
        }
        description={`${localized(exam.type)} · ${dates.range(exam.startsOn, exam.endsOn)}`}
      />
      <div className="px-4 pb-4 empty:hidden md:px-6">
        <AdmitCardState exam={exam} />
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {exam.sessions.map((row) => (
          <li key={row.sessionId} className="px-4 py-3.5 md:px-6">
            <SittingLine row={row} />
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-4 py-3 text-label text-ink-muted md:px-6">
        {t('published', { at: moment(exam.publishedAt) })}
      </p>
    </Card>
  );
}
