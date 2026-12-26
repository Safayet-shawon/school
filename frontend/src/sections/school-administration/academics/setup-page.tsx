'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CircleCheck, CircleDashed } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { recordsService } from '@/api/services/records';
import type { AcademicReadiness, AcademicReference } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useFormat } from '@/i18n/use-format';
import { Link } from '@/i18n/navigation';
import { useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { PageHeader } from '../kit/page-header';
import type { Lookup } from '../kit/queries';
import { WithReference } from '../kit/with-reference';

type Item = AcademicReadiness['items'][number];

const paths: Record<Item['key'], string> = {
  year: '/admin/years',
  terms: '/admin/years',
  shifts: '/admin/shifts',
  classes: '/admin/classes',
  class_teachers: '/admin/classes',
  section_rooms: '/admin/classes',
  subject_mappings: '/admin/subjects?tab=mappings',
  subject_teachers: '/admin/subjects?tab=mappings',
  calendar: '/admin/calendar',
  policies: '/admin/policies',
};

export function SetupPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.setup');
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.admin.readiness,
    queryFn: ({ signal }) => recordsService.readiness(signal),
  });
  return (
    <div className="max-w-4xl">
      <PageHeader title={nav('nav_setup')} description={t('description')} />
      <WithReference>
        {(reference, lookup) => (
          <QueryView query={query} loading={<SkeletonRows rows={8} label={common('loading')} />}>
            {(report) => <Checklist report={report} reference={reference} lookup={lookup} />}
          </QueryView>
        )}
      </WithReference>
    </div>
  );
}

function Checklist({
  report,
  lookup,
}: {
  report: AcademicReadiness;
  reference: AcademicReference;
  lookup: Lookup;
}) {
  const t = useTranslations('Admin.setup');
  const format = useFormat();
  const done = report.items.filter((item) => item.missing === 0).length;
  const next = report.items.find((item) => item.missing > 0);
  return (
    <div className="grid grid-cols-1 gap-4">
      <section className="meridian-field on-signature flex flex-wrap items-center justify-between gap-5 rounded-card px-5 py-5 text-white [--sun-x:90%] [--sun-y:-30%] md:px-6">
        <div className="min-w-0 flex-1 basis-72">
          <p className="text-label text-signature-ink">
            {report.yearId ? t('forYear', { year: lookup.name(report.yearId) }) : t('noYear')}
          </p>
          <h2 className="text-heading font-semibold">
            {next
              ? t('ready', {
                  done: format.number(done),
                  total: format.number(report.items.length),
                })
              : t('complete')}
          </h2>
          <ol aria-hidden className="mt-3 flex gap-1.5">
            {report.items.map((item) => (
              <li
                key={item.key}
                className={cn(
                  'h-1.5 flex-1 rounded-full',
                  item.missing === 0 ? 'bg-white' : 'bg-signature-line',
                )}
              />
            ))}
          </ol>
        </div>
        {next ? (
          <Button
            asChild
            variant="inverse"
            // The name of the next step can be longer than a phone is wide.
            className="h-auto min-h-11 max-w-full shrink py-2 text-left whitespace-normal"
          >
            <Link href={paths[next.key]}>
              {t('next')}: {t(`item_${next.key}`)}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        ) : (
          <p className="text-signature-ink">{t('completeBody')}</p>
        )}
      </section>
      <Card>
        <ul className="divide-y divide-line">
          {report.items.map((item) => {
            const ready = item.missing === 0;
            const Icon = ready ? CircleCheck : CircleDashed;
            return (
              <li key={item.key}>
                <Link
                  href={paths[item.key]}
                  className="group flex min-h-16 items-center gap-4 px-4 py-3 transition-colors first:rounded-t-card hover:bg-canvas md:px-6"
                >
                  <Icon
                    className={cn('size-6 shrink-0', ready ? 'text-success' : 'text-warning')}
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium group-hover:text-primary">
                      {t(`item_${item.key}`)}
                    </span>
                    <span className="block text-label text-ink-muted">
                      {ready
                        ? t('done')
                        : item.missing === item.total
                          ? t('todo')
                          : t('missing', {
                              missing: format.number(item.missing),
                              total: format.number(item.total),
                            })}
                    </span>
                  </span>
                  {!ready && item.total > 1 ? (
                    <span aria-hidden className="h-1.5 w-24 rounded-full bg-sunken max-sm:hidden">
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${((item.total - item.missing) / item.total) * 100}%` }}
                      />
                    </span>
                  ) : null}
                  <ArrowRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
