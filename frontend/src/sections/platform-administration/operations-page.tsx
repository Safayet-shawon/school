'use client';

import { MessageSquarePlus, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { platformService as service } from '@/api/services/platform';
import type {
  PlatformHealth,
  PlatformIncident,
  PlatformIncidentStatus,
  PlatformService,
  PlatformServiceState,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { ChecksField, RadioField, TextAreaField, TextField } from '@/shared/forms/fields';
import { choice, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { choicesOf } from './choices';
import { InventedNote, LoadingCard, ServiceBadge, TimeLine, useMay } from './parts';
import { useHealth } from './queries';
import { reasonText } from './schemas';

const incidentStatuses: readonly PlatformIncidentStatus[] = [
  'investigating',
  'identified',
  'monitoring',
  'resolved',
];

/** How the services do and what went wrong. All of it is invented. */
export function OperationsPage() {
  const t = useTranslations('Platform.operations');
  const may = useMay();
  const query = useHealth();
  const [editing, setEditing] = useState<PlatformIncident | 'new' | null>(null);
  const manages = may('platform.operations.manage');
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          manages ? (
            <Button onClick={() => setEditing('new')}>
              <TriangleAlert aria-hidden />
              {t('report')}
            </Button>
          ) : null
        }
      />
      <InventedNote className="mb-4" />
      <QueryView query={query} loading={<LoadingCard />}>
        {(health) => (
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title={t('services')} description={t('servicesBody')} />
              <ul className="divide-y divide-line border-t border-line">
                {health.services.map((row) => (
                  <ServiceRow key={row.id} row={row} />
                ))}
              </ul>
            </Card>
            <Card>
              <CardHeader title={t('incidents')} />
              {health.incidents.length === 0 ? (
                <p className="px-4 pb-5 text-label text-ink-secondary md:px-6">{t('none')}</p>
              ) : (
                <ul className="divide-y divide-line border-t border-line">
                  {health.incidents.map((row) => (
                    <IncidentRow
                      key={row.id}
                      row={row}
                      onUpdate={
                        manages && row.status !== 'resolved' ? () => setEditing(row) : undefined
                      }
                    />
                  ))}
                </ul>
              )}
            </Card>
            {editing === 'new' ? (
              <IncidentForm health={health} onClose={() => setEditing(null)} />
            ) : editing ? (
              <UpdateForm incident={editing} onClose={() => setEditing(null)} />
            ) : null}
          </div>
        )}
      </QueryView>
    </>
  );
}

const dayFill: Record<PlatformServiceState, string> = {
  operational: 'bg-success h-3',
  degraded: 'bg-warning h-5',
  outage: 'bg-danger h-7',
};

function ServiceRow({ row }: { row: PlatformService }) {
  const t = useTranslations('Platform.operations');
  const localized = useLocalized();
  const format = useFormat();
  const affected = row.days.filter((state) => state !== 'operational').length;
  return (
    <li className="grid gap-2 px-4 py-4 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{localized(row.name)}</p>
        <ServiceBadge state={row.state} />
      </div>
      {/* Taller bars for worse days, so the strip can be read without its colours. */}
      <div className="flex h-7 items-end gap-0.5" aria-hidden>
        {row.days.map((state, index) => (
          <span key={index} className={cn('flex-1 rounded-xs', dayFill[state])} />
        ))}
      </div>
      <p className="text-label text-ink-secondary">
        {t('figures', {
          uptime: format.number(row.uptime, { style: 'percent', maximumFractionDigits: 2 }),
          latency: format.number(row.latencyMs),
        })}
        {' · '}
        {t('affectedDays', { count: affected, days: row.days.length })}
      </p>
    </li>
  );
}

function IncidentRow({ row, onUpdate }: { row: PlatformIncident; onUpdate?: () => void }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const moment = useMoment();
  const title = localized(row.title);
  return (
    <li className="pt-4">
      <div className="grid gap-2 px-4 pb-4 md:px-6">
        <p className="font-semibold wrap-anywhere">{title}</p>
        <p className="flex flex-wrap items-center gap-2">
          <Badge tone={row.status === 'resolved' ? 'success' : 'warning'}>
            {t(`incidentStatus.${row.status}`)}
          </Badge>
          <Badge tone={row.impact === 'outage' ? 'danger' : 'warning'}>
            {t(`serviceState.${row.impact}`)}
          </Badge>
          <span className="text-label text-ink-secondary">{row.number}</span>
        </p>
        <p className="text-label text-ink-secondary">
          {row.services.map(({ name }) => localized(name)).join(', ')} · {moment(row.startedAt)}
        </p>
        {onUpdate ? (
          <Button variant="secondary" className="justify-self-start" onClick={onUpdate}>
            <MessageSquarePlus aria-hidden />
            {t('operations.update')}
            <span className="sr-only">: {title}</span>
          </Button>
        ) : null}
      </div>
      <TimeLine
        label={t('operations.updatesOf', { title })}
        entries={row.updates.map((update) => ({
          id: update.id,
          at: update.at,
          by: update.by.name,
          title: t(`incidentStatus.${update.status}`),
          body: <p>{localized(update.message)}</p>,
        }))}
      />
    </li>
  );
}

interface IncidentValues {
  title: string;
  impact: 'degraded' | 'outage';
  serviceIds: string[];
  message: string;
}

function IncidentForm({ health, onClose }: { health: PlatformHealth; onClose: () => void }) {
  const t = useTranslations('Platform');
  const named = useNamed();
  const keyFor = useSubmissionKey();
  const save = useChange((values: IncidentValues) =>
    service.openIncident({ ...values, submissionKey: keyFor(values) }),
  );
  return (
    <FormDrawer<IncidentValues>
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('operations.report')}
      description={t('operations.reportBody')}
      schema={z.object({
        title: text(),
        impact: choice(),
        serviceIds: z.array(z.string()).check(z.minLength(1, 'required')),
        message: reasonText(),
      })}
      values={{ title: '', impact: 'degraded', serviceIds: [], message: '' }}
      onSubmit={(values) =>
        save.mutateAsync(values).then(() => toast.success(t('operations.reported')))
      }
    >
      <TextField name="title" label={t('operations.incidentTitle')} required most={120} />
      <RadioField
        name="impact"
        label={t('operations.impact')}
        required
        columns="sm:grid-cols-2"
        options={choicesOf(['degraded', 'outage'] as const, (value) => t(`serviceState.${value}`))}
      />
      <ChecksField
        name="serviceIds"
        label={t('operations.affected')}
        options={named(health.services)}
      />
      <TextAreaField name="message" label={t('operations.message')} required most={500} />
    </FormDrawer>
  );
}

function UpdateForm({ incident, onClose }: { incident: PlatformIncident; onClose: () => void }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const keyFor = useSubmissionKey();
  const save = useChange((values: { status: PlatformIncidentStatus; message: string }) =>
    service.updateIncident(incident.id, {
      ...values,
      version: incident.version,
      submissionKey: keyFor([incident.version, values]),
    }),
  );
  return (
    <FormDrawer<{ status: PlatformIncidentStatus; message: string }>
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('operations.update')}
      description={localized(incident.title)}
      schema={z.object({ status: choice(), message: reasonText() })}
      values={{ status: incident.status, message: '' }}
      onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('common.saved')))}
    >
      <RadioField
        name="status"
        label={t('common.status')}
        required
        columns="sm:grid-cols-2"
        options={choicesOf(incidentStatuses, (value) => t(`incidentStatus.${value}`))}
      />
      <TextAreaField name="message" label={t('operations.message')} required most={500} />
    </FormDrawer>
  );
}
