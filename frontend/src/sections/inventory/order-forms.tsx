'use client';

import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { procurementService as service } from '@/api/services/inventory';
import type { PurchaseOrder } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { parseTaka, plainTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField, taka } from '@/shared/finance/money-field';
import { useNamed } from '@/shared/finance/use-scope-filters';
import {
  DateField,
  NumberField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { choice, day, optionalText, text, whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { most } from './line-fields';
import { ItemName, sendLines } from './parts';
import { usePaths } from './paths';
import { useStockSetup } from './queries';

interface FormProps {
  row: PurchaseOrder;
  onClose: () => void;
}

/** The lines somebody filled in, with their place in the form. */
const filled = <Line,>(lines: readonly Line[], used: (line: Line) => boolean) => {
  const places = lines.flatMap((line, index) => (used(line) ? [index] : []));
  return { places, rows: places.map((index) => lines[index]!) };
};

const count = () => whole(0, most);

interface ReceiveValues {
  locationId: string;
  deliveryNote: string;
  on: string;
  note: string;
  lines: { id: string; accepted: number; rejected: number; damaged: number; reason: string }[];
}
const receiveSchema = z.object({
  locationId: choice(),
  deliveryNote: text(60),
  on: day(),
  note: optionalText(500),
  lines: z.array(
    z
      .object({
        id: z.string(),
        accepted: count(),
        rejected: count(),
        damaged: count(),
        reason: optionalText(300),
      })
      .check(
        z.refine((line) => line.rejected + line.damaged === 0 || Boolean(line.reason), {
          error: 'required',
          path: ['reason'],
        }),
      ),
  ),
});

/** What the van brought: how many are good, and how many go back at once and why. */
export function ReceiveForm({ row, onClose }: FormProps) {
  const t = useTranslations('Inventory.receive');
  const format = useFormat();
  const named = useNamed();
  const setup = useStockSetup().data;
  const keyFor = useSubmissionKey();
  const save = useChange((values: ReceiveValues) => {
    const { places, rows } = filled(
      values.lines,
      (line) => line.accepted + line.rejected + line.damaged > 0,
    );
    const facts = {
      orderId: row.id,
      version: row.version,
      locationId: values.locationId,
      deliveryNote: values.deliveryNote,
      on: values.on,
      note: values.note,
      lines: rows.map(({ id, ...line }) => ({ orderLineId: id, ...line })),
    };
    return sendLines(places, () => service.receive({ ...facts, submissionKey: keyFor(facts) }));
  });
  const open = row.lines.filter((line) => line.outstanding > 0);
  return (
    <FormDrawer<ReceiveValues>
      open
      onOpenChange={onClose}
      title={t('title')}
      description={t('about')}
      submitLabel={t('save')}
      schema={receiveSchema}
      values={{
        locationId: row.location.id,
        deliveryNote: '',
        on: '',
        note: '',
        lines: open.map((line) => ({
          id: line.id,
          accepted: line.outstanding,
          rejected: 0,
          damaged: 0,
          reason: '',
        })),
      }}
      onSubmit={async (values) => {
        const made = await save.mutateAsync(values);
        toast.success(t('done', { number: made.number }));
      }}
    >
      <TwoColumns>
        <TextField
          name="deliveryNote"
          label={t('deliveryNote')}
          hint={t('deliveryNoteHint')}
          required
        />
        <DateField name="on" label={t('on')} />
      </TwoColumns>
      <SelectField
        name="locationId"
        label={t('store')}
        required
        options={named(setup?.locations.filter(({ status }) => status === 'active'))}
      />
      <ul className="grid gap-3">
        {open.map((line, index) => (
          <li key={line.id} className="grid gap-3 rounded-control border border-line p-3">
            <div>
              <ItemName item={line.item} />
              <p className="text-label">
                {t('expected', { count: format.number(line.outstanding) })}
              </p>
            </div>
            <div className="grid items-start gap-3 sm:grid-cols-3">
              <NumberField name={`lines.${index}.accepted`} label={t('accepted')} min={0} />
              <NumberField name={`lines.${index}.rejected`} label={t('rejected')} min={0} />
              <NumberField name={`lines.${index}.damaged`} label={t('damaged')} min={0} />
            </div>
            <TextField name={`lines.${index}.reason`} label={t('reason')} hint={t('reasonHint')} />
          </li>
        ))}
      </ul>
      <TextAreaField name="note" label={t('note')} most={500} />
    </FormDrawer>
  );
}

interface InvoiceValues {
  supplierNumber: string;
  on: string;
  dueOn: string;
  lines: { id: string; quantity: number; price: string }[];
}
const invoiceSchema = z.object({
  supplierNumber: text(40),
  on: day(),
  dueOn: day(),
  lines: z.array(z.object({ id: z.string(), quantity: count(), price: taka() })),
});

/** The invoice exactly as the supplier wrote it, also when it does not fit the order. */
export function InvoiceForm({ row, onClose }: FormProps) {
  const t = useTranslations('Inventory.invoiceForm');
  const format = useFormat();
  const router = useRouter();
  const path = usePaths();
  const keyFor = useSubmissionKey();
  const save = useChange((values: InvoiceValues) => {
    const { places, rows } = filled(values.lines, (line) => line.quantity > 0);
    const facts = {
      orderId: row.id,
      supplierNumber: values.supplierNumber,
      on: values.on,
      dueOn: values.dueOn,
      lines: rows.map(({ id, quantity, price }) => ({
        orderLineId: id,
        quantity,
        unitPriceMinor: parseTaka(price) ?? 0,
      })),
    };
    return sendLines(places, () => service.addInvoice({ ...facts, submissionKey: keyFor(facts) }));
  });
  return (
    <FormDrawer<InvoiceValues>
      open
      onOpenChange={onClose}
      title={t('title')}
      description={t('about')}
      submitLabel={t('save')}
      schema={invoiceSchema}
      values={{
        supplierNumber: '',
        on: '',
        dueOn: '',
        lines: row.lines.map((line) => ({
          id: line.id,
          quantity: line.toInvoice,
          price: plainTaka(line.unitPriceMinor),
        })),
      }}
      onSubmit={async (values) => {
        const made = await save.mutateAsync(values);
        toast.success(t('done', { number: made.number }));
        const target = path('invoices', made.id);
        if (target) router.push(target);
      }}
    >
      <TextField name="supplierNumber" label={t('number')} hint={t('numberHint')} required />
      <TwoColumns>
        <DateField name="on" label={t('on')} />
        <DateField name="dueOn" label={t('dueOn')} />
      </TwoColumns>
      <ul className="grid gap-3">
        {row.lines.map((line, index) => (
          <li key={line.id} className="grid gap-3 rounded-control border border-line p-3">
            <div>
              <ItemName item={line.item} />
              <p className="text-label">
                {t('toInvoice', { count: format.number(line.toInvoice) })}
              </p>
            </div>
            <TwoColumns>
              <NumberField name={`lines.${index}.quantity`} label={t('quantity')} min={0} />
              <MoneyField name={`lines.${index}.price`} label={t('unitPrice')} required />
            </TwoColumns>
          </li>
        ))}
      </ul>
    </FormDrawer>
  );
}

interface CancelValues {
  reason: string;
  lines: { id: string; quantity: number }[];
}
const cancelSchema = z.object({
  reason: text(500),
  lines: z.array(z.object({ id: z.string(), quantity: count() })),
});

/** Gives up goods that did not come. What was accepted stays as it is. */
export function CancelForm({ row, onClose }: FormProps) {
  const t = useTranslations('Inventory.cancelOrder');
  const format = useFormat();
  const keyFor = useSubmissionKey();
  const open = row.lines.filter((line) => line.outstanding > 0);
  const save = useChange((values: CancelValues) => {
    const { places, rows } = filled(values.lines, (line) => line.quantity > 0);
    const facts = {
      version: row.version,
      reason: values.reason,
      lines: rows.map(({ id, quantity }) => ({ orderLineId: id, quantity })),
    };
    return sendLines(places, () =>
      service.cancelOrder(row.id, { ...facts, submissionKey: keyFor(facts) }),
    );
  });
  return (
    <FormDrawer<CancelValues>
      open
      onOpenChange={onClose}
      title={t('title', { number: row.number })}
      description={t('about')}
      submitLabel={t('save')}
      schema={cancelSchema}
      values={{
        reason: '',
        lines: open.map((line) => ({ id: line.id, quantity: line.outstanding })),
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('done'));
      }}
    >
      <ul className="grid gap-3">
        {open.map((line, index) => (
          <li key={line.id} className="grid gap-3 rounded-control border border-line p-3">
            <div>
              <ItemName item={line.item} />
              <p className="text-label">{t('open', { count: format.number(line.outstanding) })}</p>
            </div>
            <NumberField name={`lines.${index}.quantity`} label={t('quantity')} min={0} />
          </li>
        ))}
      </ul>
      <TextAreaField name="reason" label={t('reason')} required most={500} />
    </FormDrawer>
  );
}
