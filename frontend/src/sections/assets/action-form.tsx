'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { assetsService as service } from '@/api/services/assets';
import type {
  AssetAction,
  AssetCondition,
  AssetDetail,
  AssetDisposalMethod,
  AssetDocumentKind,
  AssetIncidentKind,
  AssetMaintenanceKind,
  Department,
} from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { plainTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField } from '@/shared/finance/money-field';
import { useNamed } from '@/shared/finance/use-scope-filters';
import {
  BothLanguages,
  DateField,
  RadioField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import {
  bothLanguages,
  choice,
  day,
  maybe,
  optionalText,
  text,
  type FormSchema,
} from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import {
  conditionSchema,
  custodianSchema,
  CustodianFields,
  dayOf,
  departmentSchema,
  minorOf,
  noCustodian,
  optionalDay,
  optionalTaka,
  PlaceFields,
  placeOf,
  placeSchema,
  targetOf,
  type CustodianValues,
  type PlaceValues,
} from './form-parts';
import { useAssetChoices } from './parts';
import { useAssetKey, useAssetSetup } from './queries';

interface FormProps {
  detail: AssetDetail;
  /** The day at the school, which can differ from the day of the device. */
  today: string;
  onClose: () => void;
}

/** The form for one step. Which steps are offered is decided by the API, with the asset itself. */
export function ActionForm({ action, ...props }: FormProps & { action: AssetAction }) {
  const Form = forms[action];
  return <Form {...props} />;
}

interface DrawerProps<T extends object> extends FormProps {
  action: AssetAction;
  about?: string;
  /** The answer is a piece of work or a request, not the asset. So the asset is read again. */
  answersOther?: boolean;
  schema: FormSchema;
  values: T;
  send: (
    values: T,
    command: { version: number; submissionKey: string },
    assetId: string,
  ) => Promise<unknown>;
  children: ReactNode;
}

function StepDrawer<T extends object>({
  detail: { asset },
  onClose,
  action,
  about,
  answersOther,
  schema,
  values,
  send,
  children,
}: DrawerProps<T>) {
  const t = useTranslations('Assets');
  const keyFor = useSubmissionKey();
  const assetKey = useAssetKey(asset.id);
  const save = useChange(
    (input: T) =>
      send(
        input,
        { version: asset.version, submissionKey: keyFor([asset.id, asset.version, input]) },
        asset.id,
      ),
    answersOther ? undefined : assetKey,
  );
  return (
    <FormDrawer
      open
      onOpenChange={onClose}
      title={`${t(`action.${action}`)}: ${asset.tag}`}
      description={about}
      schema={schema}
      values={values as never}
      submitLabel={t(`action.${action}`)}
      onSubmit={async (input) => {
        await save.mutateAsync(input as T);
        toast.success(t('form.saved'));
      }}
    >
      {children}
    </FormDrawer>
  );
}

const reasonText = () => text(500);

function EditForm(props: FormProps) {
  const { asset, description, manufacturer, model } = props.detail;
  const t = useTranslations('Assets');
  const choices = useAssetChoices();
  const named = useNamed();
  const categories = useAssetSetup().data?.categories.filter(
    ({ id, status }) => status === 'active' || id === asset.category.id,
  );
  return (
    <StepDrawer
      {...props}
      action="edit"
      about={t('form.editBody')}
      schema={z.object({
        name: bothLanguages(),
        description: optionalText(500),
        categoryId: choice(),
        serialNumber: optionalText(60),
        manufacturer: optionalText(120),
        model: optionalText(120),
        department: departmentSchema(),
        warrantyUntil: optionalDay(),
        reason: reasonText(),
      })}
      values={{
        name: asset.name,
        description,
        categoryId: asset.category.id,
        serialNumber: asset.serialNumber,
        manufacturer,
        model,
        department: asset.department as Department,
        warrantyUntil: asset.warrantyUntil ?? '',
        reason: '',
      }}
      send={(values, command, id) =>
        service.change(id, { ...values, ...command, warrantyUntil: dayOf(values.warrantyUntil) })
      }
    >
      <BothLanguages name="name" label={t('form.name')} />
      <TwoColumns>
        <SelectField
          name="categoryId"
          label={t('common.category')}
          required
          options={named(categories)}
        />
        <SelectField
          name="department"
          label={t('common.department')}
          required
          options={choices.departments}
        />
      </TwoColumns>
      <MakerFields />
      <DateField name="warrantyUntil" label={t('detail.warranty')} required={false} />
      <TextAreaField name="description" label={t('detail.description')} most={500} />
      <TextAreaField name="reason" label={t('common.reason')} required most={500} />
    </StepDrawer>
  );
}

export function MakerFields({ serial = true }: { serial?: boolean }) {
  const t = useTranslations('Assets.detail');
  return (
    <TwoColumns>
      <TextField name="manufacturer" label={t('maker')} most={120} />
      <TextField name="model" label={t('model')} most={120} />
      {serial ? <TextField name="serialNumber" label={t('serial')} most={60} /> : null}
    </TwoColumns>
  );
}

function CostForm(props: FormProps) {
  const t = useTranslations('Assets');
  const { costMinor } = props.detail.asset;
  return (
    <StepDrawer
      {...props}
      action="correct_cost"
      about={t('form.costBody')}
      schema={z.object({ cost: optionalTaka(), reason: reasonText() })}
      values={{ cost: costMinor === null ? '' : plainTaka(costMinor), reason: '' }}
      send={({ cost, reason }, command, id) =>
        service.correctCost(id, { ...command, costMinor: minorOf(cost), reason })
      }
    >
      <MoneyField name="cost" label={t('common.cost')} hint={t('common.optionalCost')} />
      <TextAreaField name="reason" label={t('common.reason')} required most={500} />
    </StepDrawer>
  );
}

function DocumentForm(props: FormProps) {
  const t = useTranslations('Assets');
  const kinds = ['invoice', 'warranty', 'manual', 'photo', 'other'] as const;
  return (
    <StepDrawer
      {...props}
      action="add_document"
      about={t('detail.documentsHint')}
      schema={z.object({ title: text(120), kind: z.enum(kinds), reference: text(200) })}
      values={{ title: '', kind: 'invoice' as AssetDocumentKind, reference: '' }}
      send={(values, command, id) => service.addDocument(id, { ...command, ...values })}
    >
      <TextField name="title" label={t('form.documentTitle')} required most={120} />
      <SelectField
        name="kind"
        label={t('form.documentKind')}
        required
        options={kinds.map((value) => ({ value, label: t(`form.documentKinds.${value}`) }))}
      />
      <TextField
        name="reference"
        label={t('form.reference')}
        hint={t('form.referenceHint')}
        required
        most={200}
      />
    </StepDrawer>
  );
}

function AssignForm(props: FormProps) {
  const t = useTranslations('Assets.form');
  return (
    <StepDrawer
      {...props}
      action="assign"
      about={t('assignBody')}
      schema={z.object({
        custodian: custodianSchema(),
        purpose: optionalText(500),
        expectedReturnOn: optionalDay(),
      })}
      values={{ custodian: noCustodian as CustodianValues, purpose: '', expectedReturnOn: '' }}
      send={({ custodian, purpose, expectedReturnOn }, command, id) =>
        service.assign(id, {
          ...command,
          custodian: targetOf(custodian)!,
          purpose,
          expectedReturnOn: dayOf(expectedReturnOn),
        })
      }
    >
      <CustodianFields />
      <TextAreaField name="purpose" label={t('purpose')} most={500} />
      <DateField name="expectedReturnOn" label={t('back')} required={false} min={props.today} />
    </StepDrawer>
  );
}

function ConditionField() {
  const t = useTranslations('Assets.common');
  const choices = useAssetChoices();
  return (
    <SelectField name="condition" label={t('condition')} required options={choices.conditions} />
  );
}

interface BackValues extends PlaceValues {
  condition: AssetCondition;
  note: string;
}
const backSchema = (note: 'optional' | 'required') =>
  z.object({
    ...placeSchema,
    condition: conditionSchema(),
    note: note === 'required' ? reasonText() : optionalText(500),
  });

function ReturnForm(props: FormProps) {
  const { asset } = props.detail;
  const t = useTranslations('Assets');
  const values: BackValues = { ...placeOf(asset.place), condition: asset.condition, note: '' };
  return (
    <StepDrawer
      {...props}
      action="return"
      about={t('form.returnBody')}
      schema={backSchema('optional')}
      values={values}
      send={(input, command, id) => service.takeBack(id, { ...command, ...input })}
    >
      <ConditionField />
      <PlaceFields />
      <TextAreaField name="note" label={t('common.note')} most={500} />
    </StepDrawer>
  );
}

function RecoverForm(props: FormProps) {
  const { asset } = props.detail;
  const t = useTranslations('Assets');
  const values: BackValues = { ...placeOf(asset.place), condition: asset.condition, note: '' };
  return (
    <StepDrawer
      {...props}
      action="recover"
      about={t('form.recoverBody')}
      schema={backSchema('required')}
      values={values}
      send={(input, command, id) => service.recover(id, { ...command, ...input })}
    >
      <ConditionField />
      <PlaceFields />
      <TextAreaField name="note" label={t('common.note')} required most={500} />
    </StepDrawer>
  );
}

function TransferForm(props: FormProps) {
  const t = useTranslations('Assets');
  return (
    <StepDrawer
      {...props}
      action="transfer"
      about={t('form.transferBody')}
      schema={z.object({ ...placeSchema, custodian: custodianSchema(), reason: reasonText() })}
      values={{
        ...placeOf(props.detail.asset.place),
        custodian: { ...noCustodian, kind: 'keep' } as CustodianValues,
        reason: '',
      }}
      send={({ custodian, ...rest }, command, id) =>
        service.transfer(id, { ...command, ...rest, custodian: targetOf(custodian) })
      }
    >
      <PlaceFields />
      <CustodianFields keep />
      <TextAreaField name="reason" label={t('common.reason')} required most={500} />
    </StepDrawer>
  );
}

function IncidentForm(props: FormProps) {
  const t = useTranslations('Assets.form');
  const kinds = ['damage', 'loss', 'theft'] as const;
  return (
    <StepDrawer
      {...props}
      action="report_incident"
      schema={z.object({ kind: z.enum(kinds), happenedOn: day(), description: reasonText() })}
      values={{ kind: 'damage' as AssetIncidentKind, happenedOn: props.today, description: '' }}
      send={(values, command, id) => service.reportIncident(id, { ...command, ...values })}
    >
      <RadioField
        name="kind"
        label={t('incidentKind')}
        required
        options={kinds.map((value) => ({
          value,
          label: t(`incidentKinds.${value}`),
          hint: t(`incidentHints.${value}`),
        }))}
      />
      <DateField name="happenedOn" label={t('happenedOn')} max={props.today} />
      <TextAreaField name="description" label={t('describe')} required most={500} />
    </StepDrawer>
  );
}

interface WorkValues {
  kind: AssetMaintenanceKind;
  description: string;
  dueOn: string;
  provider: string;
  repeatMonths: string | null;
  cost: string;
}

function WorkForm(props: FormProps) {
  const t = useTranslations('Assets');
  const kinds = ['repair', 'preventive', 'inspection'] as const;
  const values: WorkValues = {
    kind: 'repair',
    description: '',
    dueOn: '',
    provider: '',
    repeatMonths: null,
    cost: '',
  };
  return (
    <StepDrawer
      {...props}
      action="plan_maintenance"
      answersOther
      about={t('form.workHint')}
      schema={z
        .object({
          kind: z.enum(kinds),
          description: reasonText(),
          dueOn: optionalDay(),
          provider: optionalText(120),
          repeatMonths: maybe(),
          cost: optionalTaka(),
        })
        .check(
          z.refine((value) => value.kind === 'repair' || value.dueOn !== '', {
            error: 'required',
            path: ['dueOn'],
          }),
        )}
      values={values}
      send={({ cost, dueOn, repeatMonths, ...rest }, { submissionKey }, assetId) =>
        service.planWork({
          ...rest,
          assetId,
          submissionKey,
          dueOn: dayOf(dueOn),
          repeatMonths: rest.kind === 'repair' || !repeatMonths ? null : Number(repeatMonths),
          estimatedCostMinor: minorOf(cost),
        })
      }
    >
      <RadioField
        name="kind"
        label={t('form.workKind')}
        required
        options={kinds.map((value) => ({ value, label: t(`work.kinds.${value}`) }))}
      />
      <TextAreaField name="description" label={t('form.describe')} required most={500} />
      <TwoColumns>
        <DateField
          name="dueOn"
          label={t('form.dueOn')}
          hint={t('form.dueHint')}
          required={false}
          min={props.today}
        />
        <RepeatField />
      </TwoColumns>
      <TextField name="provider" label={t('form.provider')} most={120} />
      {props.detail.costVisible ? <MoneyField name="cost" label={t('form.estimatedCost')} /> : null}
    </StepDrawer>
  );
}

function RepeatField() {
  const t = useTranslations('Assets');
  const kind = useWatch({ name: 'kind' }) as AssetMaintenanceKind;
  if (kind === 'repair') return null;
  return (
    <SelectField
      name="repeatMonths"
      label={t('form.repeat')}
      noneLabel={t('form.repeatNone')}
      options={[1, 3, 6, 12, 24].map((count) => ({
        value: String(count),
        label: t('detail.months', { count }),
      }))}
    />
  );
}

function DisposalForm(props: FormProps) {
  const t = useTranslations('Assets');
  const methods = ['sale', 'scrap', 'donation', 'write_off'] as const;
  // What is missing can only be written off, so nothing else is offered.
  const offered = props.detail.asset.status === 'missing' ? (['write_off'] as const) : methods;
  return (
    <StepDrawer
      {...props}
      action="request_disposal"
      answersOther
      about={t('form.disposalBody')}
      schema={z.object({
        method: z.enum(methods),
        reason: reasonText(),
        support: optionalText(500),
      })}
      values={{ method: offered[0] as AssetDisposalMethod, reason: '', support: '' }}
      send={(values, { submissionKey }, assetId) =>
        service.askDisposal({ ...values, assetId, submissionKey })
      }
    >
      <RadioField
        name="method"
        label={t('form.disposalMethod')}
        required
        options={offered.map((value) => ({ value, label: t(`disposal.methods.${value}`) }))}
      />
      <TextAreaField name="reason" label={t('common.reason')} required most={500} />
      <TextAreaField
        name="support"
        label={t('form.support')}
        hint={t('form.supportHint')}
        most={500}
      />
    </StepDrawer>
  );
}

const forms: Record<AssetAction, (props: FormProps) => ReactNode> = {
  edit: EditForm,
  correct_cost: CostForm,
  add_document: DocumentForm,
  assign: AssignForm,
  return: ReturnForm,
  transfer: TransferForm,
  report_incident: IncidentForm,
  recover: RecoverForm,
  plan_maintenance: WorkForm,
  request_disposal: DisposalForm,
};
