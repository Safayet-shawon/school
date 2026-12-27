'use client';

import { BookOpenCheck, FilePlus2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { curriculumService } from '@/api/services/planning';
import type { AcademicReference, CurriculumPlan } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { EmptyList, ListToolbar, type FilterValues } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import type { Lookup } from '@/shared/records/reference';
import { StatusBadge } from '@/shared/records/status-badge';
import { useUrlList } from '@/shared/records/use-url-list';
import { useYearFilter } from '@/shared/records/use-year-filter';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { useChange, useSyllabuses } from '../queries';
import { useRefusal } from '../use-refusal';
import { ProgressBar } from './progress-bar';

/** Where the syllabus pages of this workspace lie. */
export type SyllabusBase = '/admin/syllabus' | '/teacher/syllabus';

const keys = ['yearId', 'classId', 'subjectId'] as const;

export function SyllabusListPage({ base }: { base: SyllabusBase }) {
  const t = useTranslations('Planning.syllabus');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <WithReference>
        {(reference, lookup) => <List base={base} reference={reference} lookup={lookup} />}
      </WithReference>
    </>
  );
}

function List({
  base,
  reference,
  lookup,
}: {
  base: SyllabusBase;
  reference: AcademicReference;
  lookup: Lookup;
}) {
  const t = useTranslations('Planning.syllabus');
  const words = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const router = useRouter();
  const refusal = useRefusal();
  const list = useUrlList(keys);
  const year = useYearFilter(reference);
  const values: FilterValues = {
    ...list.values,
    yearId: list.values.yearId ?? year.initial.yearId,
  };
  const query = useSyllabuses(values.yearId);
  const [starting, setStarting] = useState<string | null>(null);
  const start = useChange((plan: CurriculumPlan) =>
    curriculumService.create({
      yearId: plan.yearId,
      classId: plan.class.id,
      subjectId: plan.subject.id,
    }),
  );
  const narrowed = Boolean(values.classId ?? values.subjectId);
  const keyOf = (plan: CurriculumPlan) => `${plan.class.id} ${plan.subject.id}`;

  const open = (id: string, label: string, name: string, quiet = false) => (
    <Button asChild variant={quiet ? 'ghost' : 'secondary'} size="sm" className="max-md:w-full">
      <Link href={`${base}/${id}`}>
        {label}
        <span className="sr-only">: {name}</span>
      </Link>
    </Button>
  );

  return (
    <Card aria-label={t('title')}>
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(plans) => {
          // Only classes and subjects that are in the caller's own list can be chosen.
          const options = (key: 'class' | 'subject') =>
            [...new Map(plans.map((plan) => [plan[key].id, plan[key]])).values()].map((item) => ({
              value: item.id,
              label: localized(item.name),
            }));
          const rows = plans.filter(
            (plan) =>
              (!values.classId || plan.class.id === values.classId) &&
              (!values.subjectId || plan.subject.id === values.subjectId),
          );
          return (
            <>
              <ListToolbar
                filters={[
                  year.filter,
                  {
                    key: 'classId',
                    label: t('class'),
                    all: words('allClasses'),
                    options: options('class'),
                  },
                  {
                    key: 'subjectId',
                    label: t('subject'),
                    all: t('allSubjects'),
                    options: options('subject'),
                  },
                ]}
                values={values}
                onChange={list.setValue}
                onClear={narrowed && rows.length > 0 ? list.clear : undefined}
              />
              {rows.length === 0 ? (
                <EmptyList
                  filtered={narrowed}
                  onClear={list.clear}
                  icon={BookOpenCheck}
                  title={t('none')}
                  description={t('noneBody')}
                />
              ) : (
                <DataTable
                  caption={t('title')}
                  rows={rows}
                  getKey={keyOf}
                  columns={[
                    {
                      key: 'subject',
                      header: t('subject'),
                      role: 'lead',
                      cell: (plan) => (
                        <>
                          <span className="block font-semibold">
                            {localized(plan.subject.name)}
                          </span>
                          <span className="block text-caption text-ink-muted">
                            {localized(plan.class.name)}
                          </span>
                        </>
                      ),
                    },
                    {
                      key: 'status',
                      header: words('status'),
                      cell: (plan) => (
                        <span className="flex flex-wrap items-center gap-1.5 max-md:justify-end">
                          {plan.approved ? <StatusBadge status="approved" /> : null}
                          {plan.draft ? <StatusBadge status="draft" /> : null}
                          {plan.approved || plan.draft ? null : (
                            <span className="text-ink-muted">{t('notMade')}</span>
                          )}
                        </span>
                      ),
                    },
                    {
                      key: 'content',
                      header: t('content'),
                      cell: (plan) =>
                        plan.approved ? (
                          <span className="text-label">
                            {t('chapterCount', { count: plan.approved.chapters })}
                            <span className="block text-ink-muted">
                              {t('lessonCount', { count: plan.approved.lessons })}
                            </span>
                          </span>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        ),
                    },
                    {
                      key: 'progress',
                      header: t('progress'),
                      cell: (plan) =>
                        plan.sections.length === 0 ? (
                          <span className="text-ink-muted">—</span>
                        ) : (
                          <ul className="grid min-w-24 gap-2 max-md:mt-1 xl:min-w-44">
                            {plan.sections.map((item) => (
                              <li key={item.section.id} className="grid gap-1.5 pb-0.5">
                                <span className="flex justify-between gap-3 text-caption">
                                  <span className="text-ink-secondary">
                                    {lookup.name(item.section.id)}
                                  </span>
                                  <span className="font-semibold tabular-nums">
                                    {t('percent', { value: format.number(item.percent) })}
                                  </span>
                                </span>
                                <ProgressBar percent={item.percent} expected={item.expected} />
                                {item.behind > 0 ? (
                                  <span className="text-caption text-warning">
                                    {t('behind', { count: item.behind })}
                                  </span>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        ),
                    },
                    {
                      key: 'action',
                      header: words('actions'),
                      role: 'action',
                      align: 'end',
                      cell: (plan) => {
                        const name = `${localized(plan.class.name)}, ${localized(plan.subject.name)}`;
                        return (
                          <span className="flex flex-wrap gap-2 md:justify-end">
                            {plan.draft
                              ? open(plan.draft.id, t('openDraft'), name, Boolean(plan.approved))
                              : null}
                            {plan.approved ? open(plan.approved.id, t('open'), name) : null}
                            {plan.mayStart && !plan.approved ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                className="max-md:w-full"
                                loading={start.isPending && starting === keyOf(plan)}
                                onClick={() => {
                                  setStarting(keyOf(plan));
                                  start.mutate(plan, {
                                    onSuccess: ({ id }) => router.push(`${base}/${id}`),
                                    onError: (error) => toast.error(refusal(error) ?? ''),
                                  });
                                }}
                              >
                                <FilePlus2 aria-hidden />
                                {t('start')}
                                <span className="sr-only">: {name}</span>
                              </Button>
                            ) : null}
                          </span>
                        );
                      },
                    },
                  ]}
                />
              )}
              <p className="border-t border-line px-4 py-3 text-caption text-ink-muted md:px-6">
                {t('rule')}
              </p>
            </>
          );
        }}
      </QueryView>
    </Card>
  );
}
