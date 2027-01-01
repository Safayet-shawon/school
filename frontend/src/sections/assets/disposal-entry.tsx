'use client';

import { Check, PackageMinus, Undo2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { assetsService as service } from '@/api/services/assets';
import type { AssetDisposal } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { useMoney } from '@/shared/finance/use-money';
import { useMoment } from '@/shared/records/use-moment';
import { AssetName, DisposalBadge, Step } from './parts';

/** A request with everything the decision needs, and the steps that are open to this person. */
export function DisposalEntry({ row, bare }: { row: AssetDisposal; bare?: boolean }) {
  const t = useTranslations('Assets.disposal');
  const common = useTranslations('Assets.common');
  const localized = useLocalized();
  const moment = useMoment();
  const money = useMoney();
  const { session } = useWorkspace();
  const waits = row.status === 'requested' && !row.may.includes('decide');
  const shared = (step: string) => ({
    about: row.number,
    title: t('stepTitle', { step, number: row.number }),
  });
  const amounts = [
    row.costMinor === null ? '' : `${common('cost')}: ${money(row.costMinor)}`,
    row.estimatedValueMinor === null ? '' : `${common('value')}: ${money(row.estimatedValueMinor)}`,
  ].filter(Boolean);
  const decide = (decision: 'approved' | 'rejected') => (note: string, submissionKey: string) =>
    service.decideDisposal(row.id, { version: row.version, submissionKey, decision, note });
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1 basis-64">
          {bare ? null : <AssetName asset={row.asset} />}
          <p className="mt-1 wrap-anywhere">{row.reason}</p>
          <p className="text-label text-ink-secondary">
            {row.number} · {t(`methods.${row.method}`)}
          </p>
          {row.support ? (
            <p className="text-label wrap-anywhere">{t('support', { text: row.support })}</p>
          ) : null}
          {amounts.length > 0 ? <p className="text-label">{amounts.join(' · ')}</p> : null}
          <div className="text-label wrap-anywhere text-ink-secondary">
            <p>
              {t('asked', {
                name: localized(row.requestedBy.name),
                when: moment(row.requestedAt),
              })}
            </p>
            {row.decidedBy && row.decidedAt ? (
              <p>
                {t('decided', { name: localized(row.decidedBy.name), when: moment(row.decidedAt) })}
                {row.decisionNote ? ` · ${row.decisionNote}` : ''}
              </p>
            ) : null}
            {row.closedBy && row.closedAt ? (
              <p>
                {t('closed', { name: localized(row.closedBy.name), when: moment(row.closedAt) })}
                {row.closingNote ? ` · ${row.closingNote}` : ''}
              </p>
            ) : null}
          </div>
        </div>
        <DisposalBadge status={row.status} />
      </div>
      {waits ? (
        <p className="text-label text-ink-secondary">
          {t(row.requestedBy.id === session.user.id ? 'own' : 'waits')}
        </p>
      ) : null}
      {row.may.length > 0 ? (
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          {row.may.includes('decide') ? (
            <>
              <Step
                {...shared(t('approve'))}
                label={t('approve')}
                icon={<Check aria-hidden />}
                description={t('approveBody')}
                reason="optional"
                facts={[row.id, row.version, 'approved']}
                send={decide('approved')}
                done={t('approved', { number: row.number })}
              />
              <Step
                {...shared(t('reject'))}
                label={t('reject')}
                icon={<X aria-hidden />}
                variant="secondary"
                description={t('rejectBody')}
                reason="required"
                facts={[row.id, row.version, 'rejected']}
                send={decide('rejected')}
                done={t('rejected', { number: row.number })}
              />
            </>
          ) : null}
          {row.may.includes('complete') ? (
            <Step
              {...shared(t('complete'))}
              label={t('complete')}
              icon={<PackageMinus aria-hidden />}
              tone="danger"
              description={t('completeBody')}
              reason="required"
              facts={[row.id, row.version, 'complete']}
              send={(reason, submissionKey) =>
                service.completeDisposal(row.id, { version: row.version, submissionKey, reason })
              }
              done={t('completed', { number: row.number })}
            />
          ) : null}
          {row.may.includes('cancel') ? (
            <Step
              {...shared(t('cancel'))}
              label={t('cancel')}
              icon={<Undo2 aria-hidden />}
              variant="secondary"
              description={t('cancelBody')}
              reason="required"
              facts={[row.id, row.version, 'cancel']}
              send={(reason, submissionKey) =>
                service.cancelDisposal(row.id, { version: row.version, submissionKey, reason })
              }
              done={t('cancelled', { number: row.number })}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
