import { describe, expect, it } from 'vitest';
import { call, setUpMockApi } from './mock-api';
import { changesNothing, head, jahangir, selina } from './phase-09';
import { variantsOf } from './request-shapes';

const submissionKey = 'a-key-of-its-own';
const command = { version: 1, submissionKey };
const why = { ...command, reason: 'A reason' };
const decision = { ...command, decision: 'approved', note: 'n' };
const name = { en: 'Name', bn: 'নাম' };
const day = '2026-12-10';
const line = { itemId: 'i', quantity: 1 };
const item = {
  sku: 'NEW-1',
  barcode: '123',
  name,
  categoryId: 'c',
  unitId: 'u',
  kind: 'resale',
  priceMinor: 100,
  reorderLevel: 1,
  reorderQuantity: 1,
};
const requisition = {
  department: 'shop',
  costCentre: 'SHOP',
  purpose: 'p',
  neededOn: day,
  lines: [{ ...line, estimatedUnitMinor: 100 }],
  submissionKey,
};
const supplier = { name, contactPerson: 'c', phone: '1', email: 'e', address: 'a' };
const rfq = '/procurement/quotation-requests';
const order = '/procurement/orders/{orderId}';

/** Every request that changes something, with a body that has the right form. */
export const inventoryChanges: ['post' | 'put', string, object, object][] = [
  ['post', '/inventory/categories', { name }, selina],
  ['put', '/inventory/categories/{entryId}', { name, version: 1 }, selina],
  ['post', '/inventory/units', { name }, selina],
  ['put', '/inventory/units/{entryId}', { name, version: 1 }, selina],
  ['post', '/inventory/locations', { name, kind: 'shop' }, selina],
  [
    'put',
    '/inventory/locations/{entryId}',
    { name, kind: 'shop', status: 'active', version: 1 },
    selina,
  ],
  ['post', '/inventory/items', item, selina],
  ['put', '/inventory/items/{itemId}', { ...item, version: 1, status: 'active' }, selina],
  [
    'post',
    '/inventory/issues',
    {
      locationId: 'l',
      department: 'science',
      recipient: 'r',
      purpose: 'p',
      lines: [line],
      submissionKey,
    },
    selina,
  ],
  [
    'post',
    '/inventory/transfers',
    { fromId: 'a', toId: 'b', note: 'n', lines: [line], submissionKey },
    selina,
  ],
  [
    'post',
    '/inventory/counts',
    {
      locationId: 'l',
      note: 'n',
      lines: [{ itemId: 'i', expected: 1, counted: 1 }],
      submissionKey,
    },
    selina,
  ],
  [
    'post',
    '/inventory/adjustments',
    {
      kind: 'damage',
      locationId: 'l',
      reason: 'r',
      lines: [{ ...line, unitCostMinor: 100 }],
      submissionKey,
    },
    selina,
  ],
  ['post', '/inventory/adjustments/{adjustmentId}/decision', decision, head],
  ['post', '/procurement/requisitions', requisition, selina],
  ['put', '/procurement/requisitions/{requisitionId}', { ...requisition, version: 1 }, selina],
  ['post', '/procurement/requisitions/{requisitionId}/submission', command, selina],
  ['post', '/procurement/requisitions/{requisitionId}/decision', decision, head],
  ['post', '/procurement/requisitions/{requisitionId}/cancellation', why, selina],
  [
    'post',
    rfq,
    { requisitionId: 'r', supplierIds: ['s'], closesOn: day, note: 'n', submissionKey },
    selina,
  ],
  [
    'post',
    `${rfq}/{requestId}/quotations`,
    {
      ...command,
      supplierId: 's',
      reference: 'r',
      lines: [{ itemId: 'i', unitPriceMinor: 100 }],
      deliveryDays: 5,
      quality: 3,
      terms: 't',
      validUntil: day,
    },
    selina,
  ],
  [
    'post',
    `${rfq}/{requestId}/selection`,
    { ...command, quotationId: 'q', justification: 'j' },
    selina,
  ],
  ['post', `${rfq}/{requestId}/decision`, decision, head],
  ['post', `${rfq}/{requestId}/cancellation`, why, selina],
  [
    'post',
    '/procurement/orders',
    { quotationRequestId: 'q', locationId: 'l', expectedOn: day, note: 'n', submissionKey },
    selina,
  ],
  ['post', `${order}/submission`, command, selina],
  ['post', `${order}/decision`, decision, head],
  ['post', `${order}/dispatch`, command, selina],
  ['post', `${order}/cancellation`, { ...why, lines: [{ orderLineId: 'l', quantity: 1 }] }, selina],
  [
    'post',
    '/procurement/deliveries',
    {
      ...command,
      orderId: 'o',
      locationId: 'l',
      deliveryNote: 'd',
      on: day,
      note: 'n',
      lines: [{ orderLineId: 'l', accepted: 1, rejected: 1, damaged: 1, reason: 'r' }],
    },
    selina,
  ],
  [
    'post',
    '/procurement/returns',
    {
      deliveryId: 'd',
      reason: 'r',
      lines: [{ deliveryLineId: 'l', quantity: 1 }],
      submissionKey,
    },
    selina,
  ],
  ['post', '/procurement/returns/{returnId}/decision', decision, head],
  [
    'post',
    '/procurement/invoices',
    {
      orderId: 'o',
      supplierNumber: 's',
      on: day,
      dueOn: day,
      lines: [{ orderLineId: 'l', quantity: 1, unitPriceMinor: 100 }],
      submissionKey,
    },
    selina,
  ],
  [
    'post',
    '/procurement/invoices/{invoiceId}/decision',
    { ...decision, lines: [{ lineId: 'l', quantity: 1, price: 'order' }] },
    head,
  ],
  [
    'post',
    '/procurement/invoices/{invoiceId}/payments',
    { ...command, amountMinor: 100, from: 'bank', reference: 'r' },
    jahangir,
  ],
  [
    'post',
    '/procurement/payable-adjustments',
    { invoiceId: 'i', direction: 'less', amountMinor: 100, reason: 'r', submissionKey },
    jahangir,
  ],
  ['post', '/procurement/payable-adjustments/{adjustmentId}/decision', decision, head],
  ['post', '/procurement/suppliers', supplier, selina],
  [
    'put',
    '/procurement/suppliers/{supplierId}',
    { ...supplier, version: 1, status: 'active' },
    selina,
  ],
  [
    'put',
    '/procurement/suppliers/{supplierId}/payment-information',
    { version: 1, bankName: 'b', accountName: 'a', accountNumber: 'n', mobileNumber: 'm' },
    head,
  ],
  [
    'post',
    '/store/sales',
    {
      locationId: 'l',
      studentId: 's',
      customerName: 'c',
      lines: [{ ...line, unitPriceMinor: 100 }],
      discountMinor: 0,
      discountReason: 'r',
      method: 'cash',
      receivedMinor: 100,
      submissionKey,
    },
    selina,
  ],
  ['post', '/store/sales/{saleId}/payment', { ...command, outcome: 'paid' }, selina],
  ['post', '/store/sales/{saleId}/cancellation', command, selina],
  [
    'post',
    '/store/sales/{saleId}/returns',
    {
      kind: 'return',
      reason: 'r',
      lines: [{ saleLineId: 'l', quantity: 1, condition: 'good' }],
      submissionKey,
    },
    selina,
  ],
  ['post', '/store/returns/{returnId}/decision', decision, head],
];

