'use client';

import { BadgeCheck, UserRoundCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { disciplineService } from '@/api/services/discipline';
import type { ClearanceReview } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { ReasonDialog } from '@/shared/records/reason-dialog';
import type { Lookup } from '@/shared/records/reference';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { ClearanceBadge, LevelMark } from './marks';
import { useClearance, useDisciplineOverview, useSubmissionKey } from './queries';
import { clearanceKeys, clearanceQueryOf } from './query';

type Step = 'review' | 'clear' | 'restrict' | 'override';

const states = [
  'review_required',
  'decision_pending',
  'restricted',
  'cleared_by_override',
  'clear',
] as const;

/**
 * Students whose cases ask for a second look. A person decides about each of them. Nothing here
 * keeps anybody from an examination.
 */
export function ClearancePage() {
  const t = useTranslations('Discipline.clearance');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <Alert tone="info" title={t('never')} className="mb-4" />
      <WithReference>{(_, lookup) => <List lookup={lookup} />}</WithReference>
    </>
  );
}

function List({ lookup }: { lookup: Lookup }) {
  const t = useTranslations('Discipline');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const list = useUrlList(clearanceKeys);
  const query = useClearance(clearanceQueryOf(list.query));
  const rules = useDisciplineOverview().data?.warnings;
  const [asked, setAsked] = useState<{
    key: number;
    open: boolean;
    step: Step;
    review: ClearanceReview | null;
  }>({ key: 0, open: false, step: 'review', review: null });
  return (
    <Card>
      <ListToolbar
        search={{ value: list.search, onChange: list.setSearch, label: t('searchStudents') }}
        filters={[
          {
            key: 'state',
            label: admin('status'),
            all: admin('allStatuses'),
            options: states.map((value) => ({ value, label: t(`clearanceState.${value}`) })),
          },
          {
            key: 'shiftId',
            label: t('shift'),
            all: admin('allShifts'),
            options: lookup.options('shifts'),
          },
          {
            key: 'classId',
            label: t('class'),
            all: admin('allClasses'),
            options: lookup.options('classes'),
          },
        ]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      />
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={UserRoundCheck}
              title={t('clearance.none')}
              description={t('clearance.noneBody')}
            />
          ) : (
            <div
              aria-busy={query.isPlaceholderData}
              className="transition-opacity aria-busy:opacity-60"
            >
              <ul className="divide-y divide-line">
                {data.items.map((review) => (
                  <Row
                    key={review.student.id}
                    review={review}
                    restricts={rules?.allowRestriction ?? false}
                    ask={(step) =>
                      setAsked(({ key }) => ({ key: key + 1, open: true, step, review }))
                    }
                  />
                ))}
              </ul>
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </div>
          )
        }
      </QueryView>
      {asked.review ? (
        <Decision
          key={asked.key}
          open={asked.open}
          onOpenChange={(open) => setAsked((now) => ({ ...now, open }))}
          step={asked.step}
          review={asked.review}
        />
      ) : null}
    </Card>
  );
}

function Row({
  review,
  restricts,
  ask,
}: {
  review: ClearanceReview;
  restricts: boolean;
  ask: (step: Step) => void;
}) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const { student, section, may, history } = review;
  const name = localized(student.name);
  const steps = (['clear', 'review', 'restrict', 'override'] as const).filter((step) => may[step]);
  return (
    <li className="grid gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-x-6">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-semibold">{name}</span>
          <ClearanceBadge state={review.state} />
        </p>
        <p className="text-label text-ink-secondary">
          {localized(section.name)} · {t('roll', { roll: format.number(student.roll) })} ·{' '}
          {t('activeCases', { count: review.activeCases })}
        </p>
        <LevelMark level={review.level} className="mt-1 text-label" />
        <p className="mt-1 text-label text-ink-secondary">{t(`clearanceWhy.${review.state}`)}</p>
        {review.state === 'decision_pending' && !restricts ? (
          <p className="text-label text-ink-secondary">{t('clearance.noRestriction')}</p>
        ) : null}
        {history.length > 0 ? (
          <details className="mt-2">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-label font-semibold text-primary md:min-h-8">
              {t('clearance.history', { count: history.length })}
            </summary>
            <ol className="mt-1 grid gap-2">
              {history.map((item) => (
                <li key={item.at + item.kind} className="border-l-2 border-line pl-3 text-label">
                  <span className="font-semibold">{t(`clearanceStep.${item.kind}`)}</span>
                  <span className="block text-ink-secondary">
                    {localized(item.by)}, {moment(item.at)} ·{' '}
                    {t('underPolicy', { number: format.number(item.policyRevision) })}
                  </span>
                  {item.reason}
                </li>
              ))}
            </ol>
          </details>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2 empty:hidden">
        {steps.map((step, index) => (
          <Button
            key={step}
            variant={index === 0 ? 'primary' : 'secondary'}
            onClick={() => ask(step)}
          >
            {step === 'clear' ? <BadgeCheck aria-hidden /> : null}
            {t(`clearance.${step}`)}
            <span className="sr-only">: {name}</span>
          </Button>
        ))}
      </div>
    </li>
  );
}

function Decision({
  open,
  onOpenChange,
  step,
  review: { student, version },
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  step: Step;
  review: ClearanceReview;
}) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const refusal = useRefusal();
  const keyFor = useSubmissionKey();
  const save = useChange((reason: string) => {
    const body = { version, reason, submissionKey: keyFor([step, version, reason]) };
    if (step === 'review') return disciplineService.startClearance(student.id, body);
    if (step === 'override') return disciplineService.overrideClearance(student.id, body);
    return disciplineService.decideClearance(student.id, { ...body, decision: step });
  });
  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`${t(`clearance.${step}`)}: ${localized(student.name)}`}
      description={t(`clearanceAbout.${step}`)}
      confirmLabel={t(`clearance.${step}`)}
      tone={step === 'restrict' ? 'danger' : 'primary'}
      reason="required"
      loading={save.isPending}
      problem={save.error ? refusal(save.error) : null}
      onConfirm={(reason) =>
        save.mutate(reason, {
          onSuccess: () => {
            onOpenChange(false);
            toast.success(t('saved'));
          },
        })
      }
    />
  );
}
