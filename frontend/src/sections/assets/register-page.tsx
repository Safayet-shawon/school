'use client';

import { Armchair, Plus, Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import type { AssetQuery } from '@/api/services/assets';
import type { Asset, AssetMethod } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import type { Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCanAnywhere } from '@/platform/workspace-context';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import type { ListFilterDefinition } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { ExportButton } from './export-button';
import {
  AssetName,
  AssetStatusBadge,
  ListCard,
  useAssetChoices,
  useAssetPath,
  useCustodianName,
  usePlaceName,
} from './parts';
import { useAssets, useAssetSetup } from './queries';
import { registerKeys } from './views';

export const methodKeys: readonly AssetMethod[] = [
  'procurement',
  'earlier_purchase',
  'donation',
  'government',
  'other',
];

/** The same filters for the register and for its printed form. */
export function useRegisterFilters(campusId?: string): ListFilterDefinition[] {
  const t = useTranslations('Assets');
  const named = useNamed();
  const choices = useAssetChoices();
  const can = useCanAnywhere();
  const setup = useAssetSetup().data;
  const rooms = setup?.rooms.filter((room) => !campusId || room.campusId === campusId);
  const sorts = ['tag', 'name', 'newest', 'value'] as const;
  return [
    {
      key: 'status',
      label: t('common.status'),
      all: t('common.allStatuses'),
      options: choices.statuses,
    },
    {
      key: 'categoryId',
      label: t('common.category'),
      all: t('common.allCategories'),
      options: named(setup?.categories),
    },
    {
      key: 'department',
      label: t('common.department'),
      all: t('common.allDepartments'),
      options: choices.departments,
      later: true,
    },
    {
      key: 'custody',
      label: t('register.custody'),
      all: t('register.allCustody'),
      options: (['assigned', 'unassigned'] as const).map((value) => ({
        value,
        label: t(`register.${value}`),
      })),
      later: true,
    },
    {
      key: 'campusId',
      label: t('common.campus'),
      all: t('common.allCampuses'),
      options: named(setup?.campuses),
      later: true,
    },
    {
      key: 'roomId',
      label: t('common.room'),
      all: t('common.allRooms'),
      options: named(rooms),
      later: true,
    },
    {
      key: 'condition',
      label: t('common.condition'),
      all: t('common.allConditions'),
      options: choices.conditions,
      later: true,
    },
    {
      key: 'method',
      label: t('register.method'),
      all: t('register.allMethods'),
      options: methodKeys.map((value) => ({ value, label: t(`method.${value}`) })),
      later: true,
    },
    {
      key: 'verification',
      label: t('register.verification'),
      all: t('register.allVerification'),
      options: [{ value: 'due', label: t('register.due') }],
      later: true,
    },
    {
      key: 'sort',
      label: t('register.sort'),
      all: t('register.sorts.tag'),
      options: sorts
        .filter((value) => value !== 'tag' && (value !== 'value' || can('assets.costs')))
        .map((value) => ({ value, label: t(`register.sorts.${value}`) })),
      later: true,
    },
  ];
}

export function RegisterPage() {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const money = useMoney();
  const path = useAssetPath();
  const placeName = usePlaceName();
  const custodian = useCustodianName();
  const can = useCanAnywhere();
  const list = useUrlList(registerKeys);
  const filters = useRegisterFilters(list.values.campusId);
  const address = useSearchParams().toString();
  const columns: Column<Asset>[] = [
    {
      key: 'asset',
      header: t('common.asset'),
      role: 'lead',
      cell: (row) => <AssetName asset={row}> · {localized(row.category.name)}</AssetName>,
    },
    {
      key: 'status',
      header: t('common.status'),
      cell: (row) => (
        <span className="flex flex-wrap gap-1.5 max-md:justify-end">
          <AssetStatusBadge status={row.status} />
          {row.verificationDue ? <Badge tone="warning">{t('register.due')}</Badge> : null}
        </span>
      ),
    },
    { key: 'where', header: t('common.where'), cell: (row) => placeName(row.place) },
    {
      key: 'holder',
      header: t('common.holder'),
      cell: (row) => (row.custody ? custodian(row.custody) : t('common.nobody')),
    },
    ...(can('assets.costs')
      ? [
          {
            key: 'cost',
            header: t('common.cost'),
            align: 'end',
            cell: (row) =>
              row.costMinor === null ? t('common.unknownCost') : money(row.costMinor),
          } satisfies Column<Asset>,
        ]
      : []),
  ];
  const add = can('assets.manage') ? (
    <Button asChild>
      <Link href={path('/registration')}>
        <Plus aria-hidden />
        {t('register.add')}
      </Link>
    </Button>
  ) : null;
  return (
    <>
      <PageHeader
        title={t('register.title')}
        description={t('register.about')}
        action={
          <>
            <Button asChild variant="secondary">
              <Link href={path(`/register/print${address ? `?${address}` : ''}`)}>
                <Printer aria-hidden />
                {t('register.printAll')}
              </Link>
            </Button>
            {can('assets.export') ? <ExportButton report="register" query={list.query} /> : null}
            {add}
          </>
        }
      />
      <ListCard
        title={t('register.title')}
        list={list}
        query={useAssets(list.query as AssetQuery)}
        search={t('common.search')}
        filters={filters}
        empty={{
          icon: Armchair,
          title: t('register.none'),
          body: t('register.noneBody'),
          action: add,
        }}
        columns={columns}
        getKey={(row) => row.id}
      />
    </>
  );
}
