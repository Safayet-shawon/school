'use client';

import { FilePlus2, Pencil, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { platformService as service } from '@/api/services/platform';
import type {
  PlatformConfigurationInput,
  PlatformDataRequestKind,
  PlatformTenantDetail,
  PlatformTenantState,
  WorkspaceId,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink, Figure, Figures } from '@/shared/finance/parts';
import { Facts } from '@/shared/forms/facts';
import {
  CheckField,
  ChecksField,
  NumberField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
} from '@/shared/forms/fields';
import { choice, ids, optionalText, text, whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { BrandPreview, ThemeFields } from './brand-preview';
import { choicesOf, requestKinds, timeZones, useLanguageChoices } from './choices';
import { MonthChart } from './month-chart';
import {
  HistoryLine,
  LoadingCard,
  StateBadge,
  SubscriptionBadge,
  useDay,
  useMay,
  useModuleNames,
} from './parts';
import { usePlatformKey, useTenant } from './queries';
import { DataRequestEntry, LifecycleEntry } from './requests';
import { reasonText, themeShape } from './schemas';

type Editing = 'configuration' | 'modules' | 'state' | 'request' | null;

/** One institution as Zerosoft26 knows it. Nothing here leads to a record of the school. */
export function TenantPage({ tenantId }: { tenantId: string }) {
  const t = useTranslations('Platform');
  const query = useTenant(tenantId);
  return (
    <>
      <BackLink href="/platform/tenants">{t('onboarding.back')}</BackLink>
      <QueryView query={query} page loading={<LoadingCard />}>
        {(detail) => <Tenant detail={detail} />}
      </QueryView>
    </>
  );
}

function Tenant({ detail }: { detail: PlatformTenantDetail }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const may = useMay();
  const [editing, setEditing] = useState<Editing>(null);
  const { tenant } = detail;
  const manages = may('platform.institutions.manage');
  const close = () => setEditing(null);
  const edit = (what: Exclude<Editing, null>) => (manages ? () => setEditing(what) : undefined);
  return (
    <>
      <PageHeader
        title={localized(tenant.name)}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StateBadge state={tenant.state} />
            <span className="wrap-anywhere">{localized(tenant.address)}</span>
          </span>
        }
        action={
          manages && !tenant.pendingState && detail.nextStates.length > 0 ? (
            <Button variant="secondary" onClick={() => setEditing('state')}>
              <RefreshCw aria-hidden />
              {t('tenant.changeState')}
            </Button>
          ) : null
        }
      />
      {tenant.pendingState ? (
        <Alert
          tone="warning"
          className="mb-5"
          title={t('tenant.pending', { state: t(`state.${tenant.pendingState}`) })}
        >
          {t('tenant.pendingBody')}
        </Alert>
      ) : null}
      <PageTabs
        label={localized(tenant.name)}
        tabs={[
          {
            value: 'overview',
            label: t('tenant.overview'),
            content: <Overview detail={detail} />,
          },
          {
            value: 'setup',
            label: t('tenant.setup'),
            content: (
              <Setup
                detail={detail}
                onConfigure={edit('configuration')}
                onModules={edit('modules')}
              />
            ),
          },
          {
            value: 'requests',
            label: t('tenant.requests'),
            content: <Requests detail={detail} onAdd={edit('request')} />,
          },
          {
            value: 'history',
            label: t('audit.history'),
            content: (
              <Card>
                <CardHeader title={t('audit.history')} description={t('audit.historyBody')} />
                <HistoryLine entries={detail.history} />
              </Card>
            ),
          },
        ]}
      />
      {editing === 'configuration' ? <ConfigurationForm detail={detail} onClose={close} /> : null}
      {editing === 'modules' ? <ModulesForm detail={detail} onClose={close} /> : null}
      {editing === 'state' ? <StateForm detail={detail} onClose={close} /> : null}
      {editing === 'request' ? <RequestForm detail={detail} onClose={close} /> : null}
    </>
  );
}

function Overview({ detail }: { detail: PlatformTenantDetail }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const format = useFormat();
  const day = useDay();
  const moment = useMoment();
  const { tenant, invitation } = detail;
  const number = (value: number) => format.number(value);
  return (
    <div className="grid grid-cols-1 gap-6">
      <Figures>
        <Figure
          label={t('common.activeStudents')}
          value={number(tenant.activeStudents)}
          hint={t('tenant.countOnly')}
        />
        <Figure label={t('tenant.campuses')} value={number(tenant.campuses)} />
        <Figure
          label={t('common.plan')}
          value={localized(tenant.planName)}
          hint={
            tenant.state === 'trial' && tenant.trialEndsOn
              ? t('tenants.trialUntil', { day: day(tenant.trialEndsOn) })
              : undefined
          }
        />
        {tenant.subscriptionStatus ? (
          <Figure
            label={t('common.subscription')}
            value={<SubscriptionBadge status={tenant.subscriptionStatus} />}
            hint={t('tenant.openSubscription')}
            href={`/platform/subscriptions/${tenant.subscriptionId}`}
          />
        ) : (
          <Figure label={t('tenant.created')} value={day(tenant.createdOn)} />
        )}
      </Figures>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        {detail.students.length > 0 ? (
          <Card>
            <CardHeader title={t('common.activeStudents')} description={t('tenant.countOnly')} />
            <MonthChart
              label={t('common.activeStudents')}
              months={detail.students.map(({ month }) => month)}
              series={[
                {
                  name: t('common.activeStudents'),
                  values: detail.students.map(({ value }) => value),
                  fill: 'bg-data-1',
                },
              ]}
              write={number}
            />
          </Card>
        ) : null}
        <Card>
          <CardHeader title={t('tenant.facts')} />
          <div className="px-4 pb-4 md:px-6">
            <Facts
              items={[
                [t('onboarding.slug'), tenant.slug],
                [t('tenant.created'), day(tenant.createdOn)],
                [t('tenant.campuses'), detail.campuses.map(localized).join(', ')],
                [t('tenant.retention'), t('requests.months', { count: detail.retentionMonths })],
                ...(invitation
                  ? ([
                      [
                        t('tenant.administrator'),
                        <span key="administrator" className="wrap-anywhere">
                          {localized(invitation.name)} · {invitation.email}
                        </span>,
                      ],
                      [
                        t('tenant.invitation'),
                        t(`invitation.${invitation.status}`, {
                          at: moment(invitation.sentAt),
                          until: day(invitation.expiresOn),
                        }),
                      ],
                    ] as const)
                  : []),
              ]}
            />
          </div>
        </Card>
      </div>
    </div>
  );
}

function Setup({
  detail,
  onConfigure,
  onModules,
}: {
  detail: PlatformTenantDetail;
  onConfigure?: () => void;
  onModules?: () => void;
}) {
  const t = useTranslations('Platform');
  const moduleName = useModuleNames();
  const languages = useLanguageChoices();
  const { configuration, tenant } = detail;
  const closed = tenant.state === 'archived';
  const edit = (label: string, onClick?: () => void) =>
    onClick && !closed ? (
      <Button variant="secondary" onClick={onClick}>
        <Pencil aria-hidden />
        {t('common.change')}
        <span className="sr-only">: {label}</span>
      </Button>
    ) : null;
  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader
          title={t('tenant.configuration')}
          description={configuration.ownedBySchool ? t('tenant.ownedBySchool') : undefined}
          action={edit(t('tenant.configuration'), onConfigure)}
        />
        <div className="grid gap-5 px-4 pb-5 md:px-6">
          <Facts
            items={[
              [
                t('tenant.language'),
                languages.find(({ value }) => value === configuration.defaultLanguage)?.label,
              ],
              [t('tenant.timeZone'), configuration.timeZone],
              [t('tenant.domain'), configuration.domain || t('tenant.noDomain')],
              [
                t('tenant.whiteLabel'),
                configuration.whiteLabel ? t('value.true') : t('value.false'),
              ],
            ]}
          />
          <div className="max-w-sm">
            <BrandPreview
              name={tenant.name}
              shortName={tenant.shortName}
              theme={configuration.theme}
              emblem={configuration.emblem}
              whiteLabel={configuration.whiteLabel}
            />
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader
          title={t('tenant.modules')}
          description={t('tenant.modulesBody')}
          action={edit(t('tenant.modules'), onModules)}
        />
        <ul className="divide-y divide-line border-t border-line">
          {detail.availableModules.map((id) => (
            <li
              key={id}
              className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 md:px-6"
            >
              {moduleName(id)}
              {detail.modules.includes(id) ? (
                <Badge tone="success">{t('tenant.moduleOn')}</Badge>
              ) : (
                <Badge>{t('tenant.moduleOff')}</Badge>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function Requests({ detail, onAdd }: { detail: PlatformTenantDetail; onAdd?: () => void }) {
  const t = useTranslations('Platform');
  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader title={t('requests.lifecycle')} description={t('requests.lifecycleBody')} />
        <Entries
          empty={t('requests.none')}
          items={detail.lifecycle.map((row) => (
            <LifecycleEntry key={row.id} row={row} />
          ))}
        />
      </Card>
      <Card>
        <CardHeader
          title={t('requests.data')}
          description={t('requests.dataBody')}
          action={
            onAdd ? (
              <Button variant="secondary" onClick={onAdd}>
                <FilePlus2 aria-hidden />
                {t('requests.log')}
              </Button>
            ) : null
          }
        />
        <Entries
          empty={t('requests.none')}
          items={detail.dataRequests.map((row) => (
            <DataRequestEntry key={row.id} row={row} />
          ))}
        />
      </Card>
    </div>
  );
}

function Entries({ items, empty }: { items: React.ReactElement[]; empty: string }) {
  return items.length === 0 ? (
    <p className="px-4 pb-5 text-label text-ink-secondary md:px-6">{empty}</p>
  ) : (
    <ul className="divide-y divide-line border-t border-line">
      {items.map((item) => (
        <li key={item.key} className="px-4 py-4 md:px-6">
          {item}
        </li>
      ))}
    </ul>
  );
}

interface FormProps {
  detail: PlatformTenantDetail;
  onClose: () => void;
}
const drawer = (onClose: () => void) => ({
  open: true,
  onOpenChange: (open: boolean) => (open ? undefined : onClose()),
});

type ConfigurationValues = Omit<PlatformConfigurationInput, 'version' | 'submissionKey'>;
const configurationSchema = z.object({
  defaultLanguage: choice(),
  timeZone: choice(),
  theme: themeShape(),
  domain: optionalText(),
  whiteLabel: z.boolean(),
  reason: reasonText(),
});

function ConfigurationForm({ detail, onClose }: FormProps) {
  const t = useTranslations('Platform');
  const languages = useLanguageChoices();
  const { tenant, configuration } = detail;
  const own = configuration.ownedBySchool;
  const key = usePlatformKey('tenants', tenant.id);
  const keyFor = useSubmissionKey();
  const save = useChange(
    (values: ConfigurationValues) =>
      service.configure(tenant.id, {
        ...values,
        version: tenant.version,
        submissionKey: keyFor([tenant.version, values]),
      }),
    key,
  );
  return (
    <FormDrawer<ConfigurationValues>
      {...drawer(onClose)}
      title={t('tenant.configuration')}
      description={own ? t('tenant.ownedBySchool') : undefined}
      schema={configurationSchema}
      values={{
        defaultLanguage: configuration.defaultLanguage,
        timeZone: configuration.timeZone as ConfigurationValues['timeZone'],
        theme: configuration.theme,
        domain: configuration.domain,
        whiteLabel: configuration.whiteLabel,
        reason: '',
      }}
      onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('common.saved')))}
    >
      {own ? null : (
        <>
          <RadioField
            name="defaultLanguage"
            label={t('tenant.language')}
            required
            columns="sm:grid-cols-2"
            options={languages}
          />
          <SelectField
            name="timeZone"
            label={t('tenant.timeZone')}
            required
            options={choicesOf(timeZones, (value) => t(`timeZone.${value}`))}
          />
          <ThemeFields />
        </>
      )}
      <TextField name="domain" label={t('tenant.domain')} hint={t('tenant.domainHint')} />
      <CheckField
        name="whiteLabel"
        label={t('tenant.whiteLabel')}
        hint={t('tenant.whiteLabelHint')}
      />
      <LivePreview detail={detail} />
      <TextAreaField name="reason" label={t('common.reason')} required most={500} />
    </FormDrawer>
  );
}

function LivePreview({ detail }: { detail: PlatformTenantDetail }) {
  const [theme, whiteLabel] = useWatch<ConfigurationValues, ['theme', 'whiteLabel']>({
    name: ['theme', 'whiteLabel'],
  });
  return (
    <BrandPreview
      name={detail.tenant.name}
      shortName={detail.tenant.shortName}
      theme={theme}
      emblem={detail.configuration.emblem}
      whiteLabel={whiteLabel}
    />
  );
}

function ModulesForm({ detail, onClose }: FormProps) {
  const t = useTranslations('Platform');
  const moduleName = useModuleNames();
  const { tenant } = detail;
  const keyFor = useSubmissionKey();
  const save = useChange(
    (values: { modules: WorkspaceId[]; reason: string }) =>
      service.entitle(tenant.id, {
        ...values,
        version: tenant.version,
        submissionKey: keyFor([tenant.version, values]),
      }),
    usePlatformKey('tenants', tenant.id),
  );
  return (
    <FormDrawer<{ modules: WorkspaceId[]; reason: string }>
      {...drawer(onClose)}
      title={t('tenant.modules')}
      description={t('tenant.modulesBody')}
      schema={z.object({ modules: ids(), reason: reasonText() })}
      values={{ modules: detail.modules, reason: '' }}
      onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('common.saved')))}
    >
      <ChecksField
        name="modules"
        label={t('tenant.modules')}
        options={detail.availableModules.map((id) => ({ value: id, label: moduleName(id) }))}
      />
      <TextAreaField name="reason" label={t('common.reason')} required most={500} />
    </FormDrawer>
  );
}

