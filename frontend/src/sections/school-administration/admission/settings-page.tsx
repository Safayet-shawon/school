'use client';

import { useQuery } from '@tanstack/react-query';
import { ClipboardList, ExternalLink, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { admissionsService } from '@/api/services/admissions';
import type { AdmissionCycle, EnrollmentRules, RollScope } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { limits } from '@/shared/academic-planning/limits';
import { FormCard, SettingsForm } from '../institution/settings-form';
import { SelectField, TextField, TwoColumns } from '../kit/fields';
import { PageHeader } from '../kit/page-header';
import { useRefreshAdmin } from '../kit/queries';
import { StatusBadge } from '../kit/status-badge';
import { text } from '../kit/schemas';
import { useDates } from '../kit/use-dates';
import { WithReference } from '../kit/with-reference';
import { CycleActions } from './cycle-actions';
import { useCycles } from './queries';

export function AdmissionSettingsPage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admission.settings');
  return (
    <>
      <PageHeader
        title={nav('nav_admission_settings')}
        description={t('description')}
        action={
          <>
            <Button asChild variant="secondary" className="max-sm:flex-1">
              <Link href="/admission" target="_blank">
                <ExternalLink aria-hidden />
                {t('openPublic')}
              </Link>
            </Button>
            <Button asChild className="max-sm:flex-1">
              <Link href="/admin/admission/settings/new">
                <Plus aria-hidden />
                {t('add')}
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-4">
        <Cycles />
        <Rules />
      </div>
    </>
  );
}

function Cycles() {
  const t = useTranslations('Admission.settings');
  const common = useTranslations('Common');
  const query = useCycles();
  return (
    <Card aria-label={t('list')}>
      <QueryView query={query} loading={<SkeletonRows rows={3} label={common('loading')} />}>
        {({ items }) =>
          items.length === 0 ? (
            <StateMessage icon={ClipboardList} title={t('empty')} description={t('emptyBody')} />
          ) : (
            <WithReference>
              {(_, lookup) => <CycleTable rows={items} name={lookup.name} />}
            </WithReference>
          )
        }
      </QueryView>
    </Card>
  );
}

function CycleTable({
  rows,
  name,
}: {
  rows: readonly AdmissionCycle[];
  name: (id: string) => string;
}) {
  const t = useTranslations('Admission.settings');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  return (
    <DataTable
      caption={t('list')}
      rows={rows}
      getKey={(row) => row.id}
      columns={[
        {
          key: 'name',
          header: t('admission'),
          role: 'lead',
          cell: (row) => (
            <span>
              <Link
                href={`/admin/admission/settings/${row.id}`}
                className="block font-semibold hover:text-primary hover:underline"
              >
                {localized(row.name)}
              </Link>
              <span className="block text-label text-ink-muted">{name(row.yearId)}</span>
            </span>
          ),
        },
        {
          key: 'window',
          header: t('window'),
          cell: (row) => (
            <div>
              <span className="block">{dates.range(row.opensOn, row.closesOn)}</span>
              <span className="block text-label text-ink-muted">
                {row.status === 'draft'
                  ? t('state_draft')
                  : t(`state_${row.state}`, { date: dates.date(row.opensOn) })}
              </span>
            </div>
          ),
        },
        {
          key: 'seats',
          header: t('seatsFree'),
          cell: (row) =>
            t('seatsOf', {
              free: format.number(sum(row, 'available')),
              capacity: format.number(sum(row, 'capacity')),
            }),
        },
        {
          key: 'applications',
          header: t('applications'),
          cell: (row) => (row.applications === null ? '–' : format.number(row.applications)),
        },
        {
          key: 'status',
          header: words('status'),
          cell: (row) => <StatusBadge status={row.status} />,
        },
        {
          key: 'actions',
          header: words('actions'),
          role: 'action',
          align: 'end',
          cell: (row) => <CycleActions cycle={row} />,
        },
      ]}
    />
  );
}

const sum = (cycle: AdmissionCycle, key: 'available' | 'capacity') =>
  cycle.seats.reduce((total, item) => total + item[key], 0);

const scopes = ['section', 'class_shift', 'class'] as const satisfies readonly RollScope[];

const rulesSchema = z.object({
  rollScope: z.enum(scopes),
  idPrefix: z.string().check(z.trim(), z.toUpperCase(), z.regex(/^[A-Z]{2,5}-$/, 'id_prefix')),
  reason: text(limits.reason),
});

function Rules() {
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.admin.enrollmentRules,
    queryFn: ({ signal }) => admissionsService.rules(signal),
  });
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={2} label={common('loading')} />
        </Card>
      }
    >
      {(rules) => <RulesForm key={rules.version} rules={rules} />}
    </QueryView>
  );
}

/** Asked once a rule really differs. Until then there is nothing to explain. */
function Reason({ rules }: { rules: EnrollmentRules }) {
  const t = useTranslations('Admission.settings');
  const words = useTranslations('Admin.common');
  const { control } = useFormContext<RulesValues>();
  const [rollScope, idPrefix] = useWatch({ control, name: ['rollScope', 'idPrefix'] });
  if (rollScope === rules.rollScope && idPrefix === rules.idPrefix) return null;
  return (
    <TextField
      name="reason"
      most={limits.reason}
      label={t('rulesReason')}
      hint={words('reasonHint')}
      required
      className="max-w-xl"
    />
  );
}

type RulesValues = Pick<EnrollmentRules, 'rollScope' | 'idPrefix'> & { reason: string };

function RulesForm({ rules }: { rules: EnrollmentRules }) {
  const t = useTranslations('Admission.settings');
  const refresh = useRefreshAdmin();
  return (
    <SettingsForm<RulesValues>
      schema={rulesSchema}
      permission="admissions.configure"
      values={{ rollScope: rules.rollScope, idPrefix: rules.idPrefix, reason: '' }}
      onSubmit={async (values) => {
        await admissionsService.saveRules({ ...values, version: rules.version });
        await refresh();
      }}
    >
      <FormCard title={t('rules')} description={t('rulesBody')}>
        <TwoColumns>
          <SelectField
            name="rollScope"
            label={t('rollScope')}
            required
            options={scopes.map((value) => ({ value, label: t(`roll_${value}`) }))}
          />
          <TextField
            name="idPrefix"
            label={t('idPrefix')}
            hint={t('idPrefixHint')}
            maxLength={6}
            autoCapitalize="characters"
            spellCheck={false}
            required
          />
        </TwoColumns>
        <Reason rules={rules} />
      </FormCard>
    </SettingsForm>
  );
}
