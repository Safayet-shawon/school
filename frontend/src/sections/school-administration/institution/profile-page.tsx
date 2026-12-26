'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { settingsService } from '@/api/services/administration';
import type { InstitutionProfile, InstitutionSettings } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { useDigits } from '@/i18n/use-format';
import { useLocalized } from '@/i18n/localized';
import { Emblem } from '@/platform/tenancy/emblem';
import { QueryView } from '@/shared/shell/query-view';
import { BothLanguages, SelectField, TextField, TwoColumns } from '../kit/fields';
import { PageHeader } from '../kit/page-header';
import { bothLanguages, optionalText, shortCode, text } from '../kit/schemas';
import { useSaveSettings, useSettings } from './queries';
import { FormCard, SettingsForm } from './settings-form';

const kinds = ['school', 'college', 'school_college'] as const;

const schema = z.object({
  name: bothLanguages(),
  shortName: bothLanguages(),
  code: shortCode(),
  eiin: z.string().check(z.trim(), z.regex(/^(\d{6})?$/, 'eiin')),
  kind: z.enum(kinds),
  address: bothLanguages(),
  phone: text().check(z.regex(/^(\+?[\d\s()-]{6,20})?$/, 'phone')),
  email: text().check(z.regex(/^([^\s@]+@[^\s@]+\.[^\s@]+)?$/, 'email')),
  website: optionalText().check(z.regex(/^(https?:\/\/[^\s]+\.[^\s]+)?$/, 'website')),
});

export function ProfilePage() {
  const nav = useTranslations('Shell');
  const t = useTranslations('Admin.profile');
  const common = useTranslations('Common');
  const query = useSettings();
  return (
    <>
      <PageHeader title={nav('nav_profile')} description={t('description')} />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(settings) => <ProfileForm key={settings.version} settings={settings} />}
      </QueryView>
    </>
  );
}

function ProfileForm({ settings }: { settings: InstitutionSettings }) {
  const t = useTranslations('Admin.profile');
  const save = useSaveSettings(settingsService.saveProfile);
  return (
    <SettingsForm<InstitutionProfile>
      schema={schema}
      values={settings.profile}
      onSubmit={(profile) => save.mutateAsync({ version: settings.version, profile })}
    >
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-4">
          <FormCard title={t('identity')}>
            <BothLanguages name="name" label={t('name')} />
            <BothLanguages name="shortName" label={t('shortName')} hint={t('shortNameHint')} />
            <TwoColumns>
              <TextField name="code" label={t('code')} required />
              <TextField
                name="eiin"
                label={t('eiin')}
                hint={t('eiinHint')}
                inputMode="numeric"
                maxLength={6}
              />
            </TwoColumns>
            <SelectField
              name="kind"
              label={t('kind')}
              required
              options={kinds.map((value) => ({ value, label: t(`kind_${value}`) }))}
              className="sm:max-w-xs"
            />
          </FormCard>
          <FormCard title={t('contact')}>
            <BothLanguages name="address" label={t('address')} />
            <TwoColumns>
              <TextField name="phone" label={t('phone')} type="tel" required />
              <TextField name="email" label={t('email')} type="email" required />
            </TwoColumns>
            <TextField name="website" label={t('website')} type="url" />
          </FormCard>
        </div>
        <aside className="grid gap-4 max-xl:order-first xl:sticky xl:top-24">
          <IdentityPreview settings={settings} />
          <Alert tone="info" title={t('demo')}>
            {t('demoBody')}
          </Alert>
        </aside>
      </div>
    </SettingsForm>
  );
}

/** The school's name plate, following the form while someone types. */
function IdentityPreview({ settings }: { settings: InstitutionSettings }) {
  const t = useTranslations('Admin.profile');
  const localized = useLocalized();
  const digits = useDigits();
  const { control } = useFormContext<InstitutionProfile>();
  const profile = useWatch({ control }) as InstitutionProfile;
  return (
    <section
      aria-label={t('preview')}
      className="meridian-field on-signature rounded-card p-5 text-white [--sun-x:88%] [--sun-y:-20%]"
    >
      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-control bg-white p-2">
          <Emblem emblem={settings.emblem} height={48} className="h-12 w-auto" />
        </span>
        <div className="min-w-0">
          <p className="text-lead font-semibold text-balance">{localized(profile.name)}</p>
          <p className="text-label text-signature-ink">{localized(profile.shortName)}</p>
        </div>
      </div>
      <dl className="mt-5 grid gap-1 border-t border-signature-line pt-4 text-label text-signature-ink">
        <div className="flex justify-between gap-4">
          <dt>{t('code')}</dt>
          <dd className="font-semibold text-white">{digits(profile.code)}</dd>
        </div>
        {profile.eiin ? (
          <div className="flex justify-between gap-4">
            <dt>{t('eiin')}</dt>
            <dd className="font-semibold text-white">{digits(profile.eiin)}</dd>
          </div>
        ) : null}
      </dl>
      <p className="mt-2 text-label text-signature-ink">{localized(profile.address)}</p>
    </section>
  );
}
