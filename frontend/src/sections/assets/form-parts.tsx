'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import type { AssetCustodyTarget, AssetPlace } from '@/api/types';
import { SearchInput } from '@/design-system/components/input';
import type { RadioOption } from '@/design-system/components/choice';
import { useLocalized } from '@/i18n/localized';
import { parseTaka } from '@/platform/finance/money';
import { isCalendarDay } from '@/shared/calendar-day';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { RadioField, SelectField, TextField, TwoColumns } from '@/shared/forms/fields';
import { choice, maybe, optionalText } from '@/shared/forms/schemas';
import { useSettled } from '@/shared/records/use-settled';
import { useAssetChoices } from './parts';
import { useAssetSetup, useCustodians } from './queries';

/* ------------------------------------------------------------- What may be left empty */

export const optionalTaka = () =>
  z.string().check(z.refine((text) => text.trim() === '' || parseTaka(text) !== null, 'amount'));
export const minorOf = (text: string) => (text.trim() === '' ? null : parseTaka(text));
export const optionalDay = () =>
  z.string().check(z.refine((value) => value === '' || isCalendarDay(value), 'required'));
export const dayOf = (value: string) => value || null;
export const conditionSchema = () => z.enum(['new', 'good', 'fair', 'poor', 'damaged']);
export const departmentSchema = () =>
  z.enum([
    'administration',
    'academic',
    'science',
    'ict',
    'sports',
    'examinations',
    'accounts',
    'shop',
  ]);

/* ------------------------------------------------------------------------ Where it is */

export interface PlaceValues {
  campusId: string;
  roomId: string | null;
  place: string;
}
export const placeSchema = { campusId: choice(), roomId: maybe(), place: optionalText(120) };
export const placeOf = ({ campus, room, place }: AssetPlace): PlaceValues => ({
  campusId: campus.id,
  roomId: room?.id ?? null,
  place,
});

/** A campus, a room of it, and words for everything a room cannot say. */
export function PlaceFields({ withPlace = true }: { withPlace?: boolean }) {
  const t = useTranslations('Assets.common');
  const named = useNamed();
  const setup = useAssetSetup().data;
  const { setValue } = useFormContext();
  const campusId = useWatch({ name: 'campusId' }) as string;
  return (
    <>
      <TwoColumns>
        <SelectField
          name="campusId"
          label={t('campus')}
          required
          options={named(setup?.campuses)}
          onChoose={() => setValue('roomId', null)}
        />
        <SelectField
          name="roomId"
          label={t('room')}
          noneLabel={t('noRoom')}
          options={named(setup?.rooms.filter((room) => room.campusId === campusId))}
        />
      </TwoColumns>
      {withPlace ? (
        <TextField name="place" label={t('place')} hint={t('placeHint')} most={120} />
      ) : null}
    </>
  );
}

/* -------------------------------------------------------------------------- Who has it */

type Kind = AssetCustodyTarget['kind'] | 'keep';
export interface CustodianValues {
  kind: Kind;
  custodianId: string | null;
  department: AssetCustodyTarget['department'];
}
export const noCustodian: CustodianValues = {
  kind: 'person',
  custodianId: null,
  department: null,
};
export const custodianSchema = () =>
  z
    .object({
      kind: z.enum(['keep', 'person', 'department']),
      custodianId: maybe(),
      department: z.nullable(departmentSchema()),
    })
    .check(
      z.refine((value) => value.kind !== 'person' || value.custodianId !== null, {
        error: 'required',
        path: ['custodianId'],
      }),
      z.refine((value) => value.kind !== 'department' || value.department !== null, {
        error: 'required',
        path: ['department'],
      }),
    );

/** Only what belongs to the chosen kind is sent, even when something else was chosen before. */
export const targetOf = ({ kind, custodianId, department }: CustodianValues) =>
  kind === 'keep'
    ? null
    : {
        kind,
        custodianId: kind === 'person' ? custodianId : null,
        department: kind === 'department' ? department : null,
      };

export function CustodianFields({ keep }: { keep?: boolean }) {
  const t = useTranslations('Assets.form');
  const common = useTranslations('Assets.common');
  const choices = useAssetChoices();
  const kind = useWatch({ name: 'custodian.kind' }) as Kind;
  return (
    <>
      <RadioField
        name="custodian.kind"
        label={t(keep ? 'custodian' : 'to')}
        required
        options={[
          ...(keep ? [{ value: 'keep', label: t('keep') }] : []),
          { value: 'person', label: t('person') },
          { value: 'department', label: t('dept') },
        ]}
      />
      {kind === 'person' ? <PersonField /> : null}
      {kind === 'department' ? (
        <SelectField
          name="custodian.department"
          label={common('department')}
          required
          options={choices.departments}
        />
      ) : null}
    </>
  );
}

/** A school can have hundreds of colleagues, so they are searched and not listed. */
function PersonField() {
  const t = useTranslations('Assets.form');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<RadioOption | null>(null);
  const found = useCustodians({ page: 1, pageSize: 6, q: useSettled(search.trim()) || undefined });
  const options = (found.data?.items ?? []).map((row) => ({
    value: row.id,
    label: localized(row.name),
    hint: localized(row.title),
  }));
  // Whoever was chosen stays in sight while somebody looks for another name.
  const shown =
    chosen && !options.some(({ value }) => value === chosen.value) ? [chosen, ...options] : options;
  return (
    <div className="grid gap-2.5">
      <SearchInput
        value={search}
        onValueChange={setSearch}
        label={t('findPerson')}
        placeholder={t('findPerson')}
        clearLabel={admin('clearSearch')}
      />
      <RadioField
        name="custodian.custodianId"
        label={t('person')}
        required
        options={shown}
        onChoose={(id) => setChosen(shown.find(({ value }) => value === id) ?? null)}
      />
      {found.data && options.length === 0 ? (
        <p role="status" className="text-label text-ink-secondary">
          {t('noPerson')}
        </p>
      ) : null}
    </div>
  );
}
