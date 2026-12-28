'use client';

import { ArrowRight, CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ExamOverview, ExamWorkKind } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import type { ExamBase } from './query';

type Work = ExamOverview['work'][number];

/** The page where a piece of work is done, already narrowed down to its examination. */
export function workPath(base: ExamBase, { kind, exam }: Work) {
  const own = exam ? `?examId=${exam.id}` : '';
  const paths: Record<ExamWorkKind, string> = {
    configure: `/exams/${exam?.id}`,
    schedule: `/exams/${exam?.id}?tab=schedule`,
    missing_marks: `/marks${own}`,
    verification: `/verification${own}`,
    approval: `/approvals${own}`,
    publication: `/results/${exam?.id}`,
    corrections: '/corrections?status=requested',
    seating: `/seating${own}`,
    invigilators: `/invigilators${own}`,
    admit_cards: `/admit-cards${own}&state=waiting`,
    papers: '/question-papers?status=in_review',
    clearance: `/admit-cards${own}&state=review`,
  };
  return `${base}${paths[kind]}`;
}

/** What to do next, in the order the work itself follows. Each line leads straight to it. */
export function WorkList({ work, base }: { work: readonly Work[]; base: ExamBase }) {
  const t = useTranslations('Examinations.home');
  const localized = useLocalized();
  const format = useFormat();
  return (
    <Card>
      <CardHeader title={t('next')} description={work.length > 0 ? t('nextBody') : undefined} />
      {work.length === 0 ? (
        <StateMessage icon={CircleCheck} title={t('nothing')} description={t('nothingBody')} />
      ) : (
        <ul className="divide-y divide-line">
          {work.map((item) => (
            <li key={`${item.kind}-${item.exam?.id ?? ''}`}>
              <Link
                href={workPath(base, item)}
                className="flex min-h-16 items-center gap-4 px-4 py-3 transition-colors hover:bg-canvas md:px-6"
              >
                <span className="min-w-10 text-title font-semibold tabular-nums">
                  {format.number(item.count)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {t(`work.${item.kind}`, { count: item.count })}
                  </span>
                  {item.exam ? (
                    <span className="block text-label text-ink-secondary">
                      {localized(item.exam.name)}
                    </span>
                  ) : null}
                </span>
                <ArrowRight className="size-5 shrink-0 text-ink-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
