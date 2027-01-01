'use client';

import {
  ArrowLeftRight,
  CircleAlert,
  FilePlus2,
  HandCoins,
  PackageMinus,
  Pencil,
  SearchCheck,
  Undo2,
  UserRoundPlus,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import type { AssetAction, AssetCustody, AssetDetail } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Disclosure } from '@/design-system/components/collapsible';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { BackLink } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { ActionForm } from './action-form';
import { DisposalEntry } from './disposal-entry';
import {
  AssetStatusBadge,
  EventLine,
  LoadingCard,
  useAssetPath,
  useCustodianName,
  usePlaceName,
} from './parts';
import { useAsset } from './queries';
import { WorkEntry } from './work-entry';

/** In the order people need them. The first one that is possible stands out. */
const steps: [AssetAction, LucideIcon][] = [
  ['recover', SearchCheck],
  ['assign', UserRoundPlus],
  ['return', Undo2],
  ['transfer', ArrowLeftRight],
  ['plan_maintenance', Wrench],
  ['report_incident', CircleAlert],
  ['edit', Pencil],
  ['add_document', FilePlus2],
  ['correct_cost', HandCoins],
  ['request_disposal', PackageMinus],
];

export function AssetPage({ assetId, today }: { assetId: string; today: string }) {
  const t = useTranslations('Assets');
  const path = useAssetPath();
  return (
    <>
      <BackLink href={path('/register')}>{t('common.all')}</BackLink>
      <QueryView query={useAsset(assetId)} loading={<LoadingCard rows={8} />} page>
        {(detail) => <Detail detail={detail} today={today} />}
      </QueryView>
    </>
  );
}

function Detail({ detail, today }: { detail: AssetDetail; today: string }) {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const [doing, setDoing] = useState<AssetAction | null>(null);
  const { asset } = detail;
  const offered = steps.filter(([action]) => detail.may.includes(action));
  return (
    <>
      <PageHeader
        title={localized(asset.name)}
        description={`${asset.tag} · ${localized(asset.category.name)}`}
        action={<AssetStatusBadge status={asset.status} />}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-6">
          <Section title={t('detail.actions')}>
            {offered.length === 0 ? (
              <p className="text-ink-secondary">{t('detail.noActions')}</p>
            ) : (
              <div className="grid gap-2 sm:flex sm:flex-wrap">
                {offered.map(([action, Icon], index) => (
                  <Button
                    key={action}
                    variant={index === 0 ? 'primary' : 'secondary'}
                    onClick={() => setDoing(action)}
                  >
                    <Icon aria-hidden />
                    {t(`action.${action}`)}
                  </Button>
                ))}
              </div>
            )}
          </Section>
          <Custody custodies={detail.custodies} />
          <Section title={t('detail.about')}>
            <About detail={detail} />
          </Section>
          <Entries
            title={t('detail.work')}
            none={t('detail.workNone')}
            rows={detail.maintenance.map((job) => (
              <WorkEntry key={job.id} job={job} bare />
            ))}
          />
          {detail.disposals.length > 0 ? (
            <Entries
              title={t('detail.disposals')}
              none=""
              rows={detail.disposals.map((row) => (
                <DisposalEntry key={row.id} row={row} bare />
              ))}
            />
          ) : null}
          <Incidents detail={detail} />
          <Documents detail={detail} />
        </div>
        <div className="grid min-w-0 gap-6">
          <Section title={t('detail.origin')}>
            <Origin detail={detail} />
          </Section>
          {detail.costVisible ? (
            <Section title={t('detail.estimate')} about={t('detail.estimateNote')}>
              <Estimate detail={detail} />
            </Section>
          ) : null}
          <Card>
            <CardHeader title={t('detail.history')} />
            <EventLine events={detail.events} label={t('detail.history')} />
          </Card>
        </div>
      </div>
      {doing ? (
        <ActionForm action={doing} detail={detail} today={today} onClose={() => setDoing(null)} />
      ) : null}
    </>
  );
}

