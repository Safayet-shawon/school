import type {
  PayableAdjustmentInput,
  SupplierInput,
  SupplierInvoiceDecision,
  SupplierInvoiceInput,
  SupplierPaymentInfoInput,
  SupplierPaymentInput,
  SupplierUpdate,
} from '@/api/types';
import { formatMinor, sumOf } from '@/platform/finance/money';
import { clock, today } from '../clock';
import { audit, changesBetween } from '../data/audit';
import type {
  PayableAdjustmentRow,
  SupplierInvoiceRow,
  SupplierRow,
} from '../data/inventory-types';
import {
  payableAdjustmentView,
  supplierDetailView,
  supplierInvoiceView,
  supplierView,
} from '../data/inventory-views';
import { accountOf, codes, nextDocument } from '../data/ledger';
import { balanceHidden } from '../data/ledger-access';
import { plain } from '../data/names';
import { matchOf, payableOf, statusOfInvoice } from '../data/procurement';
import { approveInvoice, correctPayable, paySupplier, no } from '../data/stock-work';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, paginate, queryOf, type Context } from '../http';
import * as shape from '../rules/shape';
import { conflict, refused } from './exam-commands';
import { change, creation, doing, reading } from './finance-commands';
import {
  amount,
  anyOf,
  asked,
  both,
  command,
  decision,
  lines,
  matches,
  price,
  reason,
  settle,
  someUnits,
  tell,
  units,
} from './inventory-commands';
import { spendingReportOf } from './inventory-reports';
import { orderLineProblem } from './inventory-purchasing';

const readsPapers = anyOf('procurement.view', 'procurement.approve', 'finance.view');
const store = (data: Dataset) => data.inventory;
const findSupplier = (data: Dataset, _: Context, { supplierId }: Record<string, string>) =>
  store(data).suppliers.find((row) => row.id === supplierId);
const findInvoice = (data: Dataset, _: Context, { invoiceId }: Record<string, string>) =>
  store(data).invoices.find((row) => row.id === invoiceId);

const supplierShape = {
  name: shape.bothNames,
  contactPerson: shape.words(120, { required: true }),
  phone: shape.words(20, { required: true }),
  email: shape.words(120),
  address: shape.words(300),
};
const supplierOf = ({ name, contactPerson, phone, email, address }: SupplierInput) => ({
  name: { en: name.en.trim(), bn: name.bn.trim() },
  contactPerson: contactPerson.trim(),
  phone: phone.trim(),
  email: email.trim(),
  address: address.trim(),
});
const known = (data: Dataset, name: { en: string }, own?: string) =>
  store(data).suppliers.some(
    (row) => row.id !== own && row.name.en.toLowerCase() === name.en.trim().toLowerCase(),
  );

