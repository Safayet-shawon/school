'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { procurementService as service } from '@/api/services/inventory';
import type { RecordStatus, Supplier } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useChange } from '@/shared/academic-planning/queries';
import { BothLanguages, SelectField, TextField, TwoColumns } from '@/shared/forms/fields';
import { bothLanguages, optionalText, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';

interface Values {
  name: { en: string; bn: string };
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  status: RecordStatus;
}
const schema = z.object({
  name: bothLanguages(),
  contactPerson: text(120),
  phone: text(20),
  email: optionalText(120),
  address: optionalText(300),
  status: z.enum(['active', 'archived']),
});

export function SupplierForm({ row, onClose }: { row?: Supplier; onClose: () => void }) {
  const t = useTranslations('Inventory.suppliers');
  const states = useTranslations('Inventory.status');
  const save = useChange(({ status, ...body }: Values) =>
    row
      ? service.changeSupplier(row.id, { ...body, status, version: row.version })
      : service.addSupplier(body),
  );
  return (
    <FormDrawer<Values>
      open
      onOpenChange={onClose}
      title={t(row ? 'edit' : 'add')}
      schema={schema}
      values={{
        name: row?.name ?? { en: '', bn: '' },
        contactPerson: row?.contactPerson ?? '',
        phone: row?.phone ?? '',
        email: row?.email ?? '',
        address: row?.address ?? '',
        status: row?.status ?? 'active',
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('saved'));
      }}
    >
      <BothLanguages name="name" label={t('name')} />
      <TwoColumns>
        <TextField name="contactPerson" label={t('contactPerson')} required />
        <TextField name="phone" label={t('phone')} inputMode="tel" required />
      </TwoColumns>
      <TextField name="email" label={t('email')} inputMode="email" />
      <TextField name="address" label={t('address')} />
      {row ? (
        <SelectField
          name="status"
          label={t('status')}
          required
          options={(['active', 'archived'] as const).map((value) => ({
            value,
            label: states(value),
          }))}
        />
      ) : null}
    </FormDrawer>
  );
}

interface PaymentValues {
  bankName: string;
  accountName: string;
  accountNumber: string;
  mobileNumber: string;
}
const paymentSchema = z.object({
  bankName: optionalText(120),
  accountName: optionalText(120),
  accountNumber: optionalText(40),
  mobileNumber: optionalText(20),
});

/** Where the money goes. Kept apart from the profile, because fewer people may change it. */
export function PaymentInfoForm({ row, onClose }: { row: Supplier; onClose: () => void }) {
  const t = useTranslations('Inventory.suppliers');
  const save = useChange((values: PaymentValues) =>
    service.changePaymentInfo(row.id, { ...values, version: row.version }),
  );
  return (
    <FormDrawer<PaymentValues>
      open
      onOpenChange={onClose}
      title={t('changePayment')}
      description={t('changePaymentBody')}
      schema={paymentSchema}
      values={{
        bankName: row.payment?.bankName ?? '',
        accountName: row.payment?.accountName ?? '',
        accountNumber: row.payment?.accountNumber ?? '',
        mobileNumber: row.payment?.mobileNumber ?? '',
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('saved'));
      }}
    >
      <TextField name="bankName" label={t('bankName')} />
      <TextField name="accountName" label={t('accountName')} />
      <TextField name="accountNumber" label={t('accountNumber')} inputMode="numeric" />
      <TextField name="mobileNumber" label={t('mobileNumber')} inputMode="tel" />
    </FormDrawer>
  );
}
