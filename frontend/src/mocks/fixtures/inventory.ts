import type { LocalizedText } from '@/api/types';
import { spread } from '@/platform/inventory/costing';
import type { Doing } from '../data/finance';
import type {
  InventoryData,
  PurchaseOrderRow,
  QuotationRequestRow,
  QuotationRow,
  RequisitionRow,
  SaleReturnRow,
  SaleRow,
  StockItemRow,
  SupplierInvoiceRow,
} from '../data/inventory-types';
import { accountOf, codes, credit, nextDocument } from '../data/ledger';
import { note } from '../data/procurement';
import { accounts, dr, hand, move, newLot } from '../data/stock';
import {
  approveInvoice,
  completeSale,
  isRefusal,
  issueStock,
  openSale,
  paySupplier,
  receiveDelivery,
  refundFor,
  takeBack,
  transferStock,
} from '../data/stock-work';
import type { Dataset } from '../data/types';
import type { PersonKey } from './people';
import { recordId } from './structure';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });
const taka = (amount: number) => amount * 100;

export const noInventory = (): InventoryData => ({
  inventory: {
    categories: [],
    units: [],
    locations: [],
    items: [],
    lots: [],
    movements: [],
    issues: [],
    relocations: [],
    counts: [],
    adjustments: [],
    suppliers: [],
    requisitions: [],
    quotationRequests: [],
    orders: [],
    deliveries: [],
    purchaseReturns: [],
    invoices: [],
    payments: [],
    payableAdjustments: [],
    sales: [],
    saleReturns: [],
  },
});

type Key =
  | 'book'
  | 'pen'
  | 'maths'
  | 'english'
  | 'geometry'
  | 'shirt'
  | 'tie'
  | 'badge'
  | 'tube'
  | 'litmus'
  | 'cleaner'
  | 'paper'
  | 'marker'
  | 'microscope';

/** Key, code, name, category, unit, kind, price, reorder at, reorder how many, main store, shop, cost. */
type ItemSeed = [
  Key,
  string,
  LocalizedText,
  'stationery' | 'books' | 'uniform' | 'laboratory' | 'cleaning' | 'equipment',
  'piece' | 'box' | 'ream' | 'bottle',
  StockItemRow['kind'],
  number | null,
  number,
  number,
  number,
  number,
  number,
];

