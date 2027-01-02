'use client';

import { ChevronRight, CircleCheck, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { LeadershipQuery } from '@/api/services/leadership';
import type { LeadershipArea, LeadershipMetric, LeadershipOverview } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { Figures } from '@/shared/finance/parts';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard, MetricFigure, useAmount } from './parts';
import { PeriodBar } from './period-bar';
import { useOverview } from './queries';
import { TrendChart } from './trend-chart';
import { usePageOf, useWorkPage } from './use-page-of';
import { areas, isCountable, overviewKeys, periodFrom } from './views';

const more =
  'inline-flex min-h-11 items-center text-label font-semibold text-primary hover:underline';

/** What needs a decision comes first. Every figure opens the records or the report behind it. */
export function LeadershipHome() {
  const t = useTranslations('Leadership.home');
  const list = useUrlList(overviewKeys);
  const asked = periodFrom(list.values);
  const query = useOverview(asked, isCountable(asked));
  const pageOf = usePageOf();
  const communications = pageOf('communications', '/communications/new');
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t(query.data && !query.data.whole ? 'aboutPart' : 'about')}
        action={
          communications ? (
            <Button asChild variant="secondary" className="max-sm:w-full">
              <Link href={communications}>{t('writeNotice')}</Link>
            </Button>
          ) : undefined
        }
      />
      <PeriodBar query={asked} onChange={list.setValue} shown={query.data} />
      {isCountable(asked) ? (
        <QueryView query={query} loading={<LoadingCard />}>
          {(data) => (
            <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
              <Overview data={data} asked={asked} />
            </div>
          )}
        </QueryView>
      ) : null}
    </>
  );
}

const isArea = (domain: string): domain is LeadershipArea =>
  (areas as readonly string[]).includes(domain);

/** The links carry what was asked for, which may be newer than the figures still on screen. */
function Overview({ data, asked }: { data: LeadershipOverview; asked: LeadershipQuery }) {
  const t = useTranslations('Leadership');
  const dates = useDates();
  const { workspace } = useWorkspace();
  const workPage = useWorkPage();
  const report = (area: LeadershipArea) =>
    `/${workspace.slug}/analytics?${new URLSearchParams({ area, ...asked })}`;
  const behind = ({ domain, key }: LeadershipMetric) =>
    isArea(domain) ? report(domain) : workPage(key);
  const groups = [...new Set(data.metrics.map(({ domain }) => domain))];
  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Exceptions
          items={data.exceptions}
          href={(metric) => workPage(metric.key) ?? behind(metric)}
        />
        <Waiting data={data.approvals} />
      </div>
      <h2 className="-mb-3 text-heading font-semibold">
        {t('home.figures', { days: dates.range(data.from, data.to) })}
      </h2>
      {groups.length === 0 ? (
        <Card>
          <StateMessage
            icon={TriangleAlert}
            title={t('home.noFigures')}
            description={t('home.noFiguresBody')}
          />
        </Card>
      ) : null}
      {data.trend ? <TrendChart trend={data.trend} /> : null}
      {groups.map((domain) => (
        <section key={domain} aria-labelledby={`domain-${domain}`}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4">
            <h3 id={`domain-${domain}`} className="font-semibold">
              {t(`domains.${domain}`)}
            </h3>
            {isArea(domain) ? (
              <Link href={report(domain)} className={more}>
                {t('home.report')}
                <span className="sr-only">: {t(`domains.${domain}`)}</span>
              </Link>
            ) : null}
          </div>
          <Figures>
            {data.metrics
              .filter((metric) => metric.domain === domain)
              .map((metric) => (
                <MetricFigure key={metric.key} metric={metric} href={behind(metric)} />
              ))}
          </Figures>
        </section>
      ))}
    </div>
  );
}

function Exceptions({
  items,
  href,
}: {
  items: readonly LeadershipMetric[];
  href: (metric: LeadershipMetric) => string | undefined;
}) {
  const t = useTranslations('Leadership');
  const amount = useAmount();
  return (
    <Card aria-labelledby="needs-attention">
      <CardHeader
        titleId="needs-attention"
        title={t('home.attention')}
        description={t('home.attentionBody')}
      />
      {items.length === 0 ? (
        <StateMessage
          icon={CircleCheck}
          title={t('home.allWell')}
          description={t('home.allWellBody')}
        />
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {items.map((metric) => {
            const target = href(metric);
            const line = (
              <>
                <TriangleAlert className="size-5 shrink-0 text-warning" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{t(`measures.${metric.key}`)}</span>
                  <span className="block text-label text-ink-secondary">
                    {t(`domains.${metric.domain}`)}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">
                  {amount(metric.value, metric.unit)}
                </span>
              </>
            );
            const look = 'flex min-h-14 items-center gap-3 px-4 py-2.5 md:px-6';
            return (
              <li key={metric.key}>
                {target ? (
                  <Link href={target} className={`${look} hover:bg-canvas`}>
                    {line}
                    <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
                  </Link>
                ) : (
                  <div className={look}>{line}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Waiting({ data }: { data: LeadershipOverview['approvals'] }) {
  const t = useTranslations('Leadership');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const { workspace } = useWorkspace();
  const centre = `/${workspace.slug}/approval-centre`;
  return (
    <Card aria-labelledby="waiting-approvals">
      <CardHeader
        titleId="waiting-approvals"
        title={t('home.approvals')}
        description={t('home.approvalsBody', {
          pending: format.number(data.pending),
          decidable: format.number(data.decidable),
        })}
        action={
          <Link href={centre} className={more}>
            {t('home.openCentre')}
          </Link>
        }
      />
      {data.oldest.length === 0 ? (
        <StateMessage
          icon={CircleCheck}
          title={t('approvals.none_pending')}
          description={t('approvals.noneBody_pending')}
        />
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {data.oldest.map((item) => (
            <li key={`${item.kind}:${item.id}`}>
              <Link
                href={`${centre}?domain=${item.domain}`}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-canvas md:px-6"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium wrap-anywhere">{localized(item.title)}</span>
                  <span className="block text-label text-ink-secondary">
                    {t(`kinds.${item.kind}`)} · {moment(item.requestedAt)}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
