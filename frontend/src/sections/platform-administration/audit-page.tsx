'use client';

import { History } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { PlatformAuditQuery } from '@/api/services/platform';
import type { PlatformAuditEntry } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { auditResources, choicesOf } from './choices';
import { Changes, ListCard } from './parts';
import { useAudit, usePlatformOptions } from './queries';
import { auditKeys } from './views';

/** Every change an operator made, with the reason. Nobody can change or remove an entry. */
export function AuditPage() {
  const t = useTranslations('Platform');
  const named = useNamed();
  const list = useUrlList(auditKeys);
  const query = useAudit(list.query as PlatformAuditQuery);
  const options = usePlatformOptions().data;
  return (
    <>
      <PageHeader title={t('audit.title')} description={t('audit.about')} />
      <ListCard
        title={t('audit.title')}
        list={list}
        query={query}
        search={t('audit.search')}
        filters={[
          {
            key: 'resource',
            label: t('audit.about2'),
            all: t('audit.allResources'),
            options: choicesOf(auditResources, (value) => t(`audit.resource.${value}`)),
          },
          {
            key: 'operatorId',
            label: t('audit.operator'),
            all: t('audit.allOperators'),
            options: named(options?.operators),
          },
          {
            key: 'tenantId',
            label: t('common.institution'),
            all: t('common.allInstitutions'),
            options: named(options?.tenants),
            later: true,
          },
          { key: 'from', label: t('audit.from'), kind: 'day', later: true },
          { key: 'to', label: t('audit.to'), kind: 'day', later: true },
        ]}
        empty={{ icon: History, title: t('audit.none'), body: t('audit.noneBody') }}
        getKey={(row) => row.id}
        entry={(row) => <Entry row={row} />}
      />
    </>
  );
}

function Entry({ row }: { row: PlatformAuditEntry }) {
  const t = useTranslations('Platform.audit');
  const localized = useLocalized();
  const moment = useMoment();
  const name = localized(row.resourceName);
  const tenant = row.tenant ? localized(row.tenant.name) : '';
  return (
    <article className="wrap-anywhere">
      <p className="font-semibold">
        {t('line', {
          resource: t(`resource.${row.resource}`),
          action: t(`action.${row.action}`),
        })}
      </p>
      <p>
        {name}
        {tenant && tenant !== name ? ` · ${tenant}` : ''}
      </p>
      <Changes changes={row.changes} />
      {row.reason ? <p className="text-label">“{row.reason}”</p> : null}
      <p className="text-label text-ink-secondary">
        {moment(row.at)} · {localized(row.operator.name)}
      </p>
    </article>
  );
}
