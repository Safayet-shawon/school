'use client';

import { PackageCheck, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { ApiProblem, toProblem } from '@/api/problem';
import { assetsService as service, type AssetSourceQuery } from '@/api/services/assets';
import type {
  AssetCondition,
  AssetManualInput,
  AssetSource,
  Department,
  LocalizedText,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Checkbox } from '@/design-system/components/choice';
import { FieldError } from '@/design-system/components/field';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField } from '@/shared/finance/money-field';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import {
  BothLanguages,
  DateField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { bothLanguages, choice, day, optionalText, text } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { useErrorText } from '@/shared/forms/use-error-text';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { MakerFields } from './action-form';
import {
  conditionSchema,
  dayOf,
  departmentSchema,
  minorOf,
  optionalDay,
  optionalTaka,
  PlaceFields,
  placeSchema,
  type PlaceValues,
} from './form-parts';
import { ListCard, useAssetChoices } from './parts';
import { useAssetSetup, useSources } from './queries';
import { sourceKeys } from './views';

/** As many as one request may hold. */
const most = 50;

/** From an issue of the store, unit by unit, or by hand for what the school already owned. */
export function RegistrationPage({ today }: { today: string }) {
  const t = useTranslations('Assets.registration');
  const can = useCan();
  const [byHand, setByHand] = useState(false);
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          <Button onClick={() => setByHand(true)}>
            <Plus aria-hidden />
            {t('manual')}
          </Button>
        }
      />
      {can('assets.manage') && can('assets.view') ? (
        <Sources />
      ) : (
        <p className="text-ink-secondary">{t('wholeSchool')}</p>
      )}
      {byHand ? <ManualForm today={today} onClose={() => setByHand(false)} /> : null}
    </>
  );
}

