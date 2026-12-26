'use client';

import { useTranslations } from 'next-intl';
import type { AcademicReference, ReferenceItem } from '@/api/types';
import type { FilterValues, ListFilterDefinition } from '@/shared/records/list-tools';
import type { Lookup } from '@/shared/records/reference';
import { useYearFilter } from '@/shared/records/use-year-filter';

type Place = 'campusId' | 'shiftId' | 'classId' | 'groupId';

/** Year, campus, shift, class and section. Each offers only what fits the ones before it. */
export function usePlaceFilters(reference: AcademicReference, lookup: Lookup) {
  const t = useTranslations('Planning.places');
  const { filter: year } = useYearFilter(reference);
  return (values: FilterValues, only?: readonly string[]): ListFilterDefinition[] => {
    const yearId = values.yearId ?? reference.activeYearId;
    const fits = (item: ReferenceItem) =>
      item.yearId === yearId &&
      (['campusId', 'shiftId', 'classId', 'groupId'] satisfies Place[]).every(
        (key) => !values[key] || item[key] === values[key],
      );
    const all: ListFilterDefinition[] = [
      { ...year, later: true },
      {
        key: 'termId',
        label: t('term'),
        all: t('allTerms'),
        options: lookup.options('terms', { where: (item) => item.yearId === yearId }),
        later: true,
      },
      {
        key: 'campusId',
        label: t('campus'),
        all: t('allCampuses'),
        options: lookup.options('campuses'),
        later: true,
      },
      {
        key: 'shiftId',
        label: t('shift'),
        all: t('allShifts'),
        options: lookup.options('shifts'),
      },
      {
        key: 'classId',
        label: t('class'),
        all: t('allClasses'),
        options: lookup.options('classes'),
      },
      {
        key: 'groupId',
        label: t('group'),
        all: t('allGroups'),
        options: lookup.options('groups'),
        later: true,
      },
      {
        key: 'sectionId',
        label: t('section'),
        all: t('allSections'),
        options: lookup.options('sections', { where: fits, keep: values.sectionId }),
      },
    ];
    return all.filter(
      (item) =>
        (!only || only.includes(item.key)) &&
        // One campus or no groups at all leave nothing to choose.
        (item.key === 'yearId' ||
          values[item.key] ||
          (item.options?.length ?? 0) > (item.key === 'campusId' ? 1 : 0)),
    );
  };
}
