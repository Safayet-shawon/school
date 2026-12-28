'use client';

import { MessageSquareText, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { guardianRequestsService } from '@/api/services/portal';
import type { GuardianRequest } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { ConfirmDialog } from '@/design-system/components/overlay';
import { Alert, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { CardSkeleton } from '@/shared/portal/parts';
import { RequestBadge, RequestBody } from '@/shared/portal/request-parts';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { useOwnRequests, useRequestChange } from './queries';

/** Appointments asked for and complaints made, each with everything that happened since. */
export function RequestsPage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.requests');
  const query = useOwnRequests();
  const start = (
    <Button asChild className="max-sm:w-full">
      <Link href="/guardian/requests/new">
        <Plus aria-hidden />
        {t('new')}
      </Link>
    </Button>
  );
  return (
    <>
      <PageHeader title={shell('nav_own_requests')} description={t('about')} action={start} />
      <QueryView query={query} loading={<CardSkeleton />}>
        {(rows) =>
          rows.length === 0 ? (
            <Card className="max-w-3xl">
              <StateMessage
                icon={MessageSquareText}
                title={t('none')}
                description={t('noneBody')}
              />
            </Card>
          ) : (
            <ul className="grid max-w-3xl gap-4">
              {rows.map((row) => (
                <li key={row.id}>
                  <Request row={row} />
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
    </>
  );
}

function Request({ row }: { row: GuardianRequest }) {
  const t = useTranslations('Portal.requests');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const refusal = useRefusal('Portal.errors');
  const [asking, setAsking] = useState(false);
  const withdraw = useRequestChange(() => guardianRequestsService.withdraw(row.id, row.version));
  const id = `request-${row.id}`;
  return (
    <Card aria-labelledby={id} className="grid gap-3 px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
        <div>
          <h2 id={id} className="font-semibold">
            {t(row.kind)}: {t(`topic_${row.topic}`)}
          </h2>
          <p className="text-label text-ink-secondary">
            {t('aboutChild', { name: localized(row.child.name) })}
          </p>
        </div>
        <RequestBadge status={row.status} />
      </div>
      <RequestBody row={row} />
      {row.mayWithdraw ? (
        <div>
          <Button variant="secondary" className="max-sm:w-full" onClick={() => setAsking(true)}>
            {t('withdraw')}
          </Button>
        </div>
      ) : null}
      <ConfirmDialog
        open={asking}
        onOpenChange={(open) => {
          setAsking(open);
          if (!open) withdraw.reset();
        }}
        title={t('withdrawTitle')}
        description={t('withdrawBody')}
        confirmLabel={t('withdraw')}
        cancelLabel={common('cancel')}
        tone="danger"
        loading={withdraw.isPending}
        onConfirm={() =>
          withdraw.mutate(undefined, {
            onSuccess: () => {
              setAsking(false);
              toast.success(t('withdrawn'));
            },
          })
        }
      >
        {withdraw.error ? <Alert live tone="danger" title={refusal(withdraw.error)} /> : null}
      </ConfirmDialog>
    </Card>
  );
}
