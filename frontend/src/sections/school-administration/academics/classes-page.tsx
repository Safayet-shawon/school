'use client';

import { Armchair, GraduationCap, Shapes } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AcademicReference } from '@/api/types';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useDigits, useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { PageHeader } from '../kit/page-header';
import { PageTabs } from '../kit/page-tabs';
import type { Lookup } from '../kit/queries';
import { RecordName, RecordsPanel } from '../kit/records-panel';
import { useYearFilter } from '../kit/use-year-filter';
import { WithReference } from '../kit/with-reference';

const SectionForm = whenOpened(() => import('./section-form').then((module) => module.SectionForm));
const ClassForm = whenOpened(() => import('./class-form').then((module) => module.ClassForm));
const GroupForm = whenOpened(() => import('./group-form').then((module) => module.GroupForm));

interface PartProps {
  reference: AcademicReference;
  lookup: Lookup;
}

export function ClassesPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin');
  // Classes and groups belong to the whole school. Someone with one shift sees its sections.
  const wholeSchool = useCan()('academics.view');
  return (
    <>
      <PageHeader
        title={nav('nav_classes')}
        description={wholeSchool ? t('classes.description') : t('common.partOnly')}
      />
      <WithReference>
        {(reference, lookup) =>
          wholeSchool ? (
            <PageTabs
              label={nav('nav_classes')}
              tabs={[
                {
                  value: 'sections',
                  label: t('sections.title'),
                  content: <Sections reference={reference} lookup={lookup} />,
                },
                {
                  value: 'classes',
                  label: t('classes.title'),
                  content: <Classes lookup={lookup} />,
                },
                { value: 'groups', label: t('groups.title'), content: <Groups /> },
              ]}
            />
          ) : (
            <Sections reference={reference} lookup={lookup} />
          )
        }
      </WithReference>
    </>
  );
}

function Sections({ reference, lookup }: PartProps) {
  const t = useTranslations('Admin');
  const digits = useDigits();
  const format = useFormat();
  const localized = useLocalized();
  const year = useYearFilter(reference);
  const nameOf = (row: { id: string; name: { en: string; bn: string } }) =>
    lookup.name(row.id) || localized(row.name);
  return (
    <RecordsPanel
      resource="sections"
      title={t('sections.title')}
      icon={Armchair}
      addLabel={t('sections.add')}
      searchLabel={t('sections.search')}
      empty={t('sections.empty')}
      emptyBody={t('sections.emptyBody')}
      nameOf={nameOf}
      initial={year.initial}
      mayAdd={year.isOpen}
      Form={SectionForm}
      filters={[
        year.filter,
        {
          key: 'classId',
          label: t('classes.name'),
          all: t('common.allClasses'),
          options: lookup.options('classes'),
        },
        {
          key: 'shiftId',
          label: t('sections.shift'),
          all: t('common.allShifts'),
          options: lookup.options('shifts'),
        },
      ]}
      columns={[
        {
          key: 'name',
          header: t('sections.name'),
          role: 'lead',
          cell: (row) => (
            <RecordName name={nameOf(row)} code={lookup.name(row.groupId) || undefined} />
          ),
        },
        { key: 'shift', header: t('sections.shift'), cell: (row) => lookup.name(row.shiftId) },
        {
          key: 'teacher',
          header: t('sections.teacher'),
          cell: (row) => lookup.name(row.classTeacherId) || <Missing />,
        },
        {
          key: 'room',
          header: t('sections.room'),
          cell: (row) => (row.roomId ? digits(lookup.name(row.roomId)) : <Missing />),
        },
        {
          key: 'capacity',
          header: t('common.capacity'),
          align: 'end',
          cell: (row) => format.number(row.capacity),
        },
      ]}
    />
  );
}

function Missing() {
  const t = useTranslations('Admin.common');
  return <span className="text-ink-muted">{t('notSet')}</span>;
}

function Classes({ lookup }: { lookup: Lookup }) {
  const t = useTranslations('Admin.classes');
  const localized = useLocalized();
  const format = useFormat();
  return (
    <RecordsPanel
      resource="classes"
      title={t('title')}
      icon={GraduationCap}
      addLabel={t('add')}
      searchLabel={t('search')}
      empty={t('empty')}
      nameOf={(row) => localized(row.name)}
      Form={ClassForm}
      columns={[
        {
          key: 'name',
          header: t('name'),
          role: 'lead',
          cell: (row) => <RecordName name={localized(row.name)} code={row.code} />,
        },
        { key: 'level', header: t('level'), cell: (row) => format.number(row.level) },
        {
          key: 'groups',
          header: t('groups'),
          cell: (row) =>
            row.groupIds.length > 0 ? (
              row.groupIds.map(lookup.name).filter(Boolean).join(', ')
            ) : (
              <span className="text-ink-muted">{t('noGroups')}</span>
            ),
        },
      ]}
    />
  );
}

function Groups() {
  const t = useTranslations('Admin.groups');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  return (
    <RecordsPanel
      resource="groups"
      title={t('title')}
      icon={Shapes}
      addLabel={t('add')}
      empty={t('empty')}
      emptyBody={t('emptyBody')}
      nameOf={(row) => localized(row.name)}
      Form={GroupForm}
      columns={[
        {
          key: 'name',
          header: t('name'),
          role: 'lead',
          cell: (row) => <RecordName name={localized(row.name)} code={row.code} />,
        },
        {
          key: 'uses',
          header: words('usedBy'),
          cell: (row) => words('usesCount', { count: row.dependents }),
        },
      ]}
    />
  );
}