/** Like the requests about money: every rule of the contract is broken once and sent. */
export function strictInventory(part: 0 | 1 | 2) {
  setUpMockApi();
  const mine = inventoryChanges.filter((_, index) => index % 3 === part);
  describe('requests about goods', { timeout: 90_000 }, () => {
    const place = (path: string) => path.replaceAll(/\{\w+\}/g, 'x');

    it.each(mine)('%s %s refuses every broken body', async (method, path, good, caller) => {
      const { broken } = variantsOf(path, method, good);
      expect(broken.length).toBeGreaterThan(2);
      await changesNothing(async () => {
        const accepted: string[] = [];
        for (const { name: what, body } of broken) {
          const init = { method: method.toUpperCase(), body: JSON.stringify(body) };
          const answer = await call(place(path), caller, init);
          if (answer.status !== 422) accepted.push(`${what}: ${answer.status}`);
        }
        for (const body of ['', 'null', '[]', '{']) {
          const answer = await call(place(path), caller, { method: method.toUpperCase(), body });
          if (answer.status !== 422) accepted.push(`${body}: ${answer.status}`);
        }
        expect(accepted).toEqual([]);
      });
    });

    it('come from nobody without the right to send them', async () => {
      await changesNothing(async () => {
        for (const [method, path, good, caller] of mine) {
          const send = (who: object) =>
            call(place(path), who, { method: method.toUpperCase(), body: JSON.stringify(good) });
          expect((await send({})).status, path).toBe(401);
          const strangers = ['usr_shirin', 'usr_nasrin', 'usr_tahmid', 'usr_anis'];
          // The store asks, accounts pay, and neither does the work of the other or decides.
          if (caller !== selina) strangers.push('usr_selina');
          if (caller !== jahangir) strangers.push('usr_jahangir');
          for (const account of strangers) {
            expect((await send({ account })).status, `${account} ${path}`).toBe(403);
          }
        }
      });
    });
  });
}
