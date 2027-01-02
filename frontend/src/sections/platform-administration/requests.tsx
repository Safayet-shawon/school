'use client';

import { Check, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { platformService as service } from '@/api/services/platform';
import type { PlatformDataRequest, PlatformLifecycleRequest } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useMoment } from '@/shared/records/use-moment';
import { RequestBadge, StateBadge, Step, TenantLink } from './parts';

interface Decided {
  requestedBy: string;
  at: string;
  row: Pick<PlatformLifecycleRequest, 'decidedAt' | 'decidedBy' | 'note'>;
}

function Trail({ requestedBy, at, row }: Decided) {
  const t = useTranslations('Platform.requests');
  const localized = useLocalized();
  const moment = useMoment();
  return (
    <div className="text-label text-ink-secondary">
      <p>{t('asked', { name: requestedBy, at: moment(at) })}</p>
      {row.decidedAt && row.decidedBy ? (
        <p>{t('decided', { name: localized(row.decidedBy.name), at: moment(row.decidedAt) })}</p>
      ) : null}
      {row.note ? <p className="wrap-anywhere">“{row.note}”</p> : null}
    </div>
  );
}

/** Somebody else decides. The person who asked sees only that the request waits. */
function Decision<T>({
  row,
  about,
  send,
  approveBody,
}: {
  row: { id: string; version: number; mayDecide: boolean; status: string };
  about: string;
  approveBody: string;
  send: (decision: 'approved' | 'rejected', note: string, key: string) => Promise<T>;
}) {
  const t = useTranslations('Platform.requests');
  if (row.status !== 'pending') return null;
  if (!row.mayDecide) {
    return <p className="text-label text-ink-secondary">{t('waitsForOther')}</p>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Step
        label={t('approve')}
        about={about}
        icon={<Check aria-hidden />}
        title={t('approveTitle')}
        description={approveBody}
        reason="optional"
        facts={[row.id, row.version, 'approved']}
        send={(note, key) => send('approved', note, key)}
        done={t('approved')}
      />
      <Step
        label={t('reject')}
        about={about}
        icon={<X aria-hidden />}
        variant="secondary"
        tone="danger"
        title={t('rejectTitle')}
        description={t('rejectBody')}
        reason="required"
        facts={[row.id, row.version, 'rejected']}
        send={(note, key) => send('rejected', note, key)}
        done={t('rejected')}
      />
    </div>
  );
}

export function LifecycleEntry({ row, named }: { row: PlatformLifecycleRequest; named?: boolean }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const name = localized(row.tenant.name);
  return (
    <article className="grid gap-2">
      {named ? <TenantLink tenant={{ ...row.tenant }} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        <StateBadge state={row.from} />
        <span aria-hidden>→</span>
        <span className="sr-only">{t('requests.to')}</span>
        <StateBadge state={row.to} />
        <RequestBadge status={row.status} />
      </div>
      <p className="wrap-anywhere">{row.reason}</p>
      <Trail requestedBy={localized(row.requestedBy.name)} at={row.requestedAt} row={row} />
      <Decision
        row={row}
        about={`${name}, ${t(`state.${row.to}`)}`}
        approveBody={t(`requests.effect.${row.to}`, { name })}
        send={(decision, note, submissionKey) =>
          service.decideLifecycle(row.id, { version: row.version, submissionKey, decision, note })
        }
      />
    </article>
  );
}

export function DataRequestEntry({ row, named }: { row: PlatformDataRequest; named?: boolean }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const name = localized(row.tenant.name);
  return (
    <article className="grid gap-2">
      {named ? <TenantLink tenant={row.tenant} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">{t(`requestKind.${row.kind}`)}</p>
        <span className="text-label text-ink-secondary">{row.number}</span>
        <RequestBadge status={row.status} />
      </div>
      <p className="wrap-anywhere">{row.reason}</p>
      <div className="text-label text-ink-secondary">
        <p className="wrap-anywhere">{t('requests.requester', { name: row.requester })}</p>
        {row.retentionMonths === null ? null : (
          <p>{t('requests.months', { count: row.retentionMonths })}</p>
        )}
      </div>
      <Trail requestedBy={localized(row.loggedBy.name)} at={row.loggedAt} row={row} />
      {row.outcome ? (
        <p className="rounded-control bg-canvas px-3 py-2 text-label">
          {t(`requests.outcome.${row.outcome}`)}
        </p>
      ) : null}
      <Decision
        row={row}
        about={`${name}, ${t(`requestKind.${row.kind}`)}`}
        approveBody={t(`requests.dataEffect.${row.kind}`, { name })}
        send={(decision, note, submissionKey) =>
          service.decideDataRequest(row.id, { version: row.version, submissionKey, decision, note })
        }
      />
    </article>
  );
}