function Section({
  title,
  about,
  children,
}: {
  title: string;
  about?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader title={title} description={about} />
      <div className="px-4 pb-5 md:px-6">{children}</div>
    </Card>
  );
}

function Entries({ title, none, rows }: { title: string; none: string; rows: ReactNode[] }) {
  return (
    <Card>
      <CardHeader title={title} />
      {rows.length === 0 ? (
        <p className="px-4 pb-5 text-ink-secondary md:px-6">{none}</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {rows.map((row, index) => (
            <li key={index} className="px-4 py-4 md:px-6">
              {row}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function About({ detail }: { detail: AssetDetail }) {
  const { asset, manufacturer, model, description } = detail;
  const t = useTranslations('Assets');
  const dates = useDates();
  const money = useMoney();
  const placeName = usePlaceName();
  const none = t('common.none');
  const day = (value: string | null, otherwise = none) => (value ? dates.date(value) : otherwise);
  return (
    <>
      <Facts
        items={[
          [t('common.where'), placeName(asset.place)],
          [t('common.department'), t(`department.${asset.department}`)],
          [t('common.condition'), t(`condition.${asset.condition}`)],
          [t('detail.maker'), manufacturer || none],
          [t('detail.model'), model || none],
          [t('detail.serial'), asset.serialNumber || none],
          [t('detail.acquired'), dates.date(asset.acquiredOn)],
          ...(detail.costVisible
            ? [
                [
                  t('common.cost'),
                  asset.costMinor === null ? t('common.unknownCost') : money(asset.costMinor),
                ] as const,
              ]
            : []),
          [t('detail.warranty'), day(asset.warrantyUntil)],
          [t('detail.nextWork'), day(asset.nextMaintenanceOn)],
          [
            t('detail.lastSeen'),
            <span key="seen" className="inline-flex flex-wrap items-center gap-2">
              {day(asset.lastVerifiedOn, t('detail.never'))}
              {asset.verificationDue ? <Badge tone="warning">{t('register.due')}</Badge> : null}
            </span>,
          ],
        ]}
      />
      {description ? <p className="mt-3 wrap-anywhere">{description}</p> : null}
    </>
  );
}

function Custody({ custodies }: { custodies: AssetCustody[] }) {
  const t = useTranslations('Assets.detail');
  const common = useTranslations('Assets.common');
  const localized = useLocalized();
  const dates = useDates();
  const moment = useMoment();
  const custodian = useCustodianName();
  const now = custodies.find((row) => row.endedAt === null);
  const earlier = custodies.filter((row) => row.endedAt !== null);
  const day = (value: string) => dates.date(value.slice(0, 10));
  return (
    <Section title={t('custody')}>
      {now ? (
        <div>
          <p className="text-heading font-semibold">{custodian(now)}</p>
          {now.person ? (
            <p className="text-label text-ink-secondary">{localized(now.person.title)}</p>
          ) : null}
          <p className="mt-1">
            {t('since', { date: day(now.since) })}
            {now.expectedReturnOn
              ? ` · ${t('untilDay', { date: dates.date(now.expectedReturnOn) })}`
              : ''}
          </p>
          {now.purpose ? <p className="wrap-anywhere">{now.purpose}</p> : null}
          {now.person ? (
            <p className="text-label text-ink-secondary">
              {now.acknowledgedAt
                ? t('confirmed', { when: moment(now.acknowledgedAt) })
                : t('notConfirmed')}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-ink-secondary">{t('custodyNone')}</p>
      )}
      {earlier.length > 0 ? (
        <Disclosure title={t('earlier')} className="mt-3 border-t border-line pt-1">
          <ul className="grid gap-3 pb-2">
            {earlier.map((row) => (
              <li key={row.id}>
                <p className="font-semibold">{custodian(row)}</p>
                <p className="text-label text-ink-secondary">
                  {t('period', { from: day(row.since), to: day(row.endedAt!) })}
                  {row.endedBy ? ` · ${common('by', { name: localized(row.endedBy.name) })}` : ''}
                </p>
                {row.endNote ? <p className="text-label wrap-anywhere">{row.endNote}</p> : null}
              </li>
            ))}
          </ul>
        </Disclosure>
      ) : null}
    </Section>
  );
}

function Origin({ detail: { asset, origin } }: { detail: AssetDetail }) {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const moment = useMoment();
  return (
    <>
      <Facts
        items={[
          [t('detail.method'), t(`method.${asset.method}`)],
          ...(origin.issue
            ? [
                [t('detail.issue'), origin.issue.number] as const,
                [t('detail.purchase'), origin.purchase?.number ?? t('detail.noPurchase')] as const,
              ]
            : []),
          ...(origin.unit !== null && origin.units !== null
            ? [
                [
                  t('detail.unit'),
                  t('detail.unitOf', { unit: origin.unit, units: origin.units }),
                ] as const,
              ]
            : []),
          [t('detail.registered'), moment(origin.registeredAt)],
        ]}
      />
      <p className="text-label text-ink-secondary">
        {t('common.by', { name: localized(origin.registeredBy.name) })}
      </p>
      {origin.note ? (
        <p className="mt-2 text-label wrap-anywhere">
          <span className="font-semibold">{t('detail.provenance')}: </span>
          {origin.note}
        </p>
      ) : null}
    </>
  );
}

function Estimate({ detail: { estimate } }: { detail: AssetDetail }) {
  const t = useTranslations('Assets.detail');
  const dates = useDates();
  const money = useMoney();
  const format = useFormat();
  if (!estimate) return <p className="text-ink-secondary">{t('noEstimate')}</p>;
  return (
    <Facts
      items={[
        [t('life'), t('months', { count: estimate.usefulLifeMonths })],
        [
          t('used'),
          `${t('months', { count: estimate.monthsUsed })} (${format.number(
            estimate.monthsUsed / estimate.usefulLifeMonths,
            { style: 'percent' },
          )})`,
        ],
        [t('residual', { percent: estimate.residualPercent }), money(estimate.residualMinor)],
        [t('written'), money(estimate.writtenDownMinor)],
        [t('valueOn', { date: dates.date(estimate.on) }), money(estimate.valueMinor)],
      ]}
    />
  );
}

function Incidents({ detail: { incidents } }: { detail: AssetDetail }) {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const dates = useDates();
  return (
    <Entries
      title={t('detail.incidents')}
      none={t('detail.incidentsNone')}
      rows={incidents.map((row) => (
        <div key={row.id} className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 basis-56">
            <p className="font-semibold">{t(`form.incidentKinds.${row.kind}`)}</p>
            <p className="wrap-anywhere">{row.description}</p>
            <p className="text-label text-ink-secondary">
              {dates.date(row.happenedOn)} · {localized(row.reportedBy.name)}
            </p>
            {row.settledNote ? <p className="text-label wrap-anywhere">{row.settledNote}</p> : null}
          </div>
          <Badge tone={row.settledAt ? 'success' : 'warning'}>
            {t(row.settledAt ? 'detail.settled' : 'detail.unsettled')}
          </Badge>
        </div>
      ))}
    />
  );
}

function Documents({ detail: { documents } }: { detail: AssetDetail }) {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const moment = useMoment();
  return (
    <Entries
      title={t('detail.documents')}
      none={t('detail.documentsNone')}
      rows={documents.map((row) => (
        <div key={row.id} className="wrap-anywhere">
          <p className="font-semibold">{row.title}</p>
          <p>
            {t(`form.documentKinds.${row.kind}`)} · {row.reference}
          </p>
          <p className="text-label text-ink-secondary">
            {moment(row.addedAt)} · {localized(row.addedBy.name)}
          </p>
        </div>
      ))}
    />
  );
}
