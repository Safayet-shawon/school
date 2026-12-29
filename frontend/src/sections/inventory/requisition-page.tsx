'use client';

import { FilePen, MailQuestion, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { procurementService as service } from '@/api/services/inventory';
import type { Requisition, RequisitionLine } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { ChecksField, DateField, TextAreaField } from '@/shared/forms/fields';
import { day, optionalText } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { StatusBadge } from './badges';
import { Decision, ItemName, LoadingCard, PaperHistory, PaperLink, Step, Trail } from './parts';
import { useBack } from './paths';
import { useInventoryKeys, useRequisition, useSuppliers } from './queries';

export function RequisitionPage({ requisitionId }: { requisitionId: string }) {
  const t = useTranslations('Inventory.requisitions');
  const back = useBack('requisitions');
  const query = useRequisition(requisitionId);
  return (
    <>
      <BackLink href={back}>{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard />}>
        {(row) => <Request row={row} />}
      </QueryView>
    </>
  );
}

function Request({ row }: { row: Requisition }) {
  const t = useTranslations('Inventory.requisitions');
  const words = useTranslations('Inventory.department');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const money = useMoney();
  const keys = useInventoryKeys();
  const [asking, setAsking] = useState(false);
  const record = keys.one('requisitions', row.id);
  const columns: Column<RequisitionLine>[] = [
    {
      key: 'item',
      header: t('item'),
      role: 'lead',
      cell: (line) => <ItemName item={line.item} link />,
    },
    {
      key: 'quantity',
      header: t('quantity'),
      align: 'end',
      cell: (line) => format.number(line.quantity),
    },
    {
      key: 'unit',
      header: t('unitEstimate'),
      align: 'end',
      cell: (line) => money(line.estimatedUnitMinor),
    },
    {
      key: 'total',
      header: t('estimate'),
      align: 'end',
      cell: (line) => <span className="font-semibold">{money(line.estimatedMinor)}</span>,
    },
  ];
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
            {row.steps.includes('edit') ? (
              <Button asChild variant="secondary">
                <Link href={`/inventory/requisitions/${row.id}/edit`}>
                  <FilePen aria-hidden />
                  {t('edit')}
                </Link>
              </Button>
            ) : null}
            {row.steps.includes('submit') ? (
              <Step
                label={t('submit')}
                icon={<Send aria-hidden />}
                title={t('submitTitle')}
                description={t('submitBody')}
                facts={[row.id, row.version, 'submit']}
                send={(_, submissionKey) =>
                  service.submitRequisition(row.id, { version: row.version, submissionKey })
                }
                record={record}
                done={t('submitted')}
              />
            ) : null}
            {row.steps.includes('request_quotations') ? (
              <Button onClick={() => setAsking(true)}>
                <MailQuestion aria-hidden />
                {t('ask')}
              </Button>
            ) : null}
          </>
        }
      />
      <Trail now={row.order ? 'order' : row.quotationRequest ? 'quotations' : 'request'} />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid gap-4">
          <Card>
            <CardHeader title={t('goods')} />
            <DataTable
              caption={t('goods')}
              columns={columns}
              rows={row.lines}
              getKey={(line) => line.item.id}
            />
          </Card>
          <div className="flex flex-wrap gap-2 empty:hidden">
            <Decision
              row={row}
              waits={row.status === 'submitted'}
              open={row.steps.includes('decide')}
              body={t('approveBody', { amount: money(row.estimatedMinor) })}
              send={(body) => service.decideRequisition(row.id, body)}
              record={record}
            />
            {row.steps.includes('cancel') ? (
              <Step
                label={t('cancel')}
                variant="ghost"
                tone="danger"
                title={t('cancelTitle', { number: row.number })}
                description={t('cancelBody')}
                reason="required"
                facts={[row.id, row.version, 'cancel']}
                send={(reason, submissionKey) =>
                  service.cancelRequisition(row.id, {
                    version: row.version,
                    submissionKey,
                    reason,
                  })
                }
                record={record}
                done={t('cancelled')}
              />
            ) : null}
          </div>
        </div>
        <div className="grid gap-4">
          <Card className="px-4 py-2 md:px-6">
            <Facts
              items={[
                [t('estimate'), money(row.estimatedMinor)],
                [t('department'), words(row.department)],
                [t('costCentre'), row.costCentre],
                [t('neededOn'), dates.date(row.neededOn)],
                [t('requestedBy'), localized(row.requestedBy)],
                ...(row.quotationRequest
                  ? [
                      [
                        t('quotations'),
                        <PaperLink key="q" place="quotations" paper={row.quotationRequest} />,
                      ] as const,
                    ]
                  : []),
                ...(row.order
                  ? [[t('order'), <PaperLink key="o" place="orders" paper={row.order} />] as const]
                  : []),
              ]}
            />
          </Card>
          <Card>
            <CardHeader title={t('history')} />
            <PaperHistory history={row.history} />
          </Card>
        </div>
      </div>
      {asking ? <AskForm row={row} onClose={() => setAsking(false)} /> : null}
    </>
  );
}

interface AskValues {
  supplierIds: string[];
  closesOn: string;
  note: string;
}
const askSchema = z.object({
  supplierIds: z.array(z.string()).check(z.minLength(1, 'required')),
  closesOn: day(),
  note: optionalText(500),
});

/** Asks several suppliers for their price. The answers are written down on the next page. */
function AskForm({ row, onClose }: { row: Requisition; onClose: () => void }) {
  const t = useTranslations('Inventory.requisitions');
  const localized = useLocalized();
  const router = useRouter();
  const keyFor = useSubmissionKey();
  const suppliers = useSuppliers({ status: 'active', page: 1, pageSize: 100 });
  const save = useChange((values: AskValues) => {
    const facts = { requisitionId: row.id, ...values };
    return service.askQuotations({ ...facts, submissionKey: keyFor(facts) });
  });
  return (
    <FormDrawer<AskValues>
      open
      onOpenChange={onClose}
      title={t('ask')}
      description={t('askBody')}
      submitLabel={t('ask')}
      schema={askSchema}
      values={{ supplierIds: [], closesOn: '', note: '' }}
      onSubmit={async (values) => {
        const made = await save.mutateAsync(values);
        toast.success(t('askedDone', { number: made.number }));
        router.push(`/inventory/quotations/${made.id}`);
      }}
    >
      <ChecksField
        name="supplierIds"
        label={t('suppliers')}
        hint={t('suppliersHint')}
        options={(suppliers.data?.items ?? []).map(({ id, name }) => ({
          value: id,
          label: localized(name),
        }))}
        empty={t('noSuppliers')}
      />
      <DateField name="closesOn" label={t('closesOn')} />
      <TextAreaField name="note" label={t('note')} most={500} />
    </FormDrawer>
  );
}
