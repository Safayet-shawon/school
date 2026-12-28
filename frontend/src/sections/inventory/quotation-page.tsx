'use client';

import { BadgeCheck, FilePlus2, ShoppingBag, Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { procurementService as service } from '@/api/services/inventory';
import type { Quotation, QuotationRequest } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { parseTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField, taka } from '@/shared/finance/money-field';
import { BackLink } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { Facts } from '@/shared/forms/facts';
import {
  DateField,
  NumberField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { choice, day, optionalText, text, whole } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { StatusBadge } from './badges';
import { Decision, ItemName, LoadingCard, PaperLink, Step, Trail } from './parts';
import { useBack } from './paths';
import { useInventoryKeys, useQuotationRequest, useStockSetup } from './queries';

export function QuotationPage({ requestId }: { requestId: string }) {
  const t = useTranslations('Inventory.quotations');
  const back = useBack('quotations');
  const query = useQuotationRequest(requestId);
  return (
    <>
      <BackLink href={back}>{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard />}>
        {(row) => <Comparison row={row} />}
      </QueryView>
    </>
  );
}

function Comparison({ row }: { row: QuotationRequest }) {
  const t = useTranslations('Inventory.quotations');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const moment = useMoment();
  const keys = useInventoryKeys();
  const [open, setOpen] = useState<'quotation' | 'order' | null>(null);
  const record = keys.one('quotations', row.id);
  const { selection } = row;
  const chosen = row.quotations.find(({ id }) => id === selection?.quotationId);
  const missing = row.suppliers.filter(
    ({ id }) => !row.quotations.some((quotation) => quotation.supplier.id === id),
  );
  return (
    <>
      <PageHeader
        title={t('oneTitle', { number: row.number })}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={row.status} /> {row.purpose}
          </span>
        }
        action={
          <>
            {row.steps.includes('add_quotation') ? (
              <Button
                variant={row.quotations.length > 1 ? 'secondary' : 'primary'}
                onClick={() => setOpen('quotation')}
              >
                <FilePlus2 aria-hidden />
                {t('add')}
              </Button>
            ) : null}
            {row.steps.includes('create_order') ? (
              <Button onClick={() => setOpen('order')}>
                <ShoppingBag aria-hidden />
                {t('makeOrder')}
              </Button>
            ) : null}
          </>
        }
      />
      <Trail now={row.order ? 'order' : 'quotations'} />
      <Card className="mb-4 px-4 py-2 md:px-6">
        <Facts
          items={[
            [t('forRequest'), <PaperLink key="r" place="requisitions" paper={row.requisition} />],
            [t('closesOn'), dates.date(row.closesOn)],
            [
              t('goods'),
              row.lines
                .map(({ item, quantity }) => `${localized(item.name)}: ${format.number(quantity)}`)
                .join(', '),
            ],
            ...(missing.length > 0
              ? [[t('notYet'), missing.map(({ name }) => localized(name)).join(', ')] as const]
              : []),
            ...(row.note ? [[t('note'), row.note] as const] : []),
            ...(row.order
              ? [[t('order'), <PaperLink key="o" place="orders" paper={row.order} />] as const]
              : []),
          ]}
        />
      </Card>
      {selection && chosen ? (
        <Card className="mb-4">
          <CardHeader
            title={t('choice', { name: localized(chosen.supplier.name) })}
            description={t('chosenBy', {
              name: localized(selection.by),
              when: moment(selection.at),
            })}
          />
          <div className="grid gap-3 px-4 pb-5 md:px-6">
            <p className="wrap-anywhere">{selection.justification}</p>
            {selection.decidedBy && selection.decidedAt ? (
              <p className="text-label text-ink-secondary">
                {t('decidedBy', {
                  name: localized(selection.decidedBy),
                  when: moment(selection.decidedAt),
                })}
                {selection.decisionNote ? ` · ${selection.decisionNote}` : ''}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2 empty:hidden">
              <Decision
                row={row}
                waits={row.status === 'selection_submitted'}
                open={row.steps.includes('decide')}
                body={t('approveBody', { name: localized(chosen.supplier.name) })}
                send={(body) => service.decideQuotation(row.id, body)}
                record={record}
              />
            </div>
          </div>
        </Card>
      ) : null}
      {row.quotations.length === 0 ? (
        <Card>
          <StateMessage icon={FilePlus2} title={t('noAnswers')} description={t('noAnswersBody')} />
        </Card>
      ) : (
        <section aria-label={t('compare')}>
          <h2 className="mb-3 text-heading font-semibold">{t('compare')}</h2>
          <ul className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
            {row.quotations.map((quotation) => (
              <li key={quotation.id}>
                <Offer row={row} quotation={quotation} chosen={quotation.id === chosen?.id} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {row.steps.includes('cancel') ? (
        <Step
          className="mt-4"
          label={t('cancel')}
          variant="ghost"
          tone="danger"
          title={t('cancelTitle', { number: row.number })}
          description={t('cancelBody')}
          reason="required"
          facts={[row.id, row.version, 'cancel']}
          send={(reason, submissionKey) =>
            service.cancelQuotation(row.id, { version: row.version, submissionKey, reason })
          }
          record={record}
          done={t('cancelled')}
        />
      ) : null}
      {open === 'quotation' ? (
        <QuotationForm row={row} suppliers={missing} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'order' ? <OrderForm row={row} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/** The same facts in the same order on every offer, so that the eye can go across. */
function Offer({
  row,
  quotation,
  chosen,
}: {
  row: QuotationRequest;
  quotation: Quotation;
  chosen: boolean;
}) {
  const t = useTranslations('Inventory.quotations');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const money = useMoney();
  const keys = useInventoryKeys();
  const name = localized(quotation.supplier.name);
  return (
    <Card className={cn(chosen && 'border-primary')}>
      <CardHeader
        title={
          <PaperLink place="suppliers" paper={quotation.supplier}>
            {name}
          </PaperLink>
        }
        description={quotation.reference || undefined}
        action={
          chosen ? (
            <Badge tone="info" icon={BadgeCheck}>
              {t('chosen')}
            </Badge>
          ) : null
        }
      />
      <div className="px-4 pb-5 md:px-6">
        <p className="text-title font-semibold tabular-nums">{money(quotation.totalMinor)}</p>
        <p className="mt-1 mb-2 flex min-h-6 flex-wrap gap-1.5">
          {quotation.cheapest ? <Badge tone="success">{t('cheapest')}</Badge> : null}
          {quotation.fastest ? <Badge tone="success">{t('fastest')}</Badge> : null}
          {quotation.bestQuality ? <Badge tone="success">{t('best')}</Badge> : null}
          {quotation.expired ? <Badge tone="danger">{t('expired')}</Badge> : null}
        </p>
        <ul className="divide-y divide-line border-y border-line">
          {quotation.lines.map((line) => {
            const item = row.lines.find((wanted) => wanted.item.id === line.itemId)!.item;
            return (
              <li
                key={line.itemId}
                className="flex flex-wrap items-baseline justify-between gap-x-4 py-2"
              >
                <span>{localized(item.name)}</span>
                <span className="tabular-nums">
                  {t('each', { amount: money(line.unitPriceMinor) })}
                </span>
              </li>
            );
          })}
        </ul>
        <Facts
          items={[
            [t('delivery'), t('days', { count: quotation.deliveryDays })],
            [
              t('quality'),
              <span key="q" className="inline-flex items-center gap-1">
                <Star className="size-4 text-warning" aria-hidden />
                {t('ofFive', { value: format.number(quotation.quality) })}
              </span>,
            ],
            [t('terms'), quotation.terms || '—'],
            [t('validUntil'), dates.date(quotation.validUntil)],
          ]}
        />
        {row.steps.includes('select') && !quotation.expired ? (
          <Step
            className="mt-2 w-full"
            variant="secondary"
            label={t('choose')}
            about={name}
            title={t('chooseTitle', { name })}
            description={t('chooseBody')}
            reason="required"
            facts={[row.id, row.version, quotation.id]}
            send={(justification, submissionKey) =>
              service.selectQuotation(row.id, {
                version: row.version,
                submissionKey,
                quotationId: quotation.id,
                justification,
              })
            }
            record={keys.one('quotations', row.id)}
            done={t('choseDone')}
          />
        ) : null}
      </div>
    </Card>
  );
}

interface QuotationValues {
  supplierId: string;
  reference: string;
  lines: { itemId: string; price: string }[];
  deliveryDays: number;
  quality: string;
  terms: string;
  validUntil: string;
}
const quotationSchema = z.object({
  supplierId: choice(),
  reference: text(40),
  lines: z.array(z.object({ itemId: z.string(), price: taka() })),
  deliveryDays: whole(0, 365),
  quality: choice(),
  terms: optionalText(500),
  validUntil: day(),
});

function QuotationForm({
  row,
  suppliers,
  onClose,
}: {
  row: QuotationRequest;
  suppliers: QuotationRequest['suppliers'];
  onClose: () => void;
}) {
  const t = useTranslations('Inventory.quotations');
  const format = useFormat();
  const named = useNamed();
  const keys = useInventoryKeys();
  const keyFor = useSubmissionKey();
  const save = useChange(
    (values: QuotationValues) => {
      const facts = {
        version: row.version,
        supplierId: values.supplierId,
        reference: values.reference,
        lines: values.lines.map(({ itemId, price }) => ({
          itemId,
          unitPriceMinor: parseTaka(price) ?? 0,
        })),
        deliveryDays: values.deliveryDays,
        quality: Number(values.quality),
        terms: values.terms,
        validUntil: values.validUntil,
      };
      return service.addQuotation(row.id, { ...facts, submissionKey: keyFor(facts) });
    },
    keys.one('quotations', row.id),
  );
  return (
    <FormDrawer<QuotationValues>
      open
      onOpenChange={onClose}
      title={t('add')}
      description={t('addBody')}
      schema={quotationSchema}
      values={{
        supplierId: suppliers.length === 1 ? suppliers[0]!.id : '',
        reference: '',
        lines: row.lines.map(({ item }) => ({ itemId: item.id, price: '' })),
        deliveryDays: 7,
        quality: '',
        terms: '',
        validUntil: '',
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('added'));
      }}
    >
      <TwoColumns>
        <SelectField name="supplierId" label={t('supplier')} required options={named(suppliers)} />
        <TextField name="reference" label={t('reference')} required />
      </TwoColumns>
      <ul className="grid gap-3">
        {row.lines.map((line, index) => (
          <li key={line.item.id} className="rounded-control border border-line p-3">
            <ItemName item={line.item} />
            <p className="mb-2 text-label">
              {t('wanted', { count: format.number(line.quantity) })}
            </p>
            <MoneyField name={`lines.${index}.price`} label={t('unitPrice')} required />
          </li>
        ))}
      </ul>
      <TwoColumns>
        <NumberField name="deliveryDays" label={t('deliveryDays')} min={0} />
        <SelectField
          name="quality"
          label={t('quality')}
          hint={t('qualityHint')}
          required
          options={(['5', '4', '3', '2', '1'] as const).map((value) => ({
            value,
            label: t(`qualities.${value}`),
          }))}
        />
      </TwoColumns>
      <TextField name="terms" label={t('terms')} hint={t('termsHint')} />
      <DateField name="validUntil" label={t('validUntil')} />
    </FormDrawer>
  );
}

interface OrderValues {
  locationId: string;
  expectedOn: string;
  note: string;
}
const orderSchema = z.object({ locationId: choice(), expectedOn: day(), note: optionalText(500) });

function OrderForm({ row, onClose }: { row: QuotationRequest; onClose: () => void }) {
  const t = useTranslations('Inventory.quotations');
  const named = useNamed();
  const router = useRouter();
  const setup = useStockSetup().data;
  const keyFor = useSubmissionKey();
  const save = useChange((values: OrderValues) => {
    const facts = { quotationRequestId: row.id, ...values };
    return service.addOrder({ ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <FormDrawer<OrderValues>
      open
      onOpenChange={onClose}
      title={t('makeOrder')}
      description={t('makeOrderBody')}
      submitLabel={t('makeOrder')}
      schema={orderSchema}
      values={{ locationId: '', expectedOn: '', note: '' }}
      onSubmit={async (values) => {
        const order = await save.mutateAsync(values);
        toast.success(t('orderMade', { number: order.number }));
        router.push(`/inventory/orders/${order.id}`);
      }}
    >
      <SelectField
        name="locationId"
        label={t('deliverTo')}
        required
        options={named(setup?.locations.filter(({ status }) => status === 'active'))}
      />
      <DateField name="expectedOn" label={t('expectedOn')} />
      <TextAreaField name="note" label={t('orderNote')} hint={t('orderNoteHint')} most={500} />
    </FormDrawer>
  );
}
