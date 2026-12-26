'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Archive,
  ArchiveRestore,
  BadgeCheck,
  Ban,
  CirclePause,
  CirclePlay,
  CircleX,
  FileUp,
  GraduationCap,
  History,
  Inbox,
  KeyRound,
  Megaphone,
  PencilLine,
  Plus,
  RefreshCw,
  Scale,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserPlus,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { auditService, type AuditQuery } from '@/api/services/administration';
import type { AuditAction, AuditRecord, AuditResource } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Disclosure } from '@/design-system/components/collapsible';
import { DateInput } from '@/design-system/components/input';
import { useLocalized } from '@/i18n/localized';
import { useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { firstPage } from '../kit/first-view';
import { ListPanel, useList } from '../kit/list-panel';
import { PageHeader } from '../kit/page-header';
import { useChangeWords } from './use-change-words';

export const actionIcons: Record<AuditAction, LucideIcon> = {
  created: Plus,
  updated: PencilLine,
  status_changed: RefreshCw,
  archived: Archive,
  restored: ArchiveRestore,
  deleted: Trash2,
  granted: ShieldCheck,
  revoked: Ban,
  suspended: CirclePause,
  reactivated: CirclePlay,
  invited: UserPlus,
  credential_reset: KeyRound,
  imported: FileUp,
  decided: Scale,
  published: Megaphone,
  assigned: UsersRound,
  submitted: Inbox,
  verified: BadgeCheck,
  rejected: CircleX,
  enrolled: GraduationCap,
  promoted: TrendingUp,
};
const actions = Object.keys(actionIcons) as AuditAction[];
const resources: readonly AuditResource[] = [
  'institution',
  'campus',
  'academic_year',
  'academic_session',
  'term',
  'shift',
  'class',
  'group',
  'section',
  'subject',
  'subject_mapping',
  'room',
  'calendar_event',
  'policy',
  'member',
  'role',
  'assignment',
  'import',
  'approval',
  'notice',
  'cover',
  'admission_cycle',
  'application',
  'enrollment_rules',
  'student',
  'enrollment',
  'guardian_link',
  'student_document',
  'promotion',
];

export function ActivityPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.activity');
  const record = useSearchParams().get('record') ?? undefined;
  return (
    <>
      <PageHeader title={nav('nav_activity')} description={t('description')} />
      {/* Another record is another list, so its filters start again. */}
      <Records key={record ?? 'all'} record={record} />
    </>
  );
}

function Records({ record }: { record: string | undefined }) {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.activity');
  const names = useTranslations('Admin.resources');
  const router = useRouter();
  const keys = useQueryKeys();
  const list = useList();
  const request = firstPage({ ...list.query, resourceId: record }) as AuditQuery;
  const query = useQuery({
    queryKey: keys.admin.audit(request),
    queryFn: ({ signal }) => auditService.list(request, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <ListPanel
      title={nav('nav_activity')}
      heading={
        record ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-primary-soft px-4 py-2.5 md:px-6">
            <p className="font-medium">{t('one')}</p>
            <Button variant="secondary" size="sm" onClick={() => router.push('/admin/activity')}>
              {t('showAll')}
            </Button>
          </div>
        ) : null
      }
      icon={History}
      empty={t('empty')}
      searchLabel={t('search')}
      list={list}
      query={query}
      filters={[
        {
          key: 'action',
          label: t('action'),
          all: t('allActions'),
          options: actions.map((value) => ({ value, label: t(`act_${value}`) })),
        },
        ...(record
          ? []
          : [
              {
                key: 'resource',
                label: t('resource'),
                all: t('allRecords'),
                options: resources.map((value) => ({ value, label: names(value) })),
              },
            ]),
      ]}
      action={
        <div className="grid gap-2.5 max-sm:w-full sm:flex">
          {(['from', 'to'] as const).map((key) => (
            <label
              key={key}
              className="grid min-w-0 grid-cols-[3.5rem_1fr] items-center gap-2 text-label sm:flex"
            >
              <span className="text-ink-secondary">{t(key)}</span>
              <DateInput
                className="min-w-0"
                value={list.values[key] ?? ''}
                onChange={(event) => list.setValue(key, event.target.value || undefined)}
              />
            </label>
          ))}
        </div>
      }
    >
      {(items) => <Days items={items} />}
    </ListPanel>
  );
}

/** Grouped by day, because "what happened on Monday" is how people look back. */
function Days({ items }: { items: readonly AuditRecord[] }) {
  const format = useFormat();
  const days = Map.groupBy(items, (item) => format.dateTime(new Date(item.at), 'fullDate'));
  return [...days].map(([day, records]) => (
    <section key={day} aria-label={day}>
      <h2 className="border-b border-line bg-canvas px-4 py-2 text-label font-semibold text-ink-secondary md:px-6">
        {day}
      </h2>
      <ul className="divide-y divide-line border-b border-line">
        {records.map((item) => (
          <Entry key={item.id} item={item} />
        ))}
      </ul>
    </section>
  ));
}

function Entry({ item }: { item: AuditRecord }) {
  const t = useTranslations('Admin.activity');
  const names = useTranslations('Admin.resources');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const Icon = actionIcons[item.action];
  return (
    <li className="grid grid-cols-[2.25rem_1fr] gap-x-3 px-4 py-3.5 md:px-6">
      <span className="grid size-9 place-items-center rounded-control bg-primary-soft text-primary">
        <Icon className="size-4.5" aria-hidden />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <p className="font-semibold">
            {t(`act_${item.action}`)}: {localized(item.resourceName)}
          </p>
          <time dateTime={item.at} className="text-label text-ink-muted">
            {format.dateTime(new Date(item.at), 'time')}
          </time>
        </div>
        <p className="text-label text-ink-secondary">
          {names(item.resource)} · {localized(item.actor)} · {localized(item.institution)}
        </p>
        {item.reason ? (
          <p className="mt-1 text-label">
            <span className="font-semibold">{words('reason')}:</span> {item.reason}
          </p>
        ) : null}
        {item.changes.length > 0 ? (
          <Disclosure
            title={t('changes', { count: item.changes.length })}
            triggerClassName="w-auto justify-start gap-1.5 text-label text-primary"
          >
            <Changes item={item} />
          </Disclosure>
        ) : null}
      </div>
    </li>
  );
}

function Changes({ item }: { item: AuditRecord }) {
  const t = useTranslations('Admin.activity');
  const words = useChangeWords();
  const nothing = <span className="text-ink-muted">{t('nothing')}</span>;
  return (
    <table className="mb-1 w-full table-fixed border-collapse text-left text-label">
      <caption className="sr-only">{t('changes', { count: item.changes.length })}</caption>
      <thead>
        <tr className="border-b border-line text-caption text-ink-secondary">
          {(['field', 'before', 'after'] as const).map((key) => (
            <th key={key} scope="col" className="py-1.5 pr-3 font-semibold">
              {t(key)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {item.changes.map(({ field, before, after }, index) => (
          <tr
            key={`${field}-${index}`}
            className="border-b border-line align-top wrap-anywhere last:border-b-0"
          >
            <th scope="row" className="py-1.5 pr-3 font-medium">
              {words.field(field)}
            </th>
            <td className="py-1.5 pr-3 text-ink-secondary">
              {words.value(field, before) ?? nothing}
            </td>
            <td className="py-1.5 pr-3">{words.value(field, after) ?? nothing}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
