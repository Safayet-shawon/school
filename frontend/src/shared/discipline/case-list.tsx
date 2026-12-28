'use client';

import { ChevronRight, LifeBuoy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AcademicReference, DisciplineCaseSummary } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import type { Lookup } from '@/shared/records/reference';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { CaseBadge, LevelMark, OverdueBadge } from './marks';
import { useCases } from './queries';
import { caseKeys, caseQueryOf, type DisciplineBase } from './query';
import { useDisciplineWords } from './use-words';

const views = ['waiting', 'follow_up', 'mine', 'resolved'] as const;

/** Every case the reader may follow. What waits for them comes first. */
export function CaseList({
  base,
  names,
}: {
  base: DisciplineBase;
  /** For offices that look after more than their own classes. */
  names?: { reference: AcademicReference; lookup: Lookup };
}) {
  const t = useTranslations('Discipline');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const words = useDisciplineWords();
  const list = useUrlList(caseKeys);
  const query = useCases(caseQueryOf(list.query));
  const { classId, shiftId } = list.values;
  const place = names
    ? [
        {
          key: 'shiftId',
          label: t('shift'),
          all: admin('allShifts'),
          options: names.lookup.options('shifts'),
        },
        {
          key: 'classId',
          label: t('class'),
          all: admin('allClasses'),
          options: names.lookup.options('classes'),
          later: true,
        },
        {
          key: 'sectionId',
          label: t('section'),
          all: t('allSections'),
          options: names.lookup.options('sections', {
            where: (item) =>
              (!classId || item.classId === classId) && (!shiftId || item.shiftId === shiftId),
          }),
          later: true,
        },
        {
          key: 'campusId',
          label: t('campus'),
          all: admin('allCampuses'),
          options: names.lookup.options('campuses'),
          later: true,
        },
        {
          key: 'yearId',
          label: admin('year'),
          all: admin('allYears'),
          options: names.reference.years.map((item) => ({
            value: item.id,
            label: names.lookup.name(item.id),
          })),
          later: true,
        },
      ]
    : [];
  return (
    <>
      <ListToolbar
        search={{ value: list.search, onChange: list.setSearch, label: t('searchCases') }}
        filters={[
          {
            key: 'view',
            label: t('show'),
            all: t('view.all'),
            options: views.map((value) => ({ value, label: t(`view.${value}`) })),
          },
          {
            key: 'level',
            label: t('levelLabel'),
            all: t('allLevels'),
            options: [1, 2, 3, 4].map((value) => ({
              value: String(value),
              label: words.level(value),
            })),
          },
          {
            key: 'state',
            label: admin('status'),
            all: admin('allStatuses'),
            options: (['open', 'resolved'] as const).map((value) => ({
              value,
              label: t(`caseState.${value}`),
            })),
            later: true,
          },
          ...place,
          { key: 'from', label: t('from'), kind: 'day' as const, later: true },
          { key: 'to', label: t('to'), kind: 'day' as const, later: true },
        ]}
        values={list.values}
        onChange={list.setValue}
        onClear={list.filtered ? list.clear : undefined}
      />
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={list.filtered}
              onClear={list.clear}
              icon={LifeBuoy}
              title={t('noCases')}
              description={t('noCasesBody')}
            />
          ) : (
            <div
              aria-busy={query.isPlaceholderData}
              className="transition-opacity aria-busy:opacity-60"
            >
              <CaseRows cases={data.items} base={base} />
              <ListPagination pageInfo={data.pageInfo} onPageChange={list.setPage} />
            </div>
          )
        }
      </QueryView>
    </>
  );
}

export function CaseRows({
  cases,
  base,
}: {
  cases: readonly DisciplineCaseSummary[];
  base: DisciplineBase;
}) {
  return (
    <ul className="divide-y divide-line">
      {cases.map((item) => (
        <CaseRow key={item.id} item={item} base={base} />
      ))}
    </ul>
  );
}

function CaseRow({ item, base }: { item: DisciplineCaseSummary; base: DisciplineBase }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const words = useDisciplineWords();
  return (
    <li>
      <Link
        href={`${base}/${item.id}`}
        className="flex items-start gap-3 px-4 py-4 transition-colors hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
      >
        <span className="grid min-w-0 flex-1 gap-1.5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-x-6">
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-semibold">{localized(item.student.name)}</span>
              <CaseBadge status={item.status} />
              {item.overdue ? <OverdueBadge /> : null}
              {item.waitsForMe ? <Badge tone="info">{t('yourTurn')}</Badge> : null}
            </span>
            <span className="block text-label text-ink-secondary">
              {words.place(item)} · {t('roll', { roll: format.number(item.student.roll) })} ·{' '}
              <span className="whitespace-nowrap">{item.reference}</span>
            </span>
            <span className="block text-label text-ink-secondary">
              {t(`category.${item.category}`)}, {dates.date(item.occurredOn)} ·{' '}
              {t(item.state === 'open' ? 'age' : 'tookDays', { count: item.ageDays })}
            </span>
          </span>
          <span className="grid gap-0.5 text-label lg:justify-items-end">
            {/* Stars stand for a case that is open. A resolved one only says how far it went. */}
            {item.state === 'open' ? (
              <LevelMark level={item.level} />
            ) : (
              <span className="font-semibold">
                {t('reached', { level: format.number(item.level) })}
              </span>
            )}
            <span className="text-ink-secondary">
              {item.reviewBy
                ? t('reviewByDate', { date: dates.date(item.reviewBy) })
                : t('caseState.resolved')}
            </span>
          </span>
        </span>
        <ChevronRight className="mt-1 size-4.5 shrink-0 text-ink-muted" aria-hidden />
      </Link>
    </li>
  );
}