const itemSeeds: ItemSeed[] = [
  [
    'book',
    'ST-EXB-120',
    text('Exercise book, 120 pages', 'খাতা, ১২০ পৃষ্ঠা'),
    'stationery',
    'piece',
    'resale',
    45,
    100,
    300,
    140,
    60,
    30,
  ],
  [
    'pen',
    'ST-PEN-BL',
    text('Ball pen, blue', 'বলপেন, নীল'),
    'stationery',
    'piece',
    'resale',
    10,
    100,
    300,
    120,
    80,
    6,
  ],
  [
    'maths',
    'BK-MAT-09',
    text('Mathematics workbook, class nine', 'গণিত অনুশীলন বই, নবম শ্রেণি'),
    'books',
    'piece',
    'resale',
    180,
    20,
    60,
    0,
    14,
    140,
  ],
  [
    'english',
    'BK-ENG-09',
    text('English workbook, class nine', 'ইংরেজি অনুশীলন বই, নবম শ্রেণি'),
    'books',
    'piece',
    'resale',
    160,
    15,
    40,
    12,
    18,
    122,
  ],
  [
    'geometry',
    'ST-GEO-01',
    text('Geometry box', 'জ্যামিতি বক্স'),
    'stationery',
    'box',
    'resale',
    140,
    15,
    40,
    20,
    12,
    95,
  ],
  [
    'shirt',
    'UN-SHT-M',
    text('School shirt, medium', 'স্কুলের শার্ট, মাঝারি'),
    'uniform',
    'piece',
    'resale',
    650,
    10,
    30,
    0,
    16,
    470,
  ],
  [
    'tie',
    'UN-TIE-01',
    text('School tie', 'স্কুলের টাই'),
    'uniform',
    'piece',
    'resale',
    150,
    15,
    50,
    10,
    25,
    92,
  ],
  [
    'badge',
    'UN-BDG-01',
    text('School badge', 'স্কুলের ব্যাজ'),
    'uniform',
    'piece',
    'resale',
    60,
    25,
    100,
    40,
    40,
    34,
  ],
  [
    'tube',
    'LB-TUB-15',
    text('Test tube, 15 ml', 'টেস্ট টিউব, ১৫ মিলি'),
    'laboratory',
    'piece',
    'supply',
    null,
    40,
    100,
    90,
    0,
    12,
  ],
  [
    'litmus',
    'LB-LIT-01',
    text('Litmus paper, box', 'লিটমাস পেপার, বক্স'),
    'laboratory',
    'box',
    'supply',
    null,
    5,
    12,
    9,
    0,
    60,
  ],
  [
    'cleaner',
    'CL-FLR-01',
    text('Floor cleaner, 1 litre', 'মেঝে পরিষ্কারক, ১ লিটার'),
    'cleaning',
    'bottle',
    'supply',
    null,
    12,
    24,
    7,
    0,
    178,
  ],
  [
    'paper',
    'OF-A4-80',
    text('A4 paper, 500 sheets', 'এ৪ কাগজ, ৫০০ পাতা'),
    'stationery',
    'ream',
    'supply',
    null,
    10,
    30,
    34,
    0,
    420,
  ],
  [
    'marker',
    'OF-MRK-BK',
    text('Whiteboard marker, black', 'হোয়াইটবোর্ড মার্কার, কালো'),
    'stationery',
    'piece',
    'supply',
    null,
    30,
    60,
    38,
    0,
    45,
  ],
  [
    'microscope',
    'EQ-MIC-01',
    text('Student microscope', 'শিক্ষার্থীদের মাইক্রোস্কোপ'),
    'equipment',
    'piece',
    'asset',
    null,
    0,
    0,
    2,
    0,
    14_500,
  ],
];

const categories: Record<ItemSeed[3], LocalizedText> = {
  stationery: text('Stationery', 'স্টেশনারি'),
  books: text('Books', 'বই'),
  uniform: text('Uniform', 'ইউনিফর্ম'),
  laboratory: text('Laboratory', 'পরীক্ষাগার'),
  cleaning: text('Cleaning', 'পরিচ্ছন্নতা'),
  equipment: text('Equipment', 'সরঞ্জাম'),
};
const units: Record<ItemSeed[4], LocalizedText> = {
  piece: text('Piece', 'পিস'),
  box: text('Box', 'বক্স'),
  ream: text('Ream', 'রিম'),
  bottle: text('Bottle', 'বোতল'),
};

type SupplierKey = 'paper' | 'books' | 'uniform' | 'science';
const suppliers: Record<SupplierKey, [LocalizedText, string, string]> = {
  paper: [text('Demo Paper House', 'ডেমো পেপার হাউস'), 'Invented Contact One', '01700-000201'],
  books: [text('Demo Book Centre', 'ডেমো বুক সেন্টার'), 'Invented Contact Two', '01700-000202'],
  uniform: [text('Demo Uniforms', 'ডেমো ইউনিফর্মস'), 'Invented Contact Three', '01700-000203'],
  science: [
    text('Demo Science Supplies', 'ডেমো সায়েন্স সাপ্লাইজ'),
    'Invented Contact Four',
    '01700-000204',
  ],
};

/**
 * The store of the demo school: stock at the start, one purchase that went all the way, one of
 * every step that is still open, and a few weeks at the counter. Everything runs through the same
 * operations as a real request, so the figures and the ledger agree from the first day.
 */
