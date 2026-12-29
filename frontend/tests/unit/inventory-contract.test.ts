// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { Permission } from '@/api/types';
import { everything, roleTemplates } from '@/mocks/access';
import { workspaceOfRole } from '@/platform/navigation/workspaces';
import { expectToMatch } from './contract-check';
import { setUpMockApi } from './mock-api';
import * as p from './phase-09';
import { inventoryChanges } from './strict-inventory';

setUpMockApi();
const { get, head, jahangir, ok, selina } = p;
const contract = parse(readFileSync('../contracts/openapi.yaml', 'utf8'));

describe('answers about goods follow the contract', () => {
  const lists = [
    '/inventory/overview',
    '/inventory/setup',
    '/inventory/items?pageSize=100',
    '/inventory/items?level=low',
    '/inventory/movements?pageSize=100',
    '/inventory/issues',
    '/inventory/transfers',
    '/inventory/counts',
    '/inventory/adjustments',
    '/inventory/asset-references',
    '/inventory/report',
    '/procurement/requisitions',
    '/procurement/quotation-requests',
    '/procurement/orders',
    '/procurement/deliveries',
    '/procurement/returns',
    '/procurement/invoices',
    '/procurement/payable-adjustments',
    '/procurement/suppliers',
    '/procurement/report?from=2026-10-01&to=2026-11-17',
    '/store/catalog',
    '/store/students?q=tahmid',
    '/store/sales?pageSize=100',
    '/store/returns',
    '/store/report?from=2026-10-01',
  ];
  it.each(lists)('GET %s', async (path) => {
    for (const caller of [selina, head]) {
      const answer = await get(path, caller);
      expect(answer.status, JSON.stringify(answer.body)).toBe(200);
      expectToMatch(answer.body, path.split('?')[0]!, 'get', 200);
    }
  });

  it('GET /inventory/approvals, for those who decide', async () => {
    expect((await get('/inventory/approvals', selina)).status).toBe(403);
    const answer = await ok(get('/inventory/approvals', head));
    expect(answer.items.length).toBeGreaterThan(0);
    expectToMatch(answer, '/inventory/approvals', 'get', 200);
  });

  it('for one record of every kind, for everybody who may read it', async () => {
    const s = p.store();
    const one = async (path: string, id: string, param: string, callers = [selina, head]) => {
      for (const caller of callers) {
        const answer = await get(`${path}/${id}`, caller);
        expect(answer.status, `${path} ${caller.account}`).toBe(200);
        expectToMatch(answer.body, `${path}/{${param}}`, 'get', 200);
      }
    };
    const buyers = [selina, head, jahangir];
    for (const row of s.items) await one('/inventory/items', row.id, 'itemId');
    for (const row of s.adjustments) await one('/inventory/adjustments', row.id, 'adjustmentId');
    for (const row of s.requisitions) {
      await one('/procurement/requisitions', row.id, 'requisitionId', buyers);
    }
    for (const row of s.quotationRequests) {
      await one('/procurement/quotation-requests', row.id, 'requestId', buyers);
    }
    for (const row of s.orders) await one('/procurement/orders', row.id, 'orderId', buyers);
    for (const row of s.deliveries) {
      await one('/procurement/deliveries', row.id, 'deliveryId', buyers);
    }
    for (const row of s.invoices) await one('/procurement/invoices', row.id, 'invoiceId', buyers);
    for (const row of s.suppliers) {
      await one('/procurement/suppliers', row.id, 'supplierId', buyers);
    }
    for (const row of s.sales) await one('/store/sales', row.id, 'saleId', buyers);
  });

  it('for a purchase and a sale from the start to the end', async () => {
    const { order, goods, invoice } = await p.bought();
    expectToMatch(order, '/procurement/orders/{orderId}', 'get', 200);
    expectToMatch(goods, '/procurement/deliveries', 'post', 201);
    expectToMatch(invoice, '/procurement/invoices/{invoiceId}/decision', 'post', 200);
    const paid = await ok(p.pay(invoice, 100));
    expectToMatch(paid, '/procurement/invoices/{invoiceId}/payments', 'post', 200);
    const sold = await ok(p.sell(p.maths, 1), 201);
    expectToMatch(sold, '/store/sales', 'post', 201);
    const back = await ok(p.giveBack(sold, 1), 201);
    expectToMatch(back, '/store/sales/{saleId}/returns', 'post', 201);
    const done = await ok(p.decide(`/store/returns/${back.id}`, back.version));
    expectToMatch(done, '/store/returns/{returnId}/decision', 'post', 200);
  });

  it('asks the strict tests about every request that changes something', () => {
    const written = Object.entries(contract.paths as Record<string, object>)
      .filter(([path]) => /^\/(inventory|procurement|store)\//.test(path))
      .flatMap(([path, methods]) =>
        Object.keys(methods)
          .filter((method) => method === 'post' || method === 'put')
          .map((method) => `${method} ${path}`),
      );
    expect(inventoryChanges.map(([method, path]) => `${method} ${path}`).sort()).toEqual(
      written.sort(),
    );
  });
});

describe('filters', () => {
  it('find what they are asked for and refuse what they do not know', async () => {
    const count = async (path: string) => (await ok(get(path, selina))).items.length;
    expect(await count('/inventory/items?q=8901000000003')).toBe(1);
    expect(await count(`/inventory/items?q=${encodeURIComponent('গণিত')}`)).toBe(1);
    expect(await count('/procurement/orders?status=partially_received')).toBe(1);
    expect(await count('/procurement/invoices?status=partially_paid')).toBe(1);
    expect(await count('/store/sales?status=pending')).toBe(1);
    expect(await count('/store/sales?q=STU-60412')).toBe(1);
    expect(await count('/store/students?q=t')).toBe(0);
    for (const path of [
      '/inventory/items?level=many',
      '/inventory/movements?from=yesterday',
      '/procurement/orders?status=lost',
      '/store/sales?method=gold',
    ]) {
      expect((await get(path, selina)).status, path).toBe(422);
    }
  });
});

describe('roles', () => {
  it('split the work, and leave every decision to somebody else', () => {
    const decides: Permission[] = [
      'inventory.approve',
      'procurement.approve',
      'suppliers.payment',
      'store.authorize',
    ];
    for (const permission of decides) {
      expect(everything).toContain(permission);
      for (const role of ['inventory', 'procurement', 'cashier', 'finance'] as const) {
        expect(roleTemplates[role], `${role} ${permission}`).not.toContain(permission);
      }
    }
    expect(roleTemplates.cashier).toEqual(['notices.view', 'staff.self', 'store.sell']);
    expect(roleTemplates.procurement).not.toContain('procurement.receive');
    expect([workspaceOfRole.cashier, workspaceOfRole.procurement]).toEqual([
      'inventory',
      'inventory',
    ]);
  });
});

describe('the forms', () => {
  it('take no longer text than the server does', () => {
    const limit = (path: string, field: string, call: string) => {
      const found = new RegExp(`\\b${field}: ${call}\\((\\d+)`).exec(readFileSync(path, 'utf8'));
      return [field, found?.[1]];
    };
    const form = (file: string, field: string) =>
      limit(`src/sections/inventory/${file}.tsx`, field, '(?:text|optionalText)');
    const server = (file: string, field: string) =>
      limit(
        `src/mocks/handlers/inventory-${file}.ts`,
        field,
        '(?:shape\\.nullable\\()?shape\\.words',
      );
    for (const [page, handlers, field] of [
      ['item-form', 'stock', 'sku'],
      ['item-form', 'stock', 'barcode'],
      ['issues-page', 'stock', 'recipient'],
      ['requisition-form', 'purchasing', 'costCentre'],
      ['quotation-page', 'purchasing', 'reference'],
      ['quotation-page', 'purchasing', 'terms'],
      ['order-forms', 'purchasing', 'deliveryNote'],
      ['order-forms', 'payables', 'supplierNumber'],
      ['invoice-page', 'payables', 'reference'],
      ['supplier-forms', 'payables', 'contactPerson'],
      ['supplier-forms', 'payables', 'phone'],
      ['supplier-forms', 'payables', 'email'],
      ['supplier-forms', 'payables', 'address'],
      ['supplier-forms', 'payables', 'bankName'],
      ['supplier-forms', 'payables', 'accountNumber'],
    ] as const) {
      expect(form(page, field)[1]).toBeDefined();
      expect(form(page, field)).toEqual(server(handlers, field));
    }
  });
});

describe('the words of the stores', () => {
  it('stay out of every other page, where they would replace the words for a problem', () => {
    expect(readFileSync('src/app/[locale]/layout.tsx', 'utf8')).toContain('Inventory: undefined');
  });
});

describe('the way into the ledger', () => {
  const read = (path: string) => readFileSync(path, 'utf8');

  it('is the prepared door, in one place', () => {
    const files = [
      ...['stock', 'procurement', 'stock-work', 'inventory-views'].map(
        (name) => `src/mocks/data/${name}.ts`,
      ),
      ...['commands', 'stock', 'purchasing', 'payables', 'store', 'reports'].map(
        (name) => `src/mocks/handlers/inventory-${name}.ts`,
      ),
      'src/mocks/fixtures/inventory.ts',
    ];
    for (const file of files) {
      expect([file, /journals\.(push|unshift|splice)|journals =/.test(read(file))]).toEqual([
        file,
        false,
      ]);
    }
    expect(files.filter((file) => read(file).includes('postFromOutside'))).toEqual([
      'src/mocks/data/stock.ts',
    ]);
  });
});
