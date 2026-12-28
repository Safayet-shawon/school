'use client';

import { ListRestart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { examinationService } from '@/api/services/examinations';
import type { ResultCorrection } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { ExamBadge } from './badges';
import { useMarkText } from './marks-sheet';
import { useResultCorrections } from './queries';
import { correctionKeys, correctionQueryOf } from './query';
import { useResultNumber } from './result-parts';
import { StepButton } from './step-button';

/** Requests to correct a published result. The version that was published is never changed. */
export function CorrectionsPage() {
  const t = useTranslations('Examinations.corrections');
  const words = useTranslations('Examinations');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const list = useUrlList(correctionKeys);
  const query = useResultCorrections(correctionQueryOf(list.query));
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <Card>
        <ListToolbar
          filters={[
            {
              key: 'status',
              label: admin('status'),
              all: admin('allStatuses'),
              options: (['requested', 'approved', 'rejected'] as const).map((value) => ({
                value,
                label: words(`decision.${value}`),
              })),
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
                icon={ListRestart}
                title={t('none')}
                description={t('noneBody')}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
                <ul className="divide-y divide-line">
                  {data.items.map((item) => (
                    <Row key={item.id} item={item} />
                  ))}
                </ul>
                <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}

function Row({ item }: { item: ResultCorrection }) {
  const t = useTranslations('Examinations.corrections');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const mark = useMarkText();
  const number = useResultNumber();
  const name = localized(item.student.name);
  const decide = (decision: 'approved' | 'rejected') => (
    <StepButton
      label={t(decision === 'approved' ? 'approve' : 'reject')}
      about={name}
      variant={decision === 'approved' ? 'primary' : 'secondary'}
      title={t(decision === 'approved' ? 'approveTitle' : 'rejectTitle', { name })}
      description={t(decision === 'approved' ? 'approveBody' : 'rejectBody')}
      reason={decision === 'approved' ? 'optional' : 'required'}
      facts={[item.id, item.version, decision]}
      send={(note, submissionKey) =>
        examinationService.decideCorrection(item.id, {
          version: item.version,
          submissionKey,
          decision,
          note,
        })
      }
    />
  );
  return (
    <li className="grid gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{name}</span>
          <ExamBadge kind="decision" value={item.status} />
        </p>
        <p className="text-label text-ink-secondary">
          {localized(item.section.name)} · {localized(item.exam.name)} ·{' '}
          {t('version', { number: format.number(item.resultVersion) })}
        </p>
        <p className="mt-1">
          {localized(item.subject.name)}, {localized(item.component)}:{' '}
          <span className="font-semibold">
            {t('fromTo', { before: mark(item.before), after: mark(item.after) })}
          </span>
        </p>
        {item.effect ? (
          <p className="text-label">
            {t('effect', {
              before: `${number(item.effect.gpaBefore, 2)} (${item.effect.gradeBefore ?? t('noGrade')})`,
              after: `${number(item.effect.gpaAfter, 2)} (${item.effect.gradeAfter ?? t('noGrade')})`,
            })}
          </p>
        ) : null}
        <p className="mt-1 text-label text-ink-secondary">
          {t('askedBy', { name: localized(item.requestedBy), at: moment(item.requestedAt) })}{' '}
          {item.reason}
        </p>
        {item.decidedBy && item.decidedAt ? (
          <p className="text-label text-ink-secondary">
            {t('decidedBy', { name: localized(item.decidedBy), at: moment(item.decidedAt) })}{' '}
            {item.note}
          </p>
        ) : null}
        {item.newVersion ? (
          <p className="text-label font-semibold">
            {t('madeVersion', { number: format.number(item.newVersion) })}
          </p>
        ) : null}
      </div>
      {item.mayDecide ? (
        <div className="flex flex-wrap gap-2">
          {decide('approved')}
          {decide('rejected')}
        </div>
      ) : null}
    </li>
  );
}
