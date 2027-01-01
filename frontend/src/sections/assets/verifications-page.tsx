'use client';

import { ClipboardCheck, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { assetsService as service, type AssetVerificationQuery } from '@/api/services/assets';
import type { AssetVerification, Department } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useCanAnywhere } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { SelectField, TextField, TwoColumns } from '@/shared/forms/fields';
import { choice, maybe, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { departmentSchema, PlaceFields } from './form-parts';
import { CheckBadge, ListCard, useAssetChoices, useAssetPath } from './parts';
import { useAssetSetup, useChecks } from './queries';
import { checkKeys } from './views';

/** "Main campus, Computer laboratory, ICT" */
export function useCheckScope() {
  const localized = useLocalized();
  const departments = useTranslations('Assets.department');
  return ({ campus, room, department, category }: AssetVerification) =>
    [
      localized(campus.name),
      room ? localized(room.name) : '',
      department ? departments(department) : '',
      category ? localized(category.name) : '',
    ]
      .filter(Boolean)
      .join(', ');
}

export function VerificationsPage() {
  const t = useTranslations('Assets.check');
  const common = useTranslations('Assets.common');
  const localized = useLocalized();
  const moment = useMoment();
  const path = useAssetPath();
  const scope = useCheckScope();
  const can = useCanAnywhere();
  const list = useUrlList(checkKeys);
  const [starting, setStarting] = useState(false);
  const start = can('assets.verify') ? (
    <Button onClick={() => setStarting(true)}>
      <Plus aria-hidden />
      {t('start')}
    </Button>
  ) : null;
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} action={start} />
      <ListCard
        title={t('title')}
        list={list}
        query={useChecks(list.query as AssetVerificationQuery)}
        filters={[
          {
            key: 'status',
            label: common('status'),
            all: common('allStatuses'),
            options: (['open', 'review', 'closed', 'cancelled'] as const).map((value) => ({
              value,
              label: t(`status.${value}`),
            })),
          },
        ]}
        empty={{ icon: ClipboardCheck, title: t('none'), body: t('noneBody') }}
        getKey={(row) => row.id}
        entry={(row) => (
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
            <div className="min-w-0 flex-1 basis-64">
              <Link
                href={path(`/verifications/${row.id}`)}
                className="inline-flex min-h-11 items-center font-semibold wrap-anywhere hover:text-primary hover:underline md:min-h-0"
              >
                {row.title}
              </Link>
              <p className="text-label text-ink-secondary">
                {row.number} · {scope(row)}
              </p>
              <p className="text-label text-ink-secondary">
                {t('begun', { when: moment(row.startedAt), name: localized(row.startedBy.name) })}
              </p>
              <p className="text-label">
                {t('progress', { done: row.expected - row.waiting, all: row.expected })}
              </p>
            </div>
            <CheckBadge status={row.status} />
          </div>
        )}
      />
      {starting ? <StartForm onClose={() => setStarting(false)} /> : null}
    </>
  );
}

interface StartValues {
  title: string;
  campusId: string;
  roomId: string | null;
  department: Department | null;
  categoryId: string | null;
}

function StartForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations('Assets');
  const named = useNamed();
  const choices = useAssetChoices();
  const setup = useAssetSetup().data;
  const path = useAssetPath();
  const router = useRouter();
  const keyFor = useSubmissionKey();
  const save = useChange((values: StartValues) =>
    service.startCheck({ ...values, submissionKey: keyFor(values) }),
  );
  return (
    <FormDrawer<StartValues>
      open
      onOpenChange={onClose}
      title={t('check.start')}
      description={t('check.startBody')}
      submitLabel={t('check.start')}
      schema={z.object({
        title: text(120),
        campusId: choice(),
        roomId: maybe(),
        department: z.nullable(departmentSchema()),
        categoryId: maybe(),
      })}
      values={{
        title: '',
        campusId: setup?.campuses.length === 1 ? setup.campuses[0]!.id : '',
        roomId: null,
        department: null,
        categoryId: null,
      }}
      onSubmit={async (values) => {
        const check = await save.mutateAsync(values);
        toast.success(t('check.started'));
        router.push(path(`/verifications/${check.id}`));
      }}
    >
      <TextField name="title" label={t('check.name')} required most={120} />
      <PlaceFields withPlace={false} />
      <TwoColumns>
        <SelectField
          name="department"
          label={t('common.department')}
          noneLabel={t('common.allDepartments')}
          options={choices.departments}
        />
        <SelectField
          name="categoryId"
          label={t('common.category')}
          noneLabel={t('common.allCategories')}
          options={named(setup?.categories)}
        />
      </TwoColumns>
    </FormDrawer>
  );
}