function Sources() {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const list = useUrlList(sourceKeys);
  const [chosen, setChosen] = useState<AssetSource | null>(null);
  return (
    <>
      <ListCard
        title={t('registration.sources')}
        list={list}
        query={useSources(list.query as AssetSourceQuery)}
        search={t('registration.search')}
        filters={[
          {
            key: 'state',
            label: t('registration.state'),
            all: t('registration.allStates'),
            options: [
              { value: 'open', label: t('registration.openState') },
              { value: 'done', label: t('registration.doneState') },
            ],
          },
        ]}
        empty={{
          icon: PackageCheck,
          title: t('registration.none'),
          body: t('registration.noneBody'),
        }}
        getKey={(row) => row.id}
        entry={(row) => (
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0 flex-1 basis-64">
              <p className="font-semibold">{localized(row.item.name)}</p>
              <p className="text-label text-ink-secondary">
                {row.item.sku} ·{' '}
                {t('registration.issue', {
                  number: row.issue.number,
                  date: dates.date(row.issuedOn),
                })}
              </p>
              <p className="text-label text-ink-secondary">
                {row.purchase
                  ? t('registration.order', { number: row.purchase.number })
                  : t('registration.opening')}
                {' · '}
                {t('registration.receiver', {
                  department: t(`department.${row.department}`),
                  name: row.recipient,
                })}
              </p>
              {row.valueMinor === null ? null : (
                <p className="text-label">
                  {t('registration.value')}: {money(row.valueMinor)}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={row.remaining === 0 ? 'success' : 'warning'}>
                {t('registration.progress', {
                  done: row.registeredUnits.length,
                  all: row.quantity,
                })}
              </Badge>
              {row.remaining > 0 ? (
                <Button onClick={() => setChosen(row)}>
                  {t('registration.register')}
                  <span className="sr-only">: {localized(row.item.name)}</span>
                </Button>
              ) : null}
            </div>
          </div>
        )}
      />
      {chosen ? <SourceForm source={chosen} onClose={() => setChosen(null)} /> : null}
    </>
  );
}

interface Kept extends PlaceValues {
  name: LocalizedText;
  categoryId: string;
  manufacturer: string;
  model: string;
  condition: AssetCondition;
  department: Department;
  warrantyUntil: string;
}
const keptSchema = {
  name: bothLanguages(),
  categoryId: choice(),
  manufacturer: optionalText(120),
  model: optionalText(120),
  condition: conditionSchema(),
  department: departmentSchema(),
  warrantyUntil: optionalDay(),
  ...placeSchema,
};

function KeptFields({ serial }: { serial: boolean }) {
  const t = useTranslations('Assets');
  const named = useNamed();
  const choices = useAssetChoices();
  const setup = useAssetSetup().data;
  return (
    <>
      <BothLanguages name="name" label={t('form.name')} />
      <TwoColumns>
        <SelectField
          name="categoryId"
          label={t('common.category')}
          required
          options={named(setup?.categories.filter(({ status }) => status === 'active'))}
        />
        <SelectField
          name="department"
          label={t('common.department')}
          required
          options={choices.departments}
        />
        <SelectField
          name="condition"
          label={t('common.condition')}
          required
          options={choices.conditions}
        />
        <DateField name="warrantyUntil" label={t('detail.warranty')} required={false} />
      </TwoColumns>
      <MakerFields serial={serial} />
      <PlaceFields />
    </>
  );
}

interface UnitValues {
  unit: number;
  chosen: boolean;
  serialNumber: string;
  tag: string;
}
interface SourceValues extends Kept {
  units: UnitValues[];
}

/** The place of a sent unit in the form, because only the chosen ones are sent. */
const sentUnits = (units: UnitValues[]) =>
  units.flatMap((unit, index) => (unit.chosen ? [{ ...unit, index }] : []));

function SourceForm({ source, onClose }: { source: AssetSource; onClose: () => void }) {
  const t = useTranslations('Assets.registration');
  const localized = useLocalized();
  const campuses = useAssetSetup().data?.campuses;
  const keyFor = useSubmissionKey();
  const save = useChange(async ({ units, warrantyUntil, ...rest }: SourceValues) => {
    const sent = sentUnits(units);
    const body = {
      ...rest,
      sourceId: source.id,
      warrantyUntil: dayOf(warrantyUntil),
      units: sent.map(({ unit, serialNumber, tag }) => ({
        unit,
        serialNumber,
        tag: tag.trim() || null,
      })),
    };
    try {
      return await service.register({ ...body, submissionKey: keyFor(body) });
    } catch (error) {
      throw backInPlace(error, sent);
    }
  });
  const open = Array.from({ length: source.quantity }, (_, index) => index + 1)
    .filter((unit) => !source.registeredUnits.includes(unit))
    .slice(0, most);
  const item = localized(source.item.name);
  return (
    <FormDrawer<SourceValues>
      open
      onOpenChange={onClose}
      title={t('formTitle', { item })}
      description={t('formBody')}
      submitLabel={t('register')}
      schema={z.object({
        ...keptSchema,
        units: z
          .array(
            z.object({
              unit: z.number(),
              chosen: z.boolean(),
              serialNumber: optionalText(60),
              tag: optionalText(30),
            }),
          )
          .check(z.refine((units) => units.some(({ chosen }) => chosen), 'nothing_chosen')),
      })}
      values={{
        name: source.item.name,
        categoryId: '',
        manufacturer: '',
        model: '',
        condition: 'new',
        department: source.department,
        warrantyUntil: '',
        campusId: campuses?.length === 1 ? campuses[0]!.id : '',
        roomId: null,
        place: '',
        units: open.map((unit) => ({ unit, chosen: true, serialNumber: '', tag: '' })),
      }}
      onSubmit={async (values) => {
        const { assets } = await save.mutateAsync(values);
        const tags = assets.map(({ tag }) => tag).join(', ');
        toast.success(t('done', { count: assets.length, tags }));
      }}
    >
      <KeptFields serial={false} />
      <UnitFields />
    </FormDrawer>
  );
}

/** A refusal names the second unit that was sent. In the form that can be the fifth line. */
function backInPlace(error: unknown, sent: { index: number }[]) {
  const problem = toProblem(error);
  const fields = Object.fromEntries(
    Object.entries(problem.fields).map(([field, code]) => {
      const [, at, rest] = /^units\.(\d+)\.(.+)$/.exec(field) ?? [];
      // The number of a unit cannot be typed, so a word about it stands at its first box.
      return [
        at === undefined
          ? field
          : `units.${sent[Number(at)]?.index ?? at}.${rest === 'unit' ? 'serialNumber' : rest}`,
        code,
      ];
    }),
  );
  const { status, code, message } = problem;
  return new ApiProblem({ status, code, title: message, fields });
}

function UnitFields() {
  const t = useTranslations('Assets');
  const format = useFormat();
  const words = useErrorText();
  const { setValue, formState } = useFormContext<SourceValues>();
  const units = useWatch({ name: 'units' }) as UnitValues[];
  const error = formState.errors.units;
  return (
    <fieldset>
      <legend className="text-label font-semibold">{t('registration.units')}</legend>
      <p className="text-caption text-ink-muted">
        {t('registration.most', { count: most })} {t('form.tagHint')}
      </p>
      <ul className="mt-2 divide-y divide-line rounded-control border border-line">
        {units.map((unit, index) => {
          const name = t('registration.unit', { number: unit.unit });
          return (
            <li key={unit.unit} className="grid gap-2 px-3 py-2">
              <Checkbox
                label={name}
                checked={unit.chosen}
                onCheckedChange={(checked) =>
                  setValue(`units.${index}.chosen`, checked === true, {
                    shouldDirty: true,
                    shouldValidate: formState.isSubmitted,
                  })
                }
              />
              {unit.chosen ? (
                <div role="group" aria-label={name}>
                  <TwoColumns>
                    <TextField name={`units.${index}.serialNumber`} label={t('detail.serial')} />
                    <TextField name={`units.${index}.tag`} label={t('form.tag')} />
                  </TwoColumns>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <FieldError message={words(error?.message ?? error?.root?.message)} />
      <p className="sr-only" aria-live="polite">
        {format.number(units.filter(({ chosen }) => chosen).length)}
      </p>
    </fieldset>
  );
}

interface ManualValues extends Kept {
  description: string;
  tag: string;
  serialNumber: string;
  acquiredOn: string;
  method: AssetManualInput['method'];
  cost: string;
  provenance: string;
}

function ManualForm({ today, onClose }: { today: string; onClose: () => void }) {
  const t = useTranslations('Assets');
  const can = useCan();
  const campuses = useAssetSetup().data?.campuses;
  const keyFor = useSubmissionKey();
  const methods = ['earlier_purchase', 'donation', 'government', 'other'] as const;
  const save = useChange(({ cost, tag, warrantyUntil, ...rest }: ManualValues) => {
    const body = {
      ...rest,
      tag: tag.trim() || null,
      warrantyUntil: dayOf(warrantyUntil),
      costMinor: minorOf(cost),
    };
    return service.registerByHand({ ...body, submissionKey: keyFor(body) });
  });
  return (
    <FormDrawer<ManualValues>
      open
      onOpenChange={onClose}
      title={t('registration.manual')}
      description={t('registration.manualBody')}
      submitLabel={t('registration.register')}
      schema={z.object({
        ...keptSchema,
        description: optionalText(500),
        tag: optionalText(30),
        serialNumber: optionalText(60),
        acquiredOn: day(),
        method: z.enum(methods),
        cost: optionalTaka(),
        provenance: text(500),
      })}
      values={{
        name: { en: '', bn: '' },
        categoryId: '',
        manufacturer: '',
        model: '',
        serialNumber: '',
        condition: 'good',
        department: 'administration',
        warrantyUntil: '',
        campusId: campuses?.length === 1 ? campuses[0]!.id : '',
        roomId: null,
        place: '',
        description: '',
        tag: '',
        acquiredOn: '',
        method: 'earlier_purchase',
        cost: '',
        provenance: '',
      }}
      onSubmit={async (values) => {
        const { asset } = await save.mutateAsync(values);
        toast.success(t('registration.done', { count: 1, tags: asset.tag }));
      }}
    >
      <KeptFields serial />
      <TwoColumns>
        <SelectField
          name="method"
          label={t('detail.method')}
          required
          options={methods.map((value) => ({ value, label: t(`method.${value}`) }))}
        />
        <DateField name="acquiredOn" label={t('detail.acquired')} max={today} />
        {can('assets.costs') ? (
          <MoneyField name="cost" label={t('common.cost')} hint={t('common.optionalCost')} />
        ) : null}
        <TextField name="tag" label={t('form.tag')} hint={t('form.tagHint')} />
      </TwoColumns>
      <TextAreaField
        name="provenance"
        label={t('registration.provenance')}
        hint={t('registration.provenanceHint')}
        required
        most={500}
      />
      <TextAreaField name="description" label={t('detail.description')} most={500} />
    </FormDrawer>
  );
}
