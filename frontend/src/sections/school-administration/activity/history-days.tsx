'use client';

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
import type { AuditAction, StudentHistoryEntry } from '@/api/types';
import { Disclosure } from '@/design-system/components/collapsible';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChangeWords } from './use-change-words';

const actionIcons: Record<AuditAction, LucideIcon> = {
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

export const auditActions = Object.keys(actionIcons) as AuditAction[];

/** One thing that happened. The school's own history also says which record and which school. */
export type HistoryItem = StudentHistoryEntry & { institution?: { en: string; bn: string } };

/** Grouped by day, because "what happened on Monday" is how people look back. */
export function HistoryDays({ items }: { items: readonly HistoryItem[] }) {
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

function Entry({ item }: { item: HistoryItem }) {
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
          {[
            names(item.resource),
            localized(item.actor),
            item.institution && localized(item.institution),
          ]
            .filter(Boolean)
            .join(' · ')}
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

function Changes({ item }: { item: HistoryItem }) {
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