function StateForm({ detail, onClose }: FormProps) {
  const t = useTranslations('Platform');
  const { tenant } = detail;
  const keyFor = useSubmissionKey();
  const save = useChange((values: { to: PlatformTenantState; reason: string }) =>
    service.askLifecycle(tenant.id, {
      ...values,
      version: tenant.version,
      submissionKey: keyFor([tenant.version, values]),
    }),
  );
  return (
    <FormDrawer<{ to: PlatformTenantState; reason: string }>
      {...drawer(onClose)}
      title={t('tenant.changeState')}
      description={t('tenant.changeStateBody')}
      submitLabel={t('tenant.sendRequest')}
      schema={z.object({ to: choice(), reason: reasonText() })}
      values={{ to: '' as PlatformTenantState, reason: '' }}
      onSubmit={(values) =>
        save.mutateAsync(values).then(() => toast.success(t('tenant.requestSent')))
      }
    >
      <RadioField
        name="to"
        label={t('tenant.newState')}
        required
        options={detail.nextStates.map((value) => ({
          value,
          label: t(`state.${value}`),
          hint: t(`stateHint.${value}`),
        }))}
      />
      <TextAreaField name="reason" label={t('common.reason')} required most={500} />
    </FormDrawer>
  );
}

interface RequestValues {
  kind: PlatformDataRequestKind;
  requester: string;
  reason: string;
  retentionMonths: number;
}

