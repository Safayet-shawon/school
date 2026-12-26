'use client';

import { BookOpen, BookOpenCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AcademicReference, SubjectMapping } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { PageHeader } from '../kit/page-header';
import { PageTabs } from '../kit/page-tabs';
import type { Lookup } from '../kit/queries';
import { RecordName, RecordsPanel } from '../kit/records-panel';
import { useYearFilter } from '../kit/use-year-filter';
import { WithReference } from '../kit/with-reference';
import { sectionsFor, subjectCategories } from './subject-rules';

const SubjectForm = whenOpened(() => import('./subject-form').then((module) => module.SubjectForm));
const MappingForm = whenOpened(() => import('./mapping-form').then((module) => module.MappingForm));

export function SubjectsPage() {
  const t = useTranslations('Admin');
  const wholeSchool = useCan()('academics.view');
  return (
    <>
      <PageHeader
        title={t('subjects.title')}
        description={wholeSchool ? t('subjects.description') : t('common.partOnly')}
      />
      <WithReference>
        {(reference, lookup) =>
          wholeSchool ? (
            <PageTabs
              label={t('subjects.title')}
              tabs={[
                { value: 'subjects', label: t('subjects.title'), content: <Subjects /> },
                {
                  value: 'mappings',
                  label: t('mappings.title'),
                  content: <Mappings reference={reference} lookup={lookup} />,
                },
              ]}
            />
          ) : (
            <Mappings reference={reference} lookup={lookup} />
          )
        }
      </WithReference>
    </>
  );
}

function Subjects() {
  const t = useTranslations('Admin.subjects');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  return (
    <RecordsPanel
      resource="subjects"
      title={t('title')}
      icon={BookOpen}
      addLabel={t('add')}
      searchLabel={t('search')}
      empty={t('empty')}
      nameOf={(row) => localized(row.name)}
      Form={SubjectForm}
      filters={[
        {
          key: 'category',
          label: words('category'),
          all: words('allCategories'),
          options: subjectCategories.map((value) => ({ value, label: t(`cat_${value}`) })),
        },
      ]}
      columns={[
        {
          key: 'name',
          header: t('name'),
          role: 'lead',
          cell: (row) => <RecordName name={localized(row.name)} code={row.code} />,
        },
        {
          key: 'category',
          header: words('category'),
          cell: (row) => t(`cat_${row.category}`),
        },
        { key: 'format', header: t('format'), cell: (row) => t(`format_${row.format}`) },
        {
          key: 'marks',
          header: t('marks'),
          cell: (row) =>
            row.format === 'both'
              ? t('marksBoth', {
                  theory: format.number(row.theoryMarks),
                  practical: format.number(row.practicalMarks),
                })
              : format.number(row.theoryMarks + row.practicalMarks),
        },
      ]}
    />
  );
}

function Mappings({ reference, lookup }: { reference: AcademicReference; lookup: Lookup }) {
  const t = useTranslations('Admin');
  const format = useFormat();
  const year = useYearFilter(reference);
  const audience = (row: SubjectMapping) => {
    const ids = row.sectionIds.length > 0 ? row.sectionIds : row.groupIds;
    return ids.map(lookup.name).filter(Boolean).join(', ') || t('mappings.everyone');
  };
  return (
    <RecordsPanel
      resource="mappings"
      title={t('mappings.title')}
      icon={BookOpenCheck}
      addLabel={t('mappings.add')}
      searchLabel={t('mappings.search')}
      empty={t('mappings.empty')}
      nameOf={(row) => `${lookup.name(row.subjectId)}, ${lookup.name(row.classId)}`}
      initial={year.initial}
      mayAdd={year.isOpen}
      Form={MappingForm}
      filters={[
        year.filter,
        {
          key: 'classId',
          label: t('classes.name'),
          all: t('common.allClasses'),
          options: lookup.options('classes'),
        },
      ]}
      columns={[
        {
          key: 'subject',
          header: t('subjects.name'),
          role: 'lead',
          cell: (row) => (
            <RecordName name={lookup.name(row.subjectId)} code={lookup.name(row.classId)} />
          ),
        },
        {
          key: 'requirement',
          header: t('mappings.requirement'),
          cell: (row) => (
            <Badge tone={row.requirement === 'compulsory' ? 'info' : 'neutral'}>
              {t(`mappings.${row.requirement}`)}
            </Badge>
          ),
        },
        { key: 'who', header: t('mappings.who'), cell: audience },
        {
          key: 'teachers',
          header: t('mappings.teachers'),
          cell: (row) => {
            const total = sectionsFor(reference, row).length;
            return total === 0 ? (
              <span className="text-ink-muted">{t('mappings.noSections')}</span>
            ) : (
              t('mappings.teachersCount', {
                count: format.number(row.teachers.length),
                total: format.number(total),
              })
            );
          },
        },
      ]}
    />
  );
}
