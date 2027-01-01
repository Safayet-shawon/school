'use client';

import { FlaskConical } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { CommunicationNotice, CommunicationReach, LocalizedText } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { StatusBadge } from '@/shared/records/status-badge';

export function useHubPath() {
  const { workspace } = useWorkspace();
  return (path = '') => `/${workspace.slug}/communications${path}`;
}

/** The two lists of this area. They are pages of their own, so each can be linked to. */
export function HubTabs({ current }: { current: 'notices' | 'history' }) {
  const t = useTranslations('Leadership.hub');
  const path = useHubPath();
  return (
    <nav aria-label={t('title')} className="mb-4 flex gap-1 border-b border-line">
      {(
        [
          ['notices', path()],
          ['history', path('/history')],
        ] as const
      ).map(([key, href]) => (
        <Link
          key={key}
          href={href}
          aria-current={key === current ? 'page' : undefined}
          className="inline-flex h-11 items-center border-b-2 border-transparent px-3 text-label font-semibold text-ink-secondary hover:text-ink aria-[current=page]:border-primary aria-[current=page]:text-primary"
        >
          {t(`tab_${key}`)}
        </Link>
      ))}
    </nav>
  );
}

/** Stands wherever somebody could think that a real message leaves the school. */
export function SimulatedNote() {
  const t = useTranslations('Leadership.hub');
  return (
    <div
      role="note"
      className="mb-4 flex items-start gap-3 rounded-control border border-dashed border-warning bg-warning-soft px-4 py-3"
    >
      <FlaskConical className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
      <div>
        <p className="font-semibold">{t('simulated')}</p>
        <p className="text-label text-ink-secondary">{t('simulatedBody')}</p>
      </div>
    </div>
  );
}

export function StageBadge({ stage }: { stage: CommunicationNotice['stage'] }) {
  return <StatusBadge status={stage === 'in_review' ? 'under_review' : stage} />;
}

/** "Guardians: Class 9, 10-A" or only "Staff" when nothing narrows it. */
export function useAddressee() {
  const t = useTranslations('Notices');
  const roles = useTranslations('Admin.roles.names');
  const localized = useLocalized();
  return (notice: Pick<CommunicationNotice, 'audience' | 'targets' | 'roles'>) => {
    const narrowed = [...notice.targets.map(localized), ...notice.roles.map((role) => roles(role))];
    const audience = t(`audience_${notice.audience}`);
    return narrowed.length > 0 ? `${audience}: ${narrowed.join(', ')}` : audience;
  };
}

/** How many people a notice reaches, and how many of them want a message on each channel. */
export function Reach({ reach }: { reach: CommunicationReach }) {
  const t = useTranslations('Leadership.hub');
  const format = useFormat();
  const groups = (['students', 'guardians', 'staff'] as const).filter((key) => reach[key] > 0);
  return (
    <div>
      <p className="font-semibold">{t('reach', { count: reach.people })}</p>
      {groups.length > 0 ? (
        <p className="text-label text-ink-secondary">
          {groups.map((key) => t(`reach_${key}`, { count: reach[key] })).join(' · ')}
        </p>
      ) : (
        <p className="text-label text-ink-secondary">{t('reachNobody')}</p>
      )}
      {reach.channels.length > 0 && reach.people > 0 ? (
        <ul className="mt-2 grid gap-1 text-label">
          {reach.channels.map(({ channel, reached, off }) => (
            <li key={channel}>
              <span className="font-medium">{t(`channel_${channel}`)}</span>:{' '}
              {t('channelReach', { reached: format.number(reached), off: format.number(off) })}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** The notice as people will read it, in both languages side by side. */
export function NoticePreview({
  title,
  body,
  important,
}: {
  title: LocalizedText;
  body: LocalizedText;
  important: boolean;
}) {
  const t = useTranslations('Leadership.hub');
  const notices = useTranslations('Notices');
  const common = useTranslations('Common');
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {(['bn', 'en'] as const).map((language) => (
        <div key={language} className="rounded-control border border-line p-4">
          <p className="mb-2 text-caption font-semibold text-ink-secondary">
            {common(language === 'bn' ? 'inBangla' : 'inEnglish')}
          </p>
          <div lang={language} className="wrap-anywhere">
            <p className="font-semibold">
              {title[language].trim() || (
                <span className="font-normal text-ink-muted">{t('missingTitle')}</span>
              )}
            </p>
            <p className="mt-1 text-label whitespace-pre-line text-ink-secondary">
              {body[language].trim() || t('missingBody')}
            </p>
          </div>
          {important ? (
            <div className="mt-2">
              <Badge tone="danger">{notices('important')}</Badge>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
