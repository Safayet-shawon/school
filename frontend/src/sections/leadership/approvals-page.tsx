'use client';

import { CircleCheck, CircleX, ExternalLink, Hourglass } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { ApprovalCentreItem, ApprovalState } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Drawer } from '@/design-system/components/overlay';
import { SkeletonRows } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useMoney } from '@/shared/finance/use-money';
import { EmptyList, ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { ReasonDialog } from '@/shared/records/reason-dialog';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { decide } from './decide';
import { Timeline } from './parts';
import { useApproval, useApprovals } from './queries';
import { useRecordPage } from './use-page-of';
import { approvalId, approvalKeys, approvalsFrom, domains, states } from './views';

const looks = {
  pending: ['warning', Hourglass],
  approved: ['success', CircleCheck],
  rejected: ['danger', CircleX],
} as const;

/** Every request this person may decide or has to know about, whichever area it comes from. */
export function ApprovalsPage() {
  const t = useTranslations('Leadership');
  const common = useTranslations('Common');
  const format = useFormat();
  const list = useUrlList(approvalKeys);
  const asked = approvalsFrom(list.query);
  const query = useApprovals(asked);
  const waiting = new Map(query.data?.waiting.map(({ domain, count }) => [domain, count]));
  const filtered = list.filtered;
  return (
    <>
      <PageHeader title={t('approvals.title')} description={t('approvals.about')} />
      <Segmented<ApprovalState>
        label={t('approvals.state')}
        value={asked.state}
        onValueChange={(value) => list.setValue('state', value === 'pending' ? undefined : value)}
        options={states.map((value) => ({ value, label: t(`states.${value}`) }))}
        className="mb-4 max-sm:flex max-sm:*:flex-1 max-sm:*:px-1"
      />
      <Card aria-label={t('approvals.title')}>
        <ListToolbar
          search={{
            value: list.search,
            onChange: list.setSearch,
            label: t('approvals.search'),
          }}
          filters={[
            {
              key: 'domain',
              label: t('approvals.domain'),
              all: t('approvals.allDomains'),
              options: domains.map((value) => ({
                value,
                label: waiting.has(value)
                  ? t('approvals.waiting', {
                      name: t(`approvalDomains.${value}`),
                      count: format.number(waiting.get(value)!),
                    })
                  : t(`approvalDomains.${value}`),
              })),
            },
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={filtered ? list.clear : undefined}
        />
        <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {({ items, pageInfo }) =>
            items.length === 0 ? (
              <EmptyList
                filtered={filtered}
                onClear={list.clear}
                icon={CircleCheck}
                title={t(`approvals.none_${asked.state}`)}
                description={t(`approvals.noneBody_${asked.state}`)}
              />
            ) : (
              <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
                <ul aria-label={t('approvals.title')} className="divide-y divide-line">
                  {items.map((item) => (
                    <li key={approvalId(item)} className="px-4 py-4 md:px-6">
                      <Entry item={item} />
                    </li>
                  ))}
                </ul>
                <ListPagination pageInfo={pageInfo} onPageChange={list.setPage} />
              </div>
            )
          }
        </QueryView>
      </Card>
    </>
  );
}

/** A reason in words. A code without words of its own still says that it cannot be decided now. */
function useBlocked() {
  const t = useTranslations('Leadership.blocked');
  return (code: string) =>
    t.has(code as 'own_request') ? t(code as 'own_request') : t('not_possible_now');
}

function Entry({ item }: { item: ApprovalCentreItem }) {
  const t = useTranslations('Leadership');
  const localized = useLocalized();
  const moment = useMoment();
  const money = useMoney();
  const blocked = useBlocked();
  const [open, setOpen] = useState(false);
  const [tone, icon] = looks[item.state];
  const name = localized(item.title);
  return (
    <article aria-label={name}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge tone="info">{t(`kinds.${item.kind}`)}</Badge>
        {item.state === 'pending' ? null : (
          <Badge tone={tone} icon={icon}>
            {t(`states.${item.state}`)}
          </Badge>
        )}
        {item.reference ? (
          <span className="text-label text-ink-secondary">{item.reference}</span>
        ) : null}
      </div>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="min-w-0 font-semibold wrap-anywhere">{name}</h2>
        {item.amountMinor === null ? null : (
          <p className="font-semibold tabular-nums">{money(item.amountMinor)}</p>
        )}
      </div>
      <p className="text-label text-ink-secondary">
        {t('approvals.askedBy', {
          name: localized(item.requestedBy),
          at: moment(item.requestedAt),
        })}
      </p>
      {item.reason ? (
        <p className="mt-1 text-label wrap-anywhere whitespace-pre-line">{item.reason}</p>
      ) : null}
      {item.decidedBy && item.decidedAt ? (
        <p className="mt-1 text-label text-ink-secondary">
          {t('approvals.decidedBy', {
            name: localized(item.decidedBy),
            at: moment(item.decidedAt),
          })}
        </p>
      ) : null}
      {item.note ? (
        <p className="mt-1 text-label wrap-anywhere">
          {t('approvals.note')}: {item.note}
        </p>
      ) : null}
      {item.blocked ? (
        <p className="mt-2 rounded-control bg-canvas px-3 py-2 text-label">
          {blocked(item.blocked)}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Actions item={item} name={name} />
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
          {t('approvals.details')}
          <span className="sr-only">: {name}</span>
        </Button>
      </div>
      <Details item={item} name={name} open={open} onOpenChange={setOpen} />
    </article>
  );
}

function Actions({ item, name }: { item: ApprovalCentreItem; name: string }) {
  const t = useTranslations('Leadership');
  const recordPage = useRecordPage();
  if (item.state !== 'pending') return null;
  if (item.onRecord) {
    const href = recordPage(item);
    return href && !item.blocked ? (
      <Button asChild size="sm">
        <Link href={href}>
          {t('approvals.decideThere')}
          <span className="sr-only">: {name}</span>
        </Link>
      </Button>
    ) : null;
  }
  if (!item.mayDecide) return null;
  return (
    <>
      <Decision item={item} name={name} approves />
      <Decision item={item} name={name} approves={false} />
    </>
  );
}

function Decision({
  item,
  name,
  approves,
}: {
  item: ApprovalCentreItem;
  name: string;
  approves: boolean;
}) {
  const t = useTranslations('Leadership.approvals');
  const refusal = useRefusal('Leadership.errors');
  const keyFor = useSubmissionKey();
  const client = useQueryClient();
  const keys = useQueryKeys();
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const send = useChange((note: string) =>
    decide(item, approves, note, keyFor([approvalId(item), item.version, approves, note])),
  );
  const word = approves ? 'approve' : 'reject';
  return (
    <>
      <Button
        size="sm"
        variant={approves ? 'primary' : 'secondary'}
        onClick={() => {
          send.reset();
          setRound((now) => now + 1);
          setOpen(true);
        }}
      >
        {t(word)}
        <span className="sr-only">: {name}</span>
      </Button>
      <ReasonDialog
        key={round}
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          // After a refusal the request has usually changed, so the list is read again.
          if (!next && send.error) {
            void client.invalidateQueries({ queryKey: keys.admin.all });
          }
        }}
        title={t(`${word}Title`, { name })}
        description={t(`${word}Body`)}
        confirmLabel={t(word)}
        tone={approves ? 'primary' : 'danger'}
        reason={approves ? 'optional' : 'required'}
        loading={send.isPending}
        problem={send.error ? refusal(send.error) : null}
        onConfirm={(note) =>
          send.mutate(note, {
            onSuccess: () => {
              setOpen(false);
              toast.success(t(`${word}Done`, { name }));
              void client.invalidateQueries({ queryKey: keys.notices.all });
            },
          })
        }
      />
    </>
  );
}

function Details({
  item,
  name,
  open,
  onOpenChange,
}: {
  item: ApprovalCentreItem;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Leadership');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const money = useMoney();
  const recordPage = useRecordPage();
  const query = useApproval(item, open);
  const href = recordPage(item);
  const action = (code: string) =>
    t.has(`actions.${code}` as 'actions.requested')
      ? t(`actions.${code}` as 'actions.requested')
      : t('actions.other');
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      size="wide"
      title={name}
      description={[t(`kinds.${item.kind}`), item.reference].filter(Boolean).join(' · ')}
      closeLabel={common('close')}
    >
      <QueryView query={query} loading={<SkeletonRows rows={4} label={common('loading')} />}>
        {(detail) => (
          <div className="grid content-start gap-6 px-5 pt-1 pb-8 sm:px-6">
            <dl className="divide-y divide-line">
              {[
                [t('approvals.stateNow'), t(`states.${detail.item.state}`)] as const,
                ...(detail.item.amountMinor === null
                  ? []
                  : [[t('approvals.amount'), money(detail.item.amountMinor)] as const]),
                ...(detail.item.reason
                  ? [[t('approvals.reason'), detail.item.reason] as const]
                  : []),
                ...detail.facts.map(
                  ({ label, value }) => [localized(label), localized(value)] as const,
                ),
              ].map(([label, value], index) => (
                // One request can change several things, so the same label may come back.
                <div key={index} className="grid gap-x-6 py-2.5 sm:grid-cols-[10rem_1fr]">
                  <dt className="text-label text-ink-secondary">{label}</dt>
                  <dd className="font-medium wrap-anywhere whitespace-pre-line">{value}</dd>
                </div>
              ))}
            </dl>
            <section aria-labelledby={`history-${item.id}`}>
              <h3 id={`history-${item.id}`} className="mb-3 font-semibold">
                {t('approvals.history')}
              </h3>
              <Timeline
                label={t('approvals.history')}
                steps={detail.history.map((step) => ({ ...step, what: action(step.action) }))}
              />
            </section>
            {href ? (
              <Button asChild variant="secondary" className="justify-self-start">
                <Link href={href}>
                  <ExternalLink aria-hidden />
                  {t('approvals.openRecord')}
                </Link>
              </Button>
            ) : null}
          </div>
        )}
      </QueryView>
    </Drawer>
  );
}
