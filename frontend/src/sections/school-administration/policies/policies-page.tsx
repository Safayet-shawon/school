'use client';

import { useQuery } from '@tanstack/react-query';
import { PencilLine } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { policiesService } from '@/api/services/administration';
import type { Policy, PolicyRevision } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan, useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { PageHeader } from '../kit/page-header';
import { PageTabs } from '../kit/page-tabs';
import { useDates } from '../kit/use-dates';
import { PolicyView } from './policy-view';

const PolicyForm = whenOpened(() => import('./policy-form').then((module) => module.PolicyForm));

export function PoliciesPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.policies');
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.admin.policies,
    queryFn: ({ signal }) => policiesService.list(signal),
  });
  return (
    <>
      <PageHeader title={nav('nav_policies')} description={t('description')} />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(policies) => (
          <PageTabs
            label={nav('nav_policies')}
            tabs={policies.map((policy) => ({
              value: policy.kind,
              label: t(`kind_${policy.kind}`),
              content: <PolicyPanel policy={policy} />,
            }))}
          />
        )}
      </QueryView>
    </>
  );
}

function PolicyPanel({ policy }: { policy: Policy }) {
  const t = useTranslations('Admin.policies');
  const mayManage = useCan()('policies.manage');
  const dates = useDates();
  const [chosen, setChosen] = useState(policy.currentRevision);
  const [form, setForm] = useState({ open: false, key: 0 });
  const revision =
    policy.revisions.find((item) => item.revision === chosen) ?? policy.revisions[0]!;
  const newest = policy.revisions[0]!;

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="grid gap-4">
        {revision.demonstration ? (
          <Alert tone="warning" title={t('demoTitle')}>
            {t('demoBody')}
          </Alert>
        ) : null}
        {revision.revision < policy.currentRevision ? (
          <Alert tone="info" title={t('older')} />
        ) : revision.revision > policy.currentRevision ? (
          <Alert tone="info" title={t('later', { date: dates.date(revision.effectiveFrom) })} />
        ) : null}
        <Card>
          <CardHeader
            title={t(`kind_${policy.kind}`)}
            description={t(`about_${policy.kind}`)}
            action={
              mayManage ? (
                <Button
                  variant="secondary"
                  onClick={() => setForm(({ key }) => ({ open: true, key: key + 1 }))}
                >
                  <PencilLine aria-hidden />
                  {t('change')}
                </Button>
              ) : null
            }
          />
          <div className="px-4 pb-6 md:px-6">
            <PolicyView revision={revision} />
            <p className="mt-5 text-caption text-ink-muted">{t('phaseNote')}</p>
          </div>
        </Card>
      </div>
      <Versions policy={policy} chosen={revision.revision} onChoose={setChosen} />
      <PolicyForm
        key={form.key}
        open={form.open}
        onOpenChange={(open: boolean) => setForm((current) => ({ ...current, open }))}
        kind={policy.kind}
        newest={newest}
        onSaved={(saved: Policy) => setChosen(saved.revisions[0]!.revision)}
      />
    </div>
  );
}

function Versions({
  policy,
  chosen,
  onChoose,
}: {
  policy: Policy;
  chosen: number;
  onChoose: (revision: number) => void;
}) {
  const t = useTranslations('Admin.policies');
  const format = useFormat();
  const localized = useLocalized();
  const dates = useDates();
  const state = (item: PolicyRevision) =>
    item.revision === policy.currentRevision
      ? ({ tone: 'success', label: t('inUse') } as const)
      : item.revision > policy.currentRevision
        ? ({ tone: 'info', label: t('starts') } as const)
        : ({ tone: 'neutral', label: t('earlier') } as const);
  return (
    <Card>
      <CardHeader title={t('versions')} />
      <ul className="grid gap-1 px-2 pb-3">
        {policy.revisions.map((item) => {
          const { tone, label } = state(item);
          return (
            <li key={item.revision}>
              <button
                type="button"
                aria-pressed={item.revision === chosen}
                onClick={() => onChoose(item.revision)}
                className="grid w-full gap-0.5 rounded-control px-3 py-2.5 text-left transition-colors hover:bg-canvas aria-pressed:bg-primary-soft"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    {t('version', { number: format.number(item.revision) })}
                  </span>
                  <Badge tone={tone}>{label}</Badge>
                </span>
                <span className="text-label text-ink-secondary">
                  {t('from', { date: dates.date(item.effectiveFrom) })}
                </span>
                <span className="text-label text-ink-muted">
                  {item.savedBy ? t('by', { name: localized(item.savedBy) }) : t('sample')}
                </span>
                {item.note && item.savedBy ? <span className="text-label">{item.note}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