export const inventoryPayablesHandlers = [
  /* -------------------------------------------------------------- Suppliers */

  reading('/procurement/suppliers', null, (context, request) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const wrong = filtersOf(request, { status: ['active', 'archived'] }, []);
    if (wrong) return wrong;
    const data = context.read();
    const query = queryOf(request);
    const rows = (context.empty ? [] : store(data).suppliers).filter(
      (row) =>
        matches(query.get('q'), row.contactPerson, row.phone, ...both(row.name)) &&
        (!query.get('status') || row.status === query.get('status')),
    );
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => supplierView(data, row, context.session)), pageInfo };
  }),

  reading('/procurement/suppliers/:supplierId', null, (context, _, params) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const data = context.read();
    const row = findSupplier(data, context, params);
    return row ? supplierDetailView(data, row, context.session) : missing();
  }),

  creation<SupplierInput, SupplierRow>({
    path: '/procurement/suppliers',
    permission: 'procurement.manage',
    shape: supplierShape,
    find: (data, _, id) => store(data).suppliers.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      if (known(data, body.name)) return fieldsProblem({ name: 'duplicate' });
      const row: SupplierRow = {
        id: nextDocument(data, 'SUP', clock.now).id,
        version: 1,
        ...supplierOf(body),
        status: 'active',
        payment: { bankName: '', accountName: '', accountNumber: '', mobileNumber: '' },
      };
      store(data).suppliers.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'supplier',
        resourceId: row.id,
        resourceName: row.name,
      });
      return row;
    },
    view: ({ context, data, row }) => supplierView(data, row, context.session),
  }),

  change<SupplierUpdate, SupplierRow>({
    method: 'put',
    path: '/procurement/suppliers/:supplierId',
    permission: 'procurement.manage',
    shape: {
      ...supplierShape,
      version: shape.version,
      status: shape.oneOf(['active', 'archived']),
    },
    find: findSupplier,
    refusal: ({ data, body, row }) =>
      known(data, body.name, row.id) ? fieldsProblem({ name: 'duplicate' }) : null,
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      const { balanceMinor, openOrders } = supplierView(data, row, context.session);
      if (body.status === 'archived' && row.status === 'active' && balanceMinor + openOrders > 0) {
        return conflict('status', 'in_use');
      }
      const after = { ...supplierOf(body), status: body.status };
      audit(data, context.session, {
        action: 'updated',
        resource: 'supplier',
        resourceId: row.id,
        resourceName: after.name,
        changes: changesBetween(data, row, after),
      });
      Object.assign(row, after, { version: row.version + 1 });
    },
    view: ({ context, data, row }) => supplierView(data, row, context.session),
  }),

  change<SupplierPaymentInfoInput, SupplierRow>({
    method: 'put',
    path: '/procurement/suppliers/:supplierId/payment-information',
    permission: 'suppliers.payment',
    shape: {
      version: shape.version,
      bankName: shape.words(120),
      accountName: shape.words(120),
      accountNumber: shape.words(40),
      mobileNumber: shape.words(20),
    },
    find: findSupplier,
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      row.payment = {
        bankName: body.bankName.trim(),
        accountName: body.accountName.trim(),
        accountNumber: body.accountNumber.trim(),
        mobileNumber: body.mobileNumber.trim(),
      };
      row.version += 1;
      // The history says that it changed and who did it. The numbers themselves stay out of it.
      audit(data, context.session, {
        action: 'updated',
        resource: 'supplier_payment_info',
        resourceId: row.id,
        resourceName: row.name,
      });
      tell(
        data,
        {
          en: `Payment details changed: ${row.name.en}`,
          bn: `পরিশোধের তথ্য বদলেছে: ${row.name.bn}`,
        },
        { permission: 'finance.account' },
        'finance_payables',
      );
    },
    view: ({ context, data, row }) => supplierView(data, row, context.session),
  }),

  /* --------------------------------------------------------------- Invoices */

  reading('/procurement/invoices', null, (context, request) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const states = ['waiting', 'rejected', 'unpaid', 'partially_paid', 'paid'];
    const wrong = filtersOf(request, { status: states }, []);
    if (wrong) return wrong;
    const data = context.read();
    const query = queryOf(request);
    const rows = (context.empty ? [] : store(data).invoices)
      .filter((row) => {
        const supplier = store(data).suppliers.find((item) => item.id === row.supplierId)!;
        return (
          matches(query.get('q'), row.number, row.supplierNumber, ...both(supplier.name)) &&
          (!query.get('supplierId') || row.supplierId === query.get('supplierId')) &&
          (!query.get('status') || statusOfInvoice(data, row) === query.get('status'))
        );
      })
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return {
      items: items.map((row) => supplierInvoiceView(data, row, context.session)),
      pageInfo,
      totals: {
        dueMinor: sumOf(rows, (row) => payableOf(data, row).dueMinor),
        waiting: rows.filter((row) => row.decision === 'waiting').length,
      },
    };
  }),

  reading('/procurement/invoices/:invoiceId', null, (context, _, params) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const data = context.read();
    const row = findInvoice(data, context, params);
    return row ? supplierInvoiceView(data, row, context.session) : missing();
  }),

  creation<SupplierInvoiceInput, SupplierInvoiceRow>({
    path: '/procurement/invoices',
    permission: 'procurement.manage',
    shape: {
      orderId: shape.id,
      supplierNumber: shape.words(40, { required: true }),
      on: shape.day,
      dueOn: shape.day,
      lines: lines({ orderLineId: shape.id, quantity: units, unitPriceMinor: price }),
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => store(data).invoices.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const order = store(data).orders.find((row) => row.id === body.orderId);
      if (!order) return fieldsProblem({ orderId: 'unknown' });
      if (order.status !== 'approved' && order.status !== 'sent') {
        return conflict('orderId', 'not_approved');
      }
      if (body.lines.length === 0) return fieldsProblem({ lines: 'nothing_chosen' });
      const wrong = orderLineProblem(order, body.lines);
      if (wrong) return wrong;
      if (body.on > today()) return fieldsProblem({ on: 'future' });
      if (body.dueOn < body.on) return fieldsProblem({ dueOn: 'before_invoice' });
      const paper = body.supplierNumber.trim().toLowerCase();
      const twice = store(data).invoices.some(
        (row) =>
          row.supplierId === order.supplierId &&
          row.decision !== 'rejected' &&
          row.supplierNumber.toLowerCase() === paper,
      );
      if (twice) return fieldsProblem({ supplierNumber: 'duplicate' });
      const { at, byId } = doing(context, clock.now);
      const head = nextDocument(data, 'SIN', at);
      const row: SupplierInvoiceRow = {
        ...head,
        version: 1,
        supplierNumber: body.supplierNumber.trim(),
        supplierId: order.supplierId,
        orderId: order.id,
        on: body.on,
        dueOn: body.dueOn,
        lines: body.lines.map((line, index) => ({
          id: `${head.id}_${index + 1}`,
          ...line,
          itemId: order.lines.find((item) => item.id === line.orderLineId)!.itemId,
          approvedQuantity: null,
          approvedUnitMinor: null,
        })),
        decision: 'waiting',
        recordedById: byId,
        recordedAt: at,
        decidedById: null,
        decidedAt: null,
        decisionNote: '',
      };
      store(data).invoices.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'supplier_invoice',
        resourceId: row.id,
        resourceName: plain(row.number),
      });
      tell(
        data,
        {
          en: `Supplier invoice to check: ${row.number}`,
          bn: `সরবরাহকারীর ইনভয়েস যাচাই করুন: ${row.number}`,
        },
        { permission: 'procurement.approve' },
        'inventory_approvals',
      );
      return row;
    },
    view: ({ context, data, row }) => supplierInvoiceView(data, row, context.session),
  }),

  change<SupplierInvoiceDecision, SupplierInvoiceRow>({
    path: '/procurement/invoices/:invoiceId/decision',
    permission: 'procurement.approve',
    shape: {
      ...command,
      decision: shape.oneOf(['approved', 'rejected']),
      note: shape.words(500),
      lines: lines({
        lineId: shape.id,
        quantity: someUnits,
        price: shape.oneOf(['order', 'invoice']),
      }),
    },
    find: findInvoice,
    refusal: ({ context, data, body, row }) => {
      if (row.decision !== 'waiting') return no('status', 'state');
      if (row.recordedById === context.session.user.id) return no('decision', 'self');
      const differs = matchOf(data, row).some((line) => line.problems.length > 0);
      // Whoever accepts a difference, or refuses, has to say why.
      if ((body.decision === 'rejected' || differs) && !body.note.trim()) {
        return fieldsProblem({ note: 'required' });
      }
      if (body.decision === 'rejected') return null;
      const complete =
        body.lines.length === row.lines.length &&
        row.lines.every((line) => body.lines.some((item) => item.lineId === line.id));
      return complete ? null : fieldsProblem({ lines: 'not_every_line' });
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      const by = doing(context, clock.now);
      if (body.decision === 'approved') {
        const refusal = approveInvoice(data, row, body.lines, by);
        if (refusal) return refused(refusal);
      }
      row.decision = body.decision;
      row.decidedById = by.byId;
      row.decidedAt = by.at;
      row.decisionNote = body.note.trim();
      row.version += 1;
      audit(data, context.session, {
        action: 'decided',
        resource: 'supplier_invoice',
        resourceId: row.id,
        resourceName: plain(row.number),
        changes: [{ field: 'status', before: null, after: plain(body.decision) }],
        reason: body.note,
      });
      if (body.decision === 'approved') {
        const owed = payableOf(data, row).dueMinor;
        tell(
          data,
          {
            en: `Supplier to pay: ${formatMinor(owed, 'en')}, ${row.number}`,
            bn: `সরবরাহকারীকে পরিশোধ করতে হবে: ${formatMinor(owed, 'bn')}, ${row.number}`,
          },
          { permission: 'finance.account' },
          'finance_payables',
        );
      }
      const [en, bn] =
        body.decision === 'approved' ? ['approved', 'অনুমোদিত'] : ['refused', 'প্রত্যাখ্যাত'];
      tell(
        data,
        { en: `${row.number} was ${en}`, bn: `${row.number} ${bn}` },
        { userId: row.recordedById },
        'supplier_invoices',
      );
    },
    view: ({ context, data, row }) => supplierInvoiceView(data, row, context.session),
  }),

  change<SupplierPaymentInput, SupplierInvoiceRow>({
    path: '/procurement/invoices/:invoiceId/payments',
    permission: 'finance.account',
    shape: {
      ...command,
      amountMinor: amount,
      from: shape.oneOf(['cash', 'bank']),
      reference: shape.words(120, { required: true }),
    },
    find: findInvoice,
    refusal: ({ context, row }) => {
      if (row.decision !== 'approved') return no('status', 'not_approved');
      // Approving a debt and paying it are two people's work.
      return row.decidedById === context.session.user.id ? no('decision', 'self_payment') : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      const { id } = accountOf(data, codes[body.from]);
      if (balanceHidden(context.session, data, id)) {
        return refused(no('amountMinor', 'balance_hidden'));
      }
      const refusal = paySupplier(data, row, body, doing(context, clock.now));
      if (refusal) return refused(refusal);
      row.version += 1;
      const payment = store(data).payments.at(-1)!;
      audit(data, context.session, {
        action: 'created',
        resource: 'supplier_payment',
        resourceId: payment.id,
        resourceName: plain(payment.number),
      });
    },
    view: ({ context, data, row }) => supplierInvoiceView(data, row, context.session),
  }),

  /* ------------------------------------------------------------ Corrections */

  reading('/procurement/payable-adjustments', null, (context, request) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    const wrong = filtersOf(request, { status: ['requested', 'approved', 'rejected'] }, []);
    if (wrong) return wrong;
    const data = context.read();
    const status = queryOf(request).get('status');
    const rows = (context.empty ? [] : store(data).payableAdjustments)
      .filter((row) => !status || row.status === status)
      .toReversed();
    const { items, pageInfo } = paginate(rows, request);
    return {
      items: items.map((row) => payableAdjustmentView(data, row, context.session)),
      pageInfo,
    };
  }),

  creation<PayableAdjustmentInput, PayableAdjustmentRow>({
    path: '/procurement/payable-adjustments',
    permission: 'finance.account',
    shape: {
      invoiceId: shape.id,
      direction: shape.oneOf(['less', 'more']),
      amountMinor: amount,
      reason,
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => store(data).payableAdjustments.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const invoice = store(data).invoices.find((row) => row.id === body.invoiceId);
      if (!invoice) return fieldsProblem({ invoiceId: 'unknown' });
      if (invoice.decision !== 'approved') return conflict('invoiceId', 'not_approved');
      if (body.direction === 'less' && body.amountMinor > payableOf(data, invoice).dueMinor) {
        return conflict('amountMinor', 'above_due');
      }
      const by = doing(context, clock.now);
      const row: PayableAdjustmentRow = {
        ...nextDocument(data, 'PAD', by.at),
        ...asked(by),
        invoiceId: invoice.id,
        direction: body.direction,
        amountMinor: body.amountMinor,
        reason: body.reason.trim(),
      };
      store(data).payableAdjustments.push(row);
      audit(data, context.session, {
        action: 'submitted',
        resource: 'payable_adjustment',
        resourceId: row.id,
        resourceName: plain(row.number),
        reason: row.reason,
      });
      tell(
        data,
        {
          en: `Supplier balance correction to approve: ${row.number}`,
          bn: `সরবরাহকারীর পাওনা সংশোধন অনুমোদনের অপেক্ষায়: ${row.number}`,
        },
        { permission: 'finance.approve' },
        'inventory_approvals',
      );
      return row;
    },
    view: ({ context, data, row }) => payableAdjustmentView(data, row, context.session),
  }),

  decision<PayableAdjustmentRow>({
    path: '/procurement/payable-adjustments/:adjustmentId/decision',
    param: 'adjustmentId',
    permission: 'finance.approve',
    rows: (data) => store(data).payableAdjustments,
    waiting: (row) => row.status === 'requested',
    askedBy: (row) => [row.requestedById],
    carryOut: (data, row, decided) => {
      if (decided.decision === 'approved') {
        const refusal = correctPayable(data, row, { at: decided.at, byId: decided.byId });
        if (refusal) return refusal;
        store(data).invoices.find((item) => item.id === row.invoiceId)!.version += 1;
      }
      settle(row, decided);
    },
    resource: 'payable_adjustment',
    target: 'finance_payables',
    view: (data, row, context) => payableAdjustmentView(data, row, context.session),
  }),

  reading('/procurement/report', null, (context, request) => {
    const denied = readsPapers(context);
    if (denied) return denied;
    return (
      filtersOf(request, {}, ['from', 'to']) ?? spendingReportOf(context.read(), queryOf(request))
    );
  }),
];