function RequestForm({ detail, onClose }: FormProps) {
  const t = useTranslations('Platform');
  const { tenant } = detail;
  const keyFor = useSubmissionKey();
  const save = useChange((values: RequestValues) =>
    service.logDataRequest(tenant.id, {
      ...values,
      retentionMonths: values.kind === 'retention' ? values.retentionMonths : null,
      submissionKey: keyFor(values),
    }),
  );
  return (
    <FormDrawer<RequestValues>
      {...drawer(onClose)}
      title={t('requests.log')}
      description={t('requests.dataBody')}
      schema={z.object({
        kind: choice(),
        requester: text(),
        reason: reasonText(),
        retentionMonths: whole(12, 120),
      })}
      values={{
        kind: 'export',
        requester: '',
        reason: '',
        retentionMonths: detail.retentionMonths,
      }}
      onSubmit={(values) =>
        save.mutateAsync(values).then(() => toast.success(t('tenant.requestSent')))
      }
    >
      <RadioField
        name="kind"
        label={t('requests.kind')}
        required
        options={requestKinds.map((value) => ({
          value,
          label: t(`requestKind.${value}`),
          hint: t(`requests.kindHint.${value}`),
        }))}
      />
      <RetentionField />
      <TextField name="requester" label={t('requests.requesterLabel')} required most={120} />
      <TextAreaField name="reason" label={t('common.reason')} required most={500} />
    </FormDrawer>
  );
}

function RetentionField() {
  const t = useTranslations('Platform.requests');
  const kind = useWatch<RequestValues, 'kind'>({ name: 'kind' });
  return kind === 'retention' ? (
    <NumberField
      name="retentionMonths"
      label={t('retentionMonths')}
      hint={t('retentionHint')}
      min={12}
      max={120}
      className="max-w-xs"
    />
  ) : null;
}