export function addInventory(dataset: Dataset, id: (key: PersonKey) => string) {
  if (dataset.institution !== 'rajarbag') return;
  const data = dataset;
  const slug = data.institution;
  const { inventory } = data;
  const record = (key: string) => recordId(slug, key);
  const at = (day: string, time: string) => `${day}T${time}:00+06:00`;
  const keeper = id('selina');
  const head = id('mahbub');
  const office = id('jahangir');
  const doing = (byId: string, day: string, time: string): Doing => ({ byId, at: at(day, time) });
  const done = <T extends object>(result: T) => {
    if (isRefusal(result)) throw new Error(`Seed was refused: ${JSON.stringify(result)}`);
    return result;
  };
  const allowed = (refusal: object | null) => {
    if (refusal) throw new Error(`Seed was refused: ${JSON.stringify(refusal)}`);
  };

  for (const [key, name] of Object.entries(categories)) {
    inventory.categories.push({ id: record(`stock-${key}`), version: 1, name });
  }
  for (const [key, name] of Object.entries(units)) {
    inventory.units.push({ id: record(`unit-${key}`), version: 1, name });
  }
  const main = record('main-store');
  const shop = record('school-shop');
  inventory.locations.push(
    {
      id: main,
      version: 1,
      name: text('Main store', 'প্রধান স্টোর'),
      kind: 'warehouse',
      status: 'active',
    },
    {
      id: shop,
      version: 1,
      name: text('School shop', 'স্কুলের দোকান'),
      kind: 'shop',
      status: 'active',
    },
  );
  const supplier = {} as Record<SupplierKey, string>;
  for (const [index, key] of (Object.keys(suppliers) as SupplierKey[]).entries()) {
    const [name, contactPerson, phone] = suppliers[key];
    supplier[key] = nextDocument(data, 'SUP', at('2026-09-01', '08:00')).id;
    inventory.suppliers.push({
      id: supplier[key],
      version: 1,
      name,
      contactPerson,
      phone,
      email: `${key}@supplier.example`,
      address: `House ${index + 11}, Demo Road, Dhaka`,
      status: 'active',
      payment: {
        bankName: 'Demo Bank',
        accountName: name.en,
        accountNumber: `0000-1111-${2200 + index}`,
        mobileNumber: phone,
      },
    });
  }

  /* ------------------------------------------------------- What was there first */

  const item = {} as Record<Key, string>;
  const first = doing(keeper, '2026-09-01', '08:20');
  const source = { kind: 'opening', id: 'opening', number: 'Opening' } as const;
  let worth = 0;
  for (const [index, seed] of itemSeeds.entries()) {
    const [key, sku, name, category, unit, kind, price, level, more, inStore, inShop, cost] = seed;
    item[key] = nextDocument(data, 'ITM', first.at).id;
    inventory.items.push({
      id: item[key],
      version: 1,
      sku,
      barcode: `890100000${String(index + 1).padStart(4, '0')}`,
      name,
      categoryId: record(`stock-${category}`),
      unitId: record(`unit-${unit}`),
      kind,
      priceMinor: price === null ? null : taka(price),
      reorderLevel: level,
      reorderQuantity: more,
      status: 'active',
    });
    for (const [locationId, quantity] of [
      [main, inStore],
      [shop, inShop],
    ] as const) {
      if (quantity === 0) continue;
      const itemId = item[key];
      const lot = newLot(
        data,
        { itemId, locationId, receivedAt: first.at, valued: true },
        first.at,
      );
      const valueMinor = quantity * taka(cost);
      const lines = [{ lotId: lot.id, quantity, valueMinor }];
      move(data, { kind: 'opening', itemId, locationId, lines, source }, first);
      worth += valueMinor;
    }
  }
  hand(
    data,
    'stock_opening',
    'stock_opening',
    text('Goods in the stores at the start', 'শুরুতে স্টোরে থাকা পণ্য'),
    [dr(data, accounts.inventory, worth), credit(accountOf(data, codes.opening).id, worth)],
    first,
  );

  /* ----------------------------------------------------------------- Purchases */

  type Wanted = [Key, quantity: number, estimate: number];
  const ask = (
    day: string,
    department: RequisitionRow['department'],
    purpose: string,
    neededOn: string,
    wanted: Wanted[],
  ) => {
    const by = doing(keeper, day, '09:30');
    const row: RequisitionRow = {
      ...nextDocument(data, 'REQ', by.at),
      version: 2,
      department,
      costCentre: { shop: 'SHOP', science: 'LAB' }[department as string] ?? 'OFFICE',
      purpose,
      neededOn,
      lines: wanted.map(([key, quantity, estimate]) => ({
        itemId: item[key],
        quantity,
        estimatedUnitMinor: taka(estimate),
      })),
      status: 'submitted',
      requestedById: keeper,
      createdAt: by.at,
      history: [],
    };
    note(row, 'created', by);
    note(row, 'submitted', doing(keeper, day, '09:40'));
    inventory.requisitions.push(row);
    return row;
  };
  const agree = (row: RequisitionRow | PurchaseOrderRow, day: string, time: string, words = '') => {
    row.status = 'approved';
    row.version += 1;
    note(row, 'approved', doing(head, day, time), words);
  };
  type Offer = [
    SupplierKey,
    prices: number[],
    deliveryDays: number,
    quality: number,
    terms: string,
  ];
  const invite = (
    from: RequisitionRow,
    day: string,
    closesOn: string,
    invited: SupplierKey[],
    offers: Offer[],
  ) => {
    const by = doing(keeper, day, '10:15');
    const row: QuotationRequestRow = {
      ...nextDocument(data, 'RFQ', by.at),
      version: 1 + offers.length,
      requisitionId: from.id,
      supplierIds: invited.map((key) => supplier[key]),
      closesOn,
      note: '',
      quotations: offers.map(
        ([key, prices, deliveryDays, quality, terms], index): QuotationRow => ({
          id: nextDocument(data, 'QUO', by.at).id,
          supplierId: supplier[key],
          reference: `OFFER-${from.number.slice(-2)}${index + 1}`,
          lines: from.lines.map((line, at) => ({
            itemId: line.itemId,
            unitPriceMinor: taka(prices[at]!),
          })),
          deliveryDays,
          quality,
          terms,
          validUntil: '2026-12-31',
          recordedById: keeper,
          recordedAt: at(day, `1${index + 1}:30`),
        }),
      ),
      status: 'open',
      selection: null,
      createdById: keeper,
      createdAt: by.at,
    };
    inventory.quotationRequests.push(row);
    return row;
  };
  const pick = (row: QuotationRequestRow, index: number, day: string, justification: string) => {
    row.status = 'approved';
    row.version += 2;
    row.selection = {
      quotationId: row.quotations[index]!.id,
      justification,
      byId: keeper,
      at: at(day, '10:00'),
      decidedById: head,
      decidedAt: at(day, '12:30'),
      decisionNote: '',
    };
  };
  const order = (
    from: QuotationRequestRow,
    day: string,
    expectedOn: string,
    locationId: string,
  ) => {
    const by = doing(keeper, day, '14:00');
    const chosen = from.quotations.find((offer) => offer.id === from.selection!.quotationId)!;
    const wanted = inventory.requisitions.find((entry) => entry.id === from.requisitionId)!;
    const top = nextDocument(data, 'PO', by.at);
    const row: PurchaseOrderRow = {
      ...top,
      version: 2,
      supplierId: chosen.supplierId,
      requisitionId: wanted.id,
      quotationRequestId: from.id,
      locationId,
      expectedOn,
      note: '',
      lines: wanted.lines.map(({ itemId, quantity }, index) => ({
        id: `${top.id}_${index + 1}`,
        itemId,
        quantity,
        cancelled: 0,
        unitPriceMinor: chosen.lines[index]!.unitPriceMinor,
      })),
      status: 'submitted',
      createdById: keeper,
      createdAt: by.at,
      history: [],
    };
    note(row, 'created', by);
    note(row, 'submitted', doing(keeper, day, '14:05'));
    agree(row, day, '15:30');
    row.status = 'sent';
    row.version += 1;
    note(row, 'sent', doing(keeper, day, '15:50'));
    inventory.orders.push(row);
    return row;
  };
  type Came = [accepted: number, rejected: number, damaged: number, reason: string];
  const arrive = (row: PurchaseOrderRow, day: string, deliveryNote: string, came: Came[]) => {
    row.version += 1;
    return receiveDelivery(
      data,
      row,
      {
        orderId: row.id,
        locationId: row.locationId,
        deliveryNote,
        on: day,
        note: '',
        lines: came.map(([accepted, rejected, damaged, reason], index) => ({
          orderLineId: row.lines[index]!.id,
          accepted,
          rejected,
          damaged,
          reason,
        })),
      },
      doing(keeper, day, '11:10'),
    );
  };
  const claim = (
    from: PurchaseOrderRow,
    day: string,
    dueOn: string,
    supplierNumber: string,
    claimed: [quantity: number, price: number][],
  ) => {
    const top = nextDocument(data, 'SIN', at(day, '10:00'));
    const row: SupplierInvoiceRow = {
      ...top,
      version: 1,
      supplierNumber,
      supplierId: from.supplierId,
      orderId: from.id,
      on: day,
      dueOn,
      lines: claimed.map(([quantity, price], index) => ({
        id: `${top.id}_${index + 1}`,
        orderLineId: from.lines[index]!.id,
        itemId: from.lines[index]!.itemId,
        quantity,
        unitPriceMinor: taka(price),
        approvedQuantity: null,
        approvedUnitMinor: null,
      })),
      decision: 'waiting',
      recordedById: keeper,
      recordedAt: at(day, '10:00'),
      decidedById: null,
      decidedAt: null,
      decisionNote: '',
    };
    inventory.invoices.push(row);
    return row;
  };

  // One purchase that went the whole way. Part of the money is still owed.
  const books = ask('2026-10-04', 'shop', 'Stationery for the second term', '2026-10-20', [
    ['book', 400, 34],
    ['pen', 300, 8],
  ]);
  agree(books, '2026-10-05', '11:00', 'Within the plan for this term');
  const forBooks = invite(
    books,
    '2026-10-05',
    '2026-10-09',
    ['paper', 'books', 'science'],
    [
      ['paper', [32, 7], 6, 4, 'Half on delivery, the rest in 30 days'],
      ['books', [31, 8], 14, 3, 'Full payment on delivery'],
      ['science', [36, 7], 4, 4, 'Payment in 15 days'],
    ],
  );
  pick(
    forBooks,
    0,
    '2026-10-08',
    'Good paper, a week faster than the cheapest offer and payment in two parts',
  );
  const bookOrder = order(forBooks, '2026-10-08', '2026-10-15', main);
  arrive(bookOrder, '2026-10-14', 'DN-5531', [
    [396, 0, 4, 'One packet was wet'],
    [300, 0, 0, ''],
  ]);
  arrive(bookOrder, '2026-10-17', 'DN-5548', [
    [4, 0, 0, ''],
    [0, 0, 0, ''],
  ]);
  const bookBill = claim(bookOrder, '2026-10-18', '2026-11-20', 'DPH-2207', [
    [400, 32],
    [300, 7],
  ]);
  const agreed = doing(head, '2026-10-19', '12:10');
  allowed(
    approveInvoice(
      data,
      bookBill,
      bookBill.lines.map((line) => ({ lineId: line.id, quantity: line.quantity, price: 'order' })),
      agreed,
    ),
  );
  Object.assign(bookBill, {
    decision: 'approved',
    decidedById: head,
    decidedAt: agreed.at,
    version: 2,
  });
  allowed(
    paySupplier(
      data,
      bookBill,
      { amountMinor: taka(8_000), from: 'bank', reference: 'DEMO-CHQ-1041' },
      doing(office, '2026-10-22', '13:00'),
    ),
  );
  bookBill.version += 1;

  done(
    transferStock(
      data,
      {
        fromId: main,
        toId: shop,
        note: 'For the counter',
        lines: [
          { itemId: item.book, quantity: 160 },
          { itemId: item.pen, quantity: 140 },
        ],
      },
      doing(keeper, '2026-10-20', '09:10'),
    ),
  );
  done(
    issueStock(
      data,
      {
        locationId: main,
        department: 'science',
        recipient: 'Science laboratory',
        purpose: 'Practical classes of October',
        lines: [
          { itemId: item.tube, quantity: 30 },
          { itemId: item.litmus, quantity: 3 },
        ],
      },
      doing(keeper, '2026-10-12', '10:30'),
    ),
  );
  done(
    issueStock(
      data,
      {
        locationId: main,
        department: 'administration',
        recipient: 'School office',
        purpose: 'Printing in November',
        lines: [
          { itemId: item.paper, quantity: 12 },
          { itemId: item.marker, quantity: 6 },
        ],
      },
      doing(keeper, '2026-11-02', '09:45'),
    ),
  );

  // Uniforms: a part came, and the supplier asks for more than that at a higher price.
  const shirts = ask('2026-10-25', 'shop', 'Winter stock of uniforms', '2026-11-15', [
    ['shirt', 40, 480],
    ['tie', 60, 95],
  ]);
  agree(shirts, '2026-10-26', '10:20');
  const forShirts = invite(
    shirts,
    '2026-10-26',
    '2026-10-31',
    ['uniform', 'books'],
    [
      ['uniform', [475, 90], 12, 5, 'Payment in 30 days'],
      ['books', [490, 88], 20, 3, 'Half in advance'],
    ],
  );
  pick(forShirts, 0, '2026-10-29', 'Better cloth, faster and no advance');
  const shirtOrder = order(forShirts, '2026-10-29', '2026-11-12', shop);
  arrive(shirtOrder, '2026-11-11', 'DU-0871', [
    [24, 2, 0, 'Wrong size'],
    [60, 0, 0, ''],
  ]);
  claim(shirtOrder, '2026-11-12', '2026-12-12', 'DU-INV-318', [
    [26, 495],
    [60, 90],
  ]);

  // Sent, and expected in a few days.
  const lab = ask('2026-11-04', 'science', 'Practical classes of the next term', '2026-11-25', [
    ['tube', 100, 13],
    ['litmus', 12, 62],
  ]);
  agree(lab, '2026-11-05', '09:50');
  const forLab = invite(
    lab,
    '2026-11-05',
    '2026-11-10',
    ['science', 'paper'],
    [
      ['science', [12, 58], 10, 5, 'Payment in 30 days'],
      ['paper', [14, 60], 15, 3, 'Payment on delivery'],
    ],
  );
  pick(forLab, 0, '2026-11-09', 'The lowest price and the usual supplier of the laboratory');
  order(forLab, '2026-11-09', '2026-11-22', main);

  // Offers are still coming in.
  const markers = ask('2026-11-10', 'academic', 'Markers for the class rooms', '2026-11-30', [
    ['marker', 60, 46],
  ]);
  agree(markers, '2026-11-11', '10:00');
  invite(
    markers,
    '2026-11-11',
    '2026-11-19',
    ['paper', 'books', 'science'],
    [
      ['paper', [44], 5, 4, 'Payment in 30 days'],
      ['books', [41], 9, 3, 'Payment on delivery'],
    ],
  );

  // Waits for the head teacher.
  ask('2026-11-16', 'administration', 'Cleaning before the annual examination', '2026-11-25', [
    ['cleaner', 24, 180],
  ]);

  inventory.adjustments.push({
    ...nextDocument(data, 'STA', at('2026-11-15', '12:00')),
    version: 1,
    kind: 'damage',
    locationId: main,
    reason: 'Rain came in through a window of the store',
    lines: [{ itemId: item.paper, quantity: -2, unitCostMinor: null, valueMinor: null }],
    status: 'requested',
    requestedById: keeper,
    requestedAt: at('2026-11-15', '12:00'),
    decidedById: null,
    decidedAt: null,
    decisionNote: '',
  });

  /* --------------------------------------------------------------- The counter */

  const sell = (
    day: string,
    time: string,
    method: SaleRow['method'],
    sold: [Key, number][],
    {
      studentId = null,
      customerName = '',
      off = 0,
    }: { studentId?: string | null; customerName?: string; off?: number } = {},
    paid = true,
  ) => {
    const by = doing(keeper, day, time);
    const priced = sold.map(([key, quantity]) => ({
      itemId: item[key],
      quantity,
      unitPriceMinor: inventory.items.find((entry) => entry.id === item[key])!.priceMinor!,
    }));
    const gross = priced.map((line) => line.quantity * line.unitPriceMinor);
    const shares = spread(taka(off), gross);
    const total = gross.reduce((sum, amount) => sum + amount, 0) - taka(off);
    const row = done(
      openSale(
        data,
        {
          locationId: shop,
          studentId,
          customerName,
          discountReason: off > 0 ? 'Two children in the school' : '',
          method,
          receivedMinor: method === 'cash' ? Math.ceil(total / taka(100)) * taka(100) : null,
        },
        priced.map((line, index) => ({ ...line, discountMinor: shares[index]! })),
        by,
      ),
    ) as SaleRow;
    if (!paid) return row;
    allowed(completeSale(data, row, by));
    if (method !== 'cash') row.version += 1;
    return row;
  };
  const bringBack = (
    sale: SaleRow,
    day: string,
    time: string,
    reason: string,
    quantity: number,
  ) => {
    const line = sale.lines[0]!;
    const by = doing(keeper, day, time);
    const row: SaleReturnRow = {
      ...nextDocument(data, 'SRT', by.at),
      version: 1,
      saleId: sale.id,
      kind: 'return',
      reason,
      lines: [
        {
          saleLineId: line.id,
          itemId: line.itemId,
          quantity,
          condition: 'good',
          amountMinor: refundFor(line, 0, quantity),
          costMinor: 0,
        },
      ],
      status: 'requested',
      requestedById: keeper,
      requestedAt: by.at,
      decidedById: null,
      decidedAt: null,
      decisionNote: '',
    };
    inventory.saleReturns.push(row);
    return row;
  };
  const child = (number: number) => `std_${slug}_s${String(number).padStart(3, '0')}`;

  sell('2026-10-21', '10:40', 'cash', [['book', 6]], { studentId: child(4) });
  sell(
    '2026-10-28',
    '11:05',
    'bkash',
    [
      ['shirt', 1],
      ['tie', 1],
    ],
    { studentId: child(9) },
  );
  sell(
    '2026-11-03',
    '10:15',
    'cash',
    [
      ['maths', 1],
      ['geometry', 1],
    ],
    { studentId: `std_${slug}_tahmid` },
  );
  const wrong = sell('2026-11-05', '12:20', 'cash', [['badge', 3]], {
    customerName: 'A guardian at the counter',
  });
  sell(
    '2026-11-10',
    '10:50',
    'nagad',
    [
      ['english', 2],
      ['pen', 10],
    ],
    { studentId: child(12) },
  );
  const shirt = sell('2026-11-15', '11:35', 'cash', [['shirt', 2]], {
    studentId: child(6),
    off: 60,
  });
  sell(
    '2026-11-17',
    '09:20',
    'cash',
    [
      ['book', 4],
      ['pen', 5],
    ],
    { studentId: child(2) },
  );
  sell('2026-11-17', '10:31', 'bkash', [['tie', 1]], { studentId: child(15) }, false);

  const back = bringBack(wrong, '2026-11-08', '10:00', 'One badge too many', 1);
  const decided = doing(head, '2026-11-08', '12:00');
  allowed(takeBack(data, back, decided));
  Object.assign(back, {
    status: 'approved',
    decidedById: head,
    decidedAt: decided.at,
    version: 2,
  });
  bringBack(shirt, '2026-11-16', '10:25', 'Too small', 1);

  data.notifications.unshift({
    id: 'ntf_stock',
    kind: 'inventory',
    title: text(
      'Running low: Mathematics workbook, class nine',
      'মজুত কমে গেছে: গণিত অনুশীলন বই, নবম শ্রেণি',
    ),
    at: at('2026-11-17', '08:05'),
    target: 'stock_items',
    to: { userId: keeper },
  });
}
