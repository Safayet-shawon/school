import type { LocalizedText, MockScenario, PaymentMethod } from '@/api/types';
import {
  applyConcession,
  confirmPayment,
  issueBatch,
  startPayment,
  type Doing,
} from '../data/finance';
import type {
  ConcessionRow,
  FeeStructureRow,
  FinanceData,
  LedgerAccountRow,
  ProviderTransactionRow,
  RefundRow,
} from '../data/finance-types';
import { accountOf, codes, credit, debit, nextDocument, post } from '../data/ledger';
import { handOver, receive, runSettlement } from '../data/provider';
import type { Dataset } from '../data/types';
import type { PersonKey } from './people';
import { recordId } from './structure';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });
const taka = (amount: number) => amount * 100;

export const noFinance = (): FinanceData => ({
  feeCategories: [],
  feeStructures: [],
  invoices: [],
  invoiceBatches: [],
  adjustments: [],
  payments: [],
  concessions: [],
  refunds: [],
  reminders: [],
  ledgerAccounts: [],
  journals: [],
  moneyEntries: [],
  providerTransactions: [],
  providerEvents: [],
  settlements: [],
  financeExceptions: [],
  financeNumbers: {},
  financeRequests: [],
});

type Account = [
  string,
  LocalizedText,
  LedgerAccountRow['type'],
  LedgerAccountRow['money'],
  boolean,
];
const accounts: Account[] = [
  ['1000', text('Cash in hand', 'হাতে নগদ'), 'asset', 'cash', false],
  ['1010', text('School bank account', 'স্কুলের ব্যাংক হিসাব'), 'asset', 'bank', false],
  ['1020', text('bKash, not settled', 'বিকাশ, নিষ্পত্তির অপেক্ষায়'), 'asset', 'clearing', true],
  ['1021', text('Nagad, not settled', 'নগদ, নিষ্পত্তির অপেক্ষায়'), 'asset', 'clearing', true],
  [
    '1022',
    text('Bank payments, not settled', 'ব্যাংক পেমেন্ট, নিষ্পত্তির অপেক্ষায়'),
    'asset',
    'clearing',
    true,
  ],
  ['1100', text('Fees receivable', 'প্রাপ্য ফি'), 'asset', null, true],
  ['1200', text('Goods in stock', 'মজুত পণ্য'), 'asset', null, true],
  // Written to by Phase 09 and Phase 10.
  ['2000', text('Suppliers payable', 'সরবরাহকারীর পাওনা'), 'liability', null, true],
  ['2010', text('Salaries payable', 'বেতন বাবদ দেনা'), 'liability', null, true],
  [
    '2020',
    text('Payroll deductions payable', 'বেতন থেকে কাটা অর্থ বাবদ দেনা'),
    'liability',
    null,
    true,
  ],
  ['3000', text('School fund', 'স্কুল তহবিল'), 'equity', null, false],
  ['4000', text('Tuition income', 'বেতন বাবদ আয়'), 'income', null, false],
  ['4010', text('Admission income', 'ভর্তি বাবদ আয়'), 'income', null, false],
  ['4020', text('Examination income', 'পরীক্ষা বাবদ আয়'), 'income', null, false],
  ['4030', text('Other fee income', 'অন্যান্য ফি বাবদ আয়'), 'income', null, false],
  ['4100', text('Hall rent', 'মিলনায়তন ভাড়া'), 'income', null, false],
  ['4110', text('Donations', 'অনুদান'), 'income', null, false],
  ['4200', text('School store sales', 'স্কুল স্টোরের বিক্রি'), 'income', null, true],
  ['5100', text('Electricity and water', 'বিদ্যুৎ ও পানি'), 'expense', null, false],
  ['5110', text('Repairs', 'মেরামত'), 'expense', null, false],
  ['5120', text('Stationery and printing', 'কাগজপত্র ও ছাপা'), 'expense', null, false],
  ['5130', text('Events', 'অনুষ্ঠান'), 'expense', null, false],
  ['5200', text('Cost of goods sold', 'বিক্রীত পণ্যের ক্রয়মূল্য'), 'expense', null, true],
  ['5210', text('Stock corrections', 'মজুত সমন্বয়'), 'expense', null, true],
  ['5220', text('Supplies used in the school', 'স্কুলে ব্যবহৃত সামগ্রী'), 'expense', null, true],
  ['5300', text('Salaries', 'বেতন ও ভাতা'), 'expense', null, true],
  ['5900', text('Discounts and scholarships given', 'প্রদত্ত ছাড় ও বৃত্তি'), 'expense', null, true],
];

const categories = [
  ['tuition', text('Tuition fee', 'মাসিক বেতন'), 'TUI', 'tuition', '4000'],
  ['admission', text('Admission fee', 'ভর্তি ফি'), 'ADM', 'admission', '4010'],
  ['examination', text('Examination fee', 'পরীক্ষার ফি'), 'EXM', 'examination', '4020'],
  ['laboratory', text('Computer and laboratory', 'কম্পিউটার ও গবেষণাগার'), 'LAB', 'other', '4030'],
] as const;

/** Invented prices in taka, higher in the higher classes. */
const tuitionOf = (level: number) => 900 + level * 100;
const examOf = (level: number) => 300 + level * 50;

const at = (day: string, time = '10:00') => `${day}T${time}:00+06:00`;

/**
 * The accounts of a school since September 2026, when it began to keep them here. Everything is
 * made with the same functions a request uses, so the seeds balance like any later entry.
 */
export function addFinance(data: Dataset, person: (key: PersonKey) => string) {
  const slug = data.institution;
  const id = (key: string) => recordId(slug, key);
  const category = (key: string) => `fee_${slug}_${key}`;
  data.ledgerAccounts = accounts.map(([code, name, type, money, system]) => ({
    id: `acc_${slug}_${code}`,
    code,
    name,
    type,
    money,
    system,
  }));
  data.feeCategories = categories.map(([key, name, code, kind, account]) => ({
    id: category(key),
    version: 1,
    name,
    code,
    kind,
    incomeAccountId: accountOf(data, account).id,
    status: 'active',
  }));
  // The third school has not opened its finance workspace yet.
  if (slug === 'meghna') return;

  const office = person('jahangir');
  const head = person('mahbub');
  const by = (day: string, time?: string, byId = office): Doing => ({ at: at(day, time), byId });
  const classIds = [
    ...new Set(
      data.sections.filter((row) => row.yearId === id('year-2026')).map((row) => row.classId),
    ),
  ];
  const levelOf = (classId: string) => Number(/c(\d+)$/.exec(classId)![1]);

  const structure = (classId: string, year: string, status: FeeStructureRow['status']) => {
    const level = levelOf(classId);
    const { name } = data.classes.find((row) => row.id === classId)!;
    const more = year === '2027' ? 100 : 0;
    const item = (key: string, amount: number, schedule: 'monthly' | 'term' | 'once') => ({
      categoryId: category(key),
      amountMinor: taka(amount),
      schedule,
      dueDay: 10,
    });
    data.feeStructures.push({
      id: `fst_${slug}_${year}_${level}`,
      version: 1,
      name: text(
        `${name.en}, ${year}`,
        `${name.bn}, ${year.replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]!)}`,
      ),
      yearId: id(`year-${year}`),
      classId,
      campusId: null,
      groupId: null,
      status,
      items: [
        item('tuition', tuitionOf(level) + more, 'monthly'),
        item('examination', examOf(level) + more, 'term'),
        item('laboratory', 500, 'once'),
        item('admission', 3000, 'once'),
      ],
    });
  };
  for (const classId of classIds) structure(classId, '2026', 'active');
  structure(classIds[0]!, '2027', 'draft');

  post(data, {
    source: 'opening',
    sourceId: 'opening',
    on: '2026-09-01',
    ...by('2026-09-01', '08:00'),
    narration: text('Balances at the start', 'প্রারম্ভিক স্থিতি'),
    lines: [
      debit(accountOf(data, codes.cash).id, taka(40_000)),
      debit(accountOf(data, codes.bank).id, taka(1_250_000)),
      credit(accountOf(data, codes.opening).id, taka(1_290_000)),
    ],
  });

  const tahmid = `std_${slug}_tahmid`;
  const child = (number: number) => `std_${slug}_s${String(number).padStart(3, '0')}`;

  const decided = {
    requestedById: office,
    requestedAt: at('2026-09-01', '08:30'),
    decidedById: head,
    decidedAt: at('2026-09-01', '08:45'),
    decisionNote: '',
  };
  const waiting = { decidedById: null, decidedAt: null, decisionNote: '' };
  const concession = (
    row: Partial<ConcessionRow> & Pick<ConcessionRow, 'studentId' | 'reason'>,
  ) => {
    const { id: rowId, number } = nextDocument(data, 'CON', row.requestedAt ?? decided.requestedAt);
    const full: ConcessionRow = {
      id: rowId,
      version: 1,
      reference: number,
      kind: 'scholarship',
      scope: 'category',
      status: 'approved',
      invoiceId: null,
      categoryId: category('tuition'),
      yearId: id('year-2026'),
      amountMinor: null,
      percent: 50,
      ...decided,
      ...row,
    };
    data.concessions.push(full);
    return full;
  };
  applyConcession(
    data,
    concession({ studentId: child(4), reason: 'Merit scholarship for the year' }),
    by('2026-09-01', '08:45', head),
  );

  const bill = (key: string, month: string | null, day: string, dueOn: string) =>
    issueBatch(
      data,
      {
        yearId: id('year-2026'),
        classIds,
        sectionId: null,
        categoryIds: [category(key)],
        period: month
          ? { schedule: 'monthly', month, termId: null }
          : { schedule: 'term', month: null, termId: id('term-2026-3') },
        dueOn,
      },
      by(day, '09:00'),
    ).invoiceIds;

  /** One payment through the same steps as any other. */
  const pay = (
    studentId: string,
    invoiceIds: string[],
    amountMinor: number,
    method: PaymentMethod,
    doing: Doing,
    { scenario = 'success' as MockScenario, online = '' } = {},
  ) => {
    const row = startPayment(
      data,
      {
        studentId,
        invoiceIds,
        amountMinor,
        method,
        channel: online ? 'online' : 'desk',
        payerName: online ? data.people[online]!.name.en : '',
        note: '',
      },
      online ? { ...doing, byId: online } : doing,
    )!;
    if (method === 'cash') confirmPayment(data, row, doing);
    else {
      for (const claim of handOver(data, row, scenario, doing.at)) {
        receive(data, method, claim, doing);
      }
    }
    return row;
  };

  const invoice = (invoiceId: string) => data.invoices.find((row) => row.id === invoiceId)!;
  const billedOn = (invoiceId: string) => {
    const row = invoice(invoiceId);
    const less = data.adjustments
      .filter((item) => item.invoiceId === invoiceId)
      .reduce((sum, item) => sum + item.amountMinor, 0);
    return row.lines.reduce((sum, line) => sum + line.amountMinor, 0) - less;
  };
  const two = (value: number) => String(value).padStart(2, '0');
  const ways: PaymentMethod[] = ['cash', 'cash', 'bkash', 'cash', 'nagad', 'cash', 'bank'];

  /** Most families pay in time, some in part and some not yet. The same ones every time. */
  const collect = (month: string, invoiceIds: string[], lastDay: number, unpaidOf: number) => {
    invoiceIds.forEach((invoiceId, index) => {
      const { studentId } = invoice(invoiceId);
      if (studentId === tahmid || studentId === child(1)) return;
      if (index % unpaidOf === unpaidOf - 1) return;
      const billed = billedOn(invoiceId);
      const amount = index % 11 === 5 ? taka(Math.floor(billed / 200)) : billed;
      const day = `${month}-${two(2 + ((index * 7) % (lastDay - 1)))}`;
      const time = `${two(9 + (index % 5))}:${two((index * 13) % 60)}`;
      pay(studentId, [invoiceId], amount, ways[index % ways.length]!, by(day, time));
    });
  };
  const own = (invoiceIds: string[], studentId: string) =>
    invoiceIds.filter((item) => invoice(item).studentId === studentId);

  const entry = (
    day: string,
    kind: 'income' | 'expense',
    code: string,
    amount: number,
    reference: string,
    party: string,
    from: string = codes.bank,
  ) => {
    const doing = by(day, '15:00');
    const document = nextDocument(data, kind === 'income' ? 'INC' : 'EXP', doing.at);
    const account = accountOf(data, code);
    const money = accountOf(data, from);
    const sides = kind === 'income' ? [money, account] : [account, money];
    const journal = post(data, {
      source: 'entry',
      sourceId: document.id,
      on: day,
      ...doing,
      narration: text(
        `${account.name.en}, ${party}, ${reference}`,
        `${account.name.bn}, ${party}, ${reference}`,
      ),
      lines: [debit(sides[0]!.id, taka(amount)), credit(sides[1]!.id, taka(amount))],
    });
    data.moneyEntries.push({
      ...document,
      kind,
      accountId: account.id,
      moneyAccountId: money.id,
      amountMinor: taka(amount),
      on: day,
      reference,
      party,
      note: '',
      journalId: journal.id,
      ...doing,
    });
  };

  const september = bill('tuition', '2026-09', '2026-09-01', '2026-09-10');
  collect('2026-09', september, 24, 23);
  pay(
    tahmid,
    own(september, tahmid),
    billedOn(own(september, tahmid)[0]!),
    'cash',
    by('2026-09-08'),
  );
  entry('2026-09-15', 'expense', '5100', 38_500, 'DESCO-0915', 'Invented power company');
  entry('2026-09-20', 'expense', '5120', 6_200, 'BILL-118', 'Invented paper shop', codes.cash);
  entry('2026-09-22', 'income', '4100', 15_000, 'HALL-07', 'Neighbourhood cultural club');

  const october = bill('tuition', '2026-10', '2026-10-01', '2026-10-10');
  collect('2026-10', october, 26, 9);
  pay(
    tahmid,
    own(october, tahmid),
    billedOn(own(october, tahmid)[0]!) - taka(800),
    'bkash',
    by('2026-10-09', '19:20'),
    { online: person('shirin') },
  );
  entry('2026-10-15', 'expense', '5100', 35_900, 'DESCO-1015', 'Invented power company');
  entry('2026-10-19', 'expense', '5110', 22_400, 'REP-041', 'Invented repair service');
  for (const provider of ['bkash', 'nagad', 'bank'] as const) {
    runSettlement(data, provider, by('2026-10-31', '16:00'));
  }

  const november = bill('tuition', '2026-11', '2026-11-01', '2026-11-10');
  const exams = bill('examination', null, '2026-11-02', '2026-11-25');
  collect('2026-11', november, 15, 3);
  collect('2026-11', exams, 14, 2);
  for (const list of [september, october, november]) {
    const [first] = own(list, child(1));
    if (first) pay(child(1), [first], billedOn(first), 'cash', by('2026-11-05', '11:30'));
  }
  entry('2026-11-12', 'expense', '5120', 9_750, 'BILL-163', 'Invented paper shop', codes.cash);
  entry('2026-11-14', 'expense', '5130', 12_000, 'SPORT-26', 'Annual sports day', codes.cash);

  // This morning at the desk, and what still waits for somebody.
  const open = (list: string[]) =>
    list.filter(
      (item) =>
        !data.payments.some((row) => row.parts.some((part) => part.invoiceId === item)) &&
        invoice(item).studentId !== tahmid &&
        invoice(item).studentId !== child(1),
    );
  const [one, two_, three, four, five] = open(november) as [string, string, string, string, string];
  const morning = (item: string, method: PaymentMethod, time: string, scenario?: MockScenario) =>
    pay(invoice(item).studentId, [item], billedOn(item), method, by('2026-11-17', time), {
      scenario,
    });
  const cash = morning(one, 'cash', '09:12');
  morning(two_, 'bkash', '09:31');
  if (four) {
    morning(three, 'nagad', '09:48', 'timeout');
    morning(four, 'bkash', '10:05', 'mismatch');
  }
  if (five) morning(five, 'bank', '10:21', 'failure');

  const [late] = data.providerTransactions.filter(
    (row) => row.provider === 'bank' && row.state === 'succeeded' && !row.settlementId,
  );
  if (late) late.late = true;
  const stranger: ProviderTransactionRow = {
    id: `${nextDocument(data, 'SIM', at('2026-11-16')).number}-NAGAD`,
    provider: 'nagad',
    paymentId: null,
    paymentReference: 'STU-00000',
    amountMinor: taka(1200),
    refundedMinor: 0,
    state: 'succeeded',
    at: at('2026-11-16', '20:14'),
    settlementId: null,
    late: false,
    closed: false,
  };
  data.providerTransactions.push(stranger);

  concession({
    studentId: tahmid,
    kind: 'discount',
    scope: 'invoice',
    status: 'requested',
    categoryId: null,
    yearId: null,
    invoiceId: own(november, tahmid)[0]!,
    amountMinor: taka(300),
    percent: null,
    reason: 'Two children of the family are at this school',
    requestedAt: at('2026-11-15', '12:10'),
    ...waiting,
  });
  concession({
    studentId: child(5),
    status: 'requested',
    percent: 25,
    reason: 'First in the class at the half-yearly examination',
    requestedAt: at('2026-11-16', '11:40'),
    ...waiting,
  });
  const refund = (row: Pick<RefundRow, 'paymentId' | 'amountMinor' | 'reason'>, more: object) => {
    const { id: rowId, number } = nextDocument(data, 'REF', at('2026-11-16'));
    data.refunds.push({
      id: rowId,
      version: 1,
      reference: number,
      status: 'requested',
      treatment: 'due_again',
      requestedById: office,
      requestedAt: at('2026-11-16', '13:05'),
      ...waiting,
      paidAt: null,
      paidById: null,
      parts: [],
      ...row,
      ...more,
    });
  };
  refund(
    { paymentId: cash.id, amountMinor: taka(200), reason: 'Too much was taken at the desk' },
    { requestedAt: at('2026-11-17', '09:40') },
  );
  const earlier = data.payments.find(
    (row) => row.method === 'cash' && row.confirmedAt?.startsWith('2026-10'),
  )!;
  refund(
    { paymentId: earlier.id, amountMinor: taka(500), reason: 'Paid twice, once at the bank' },
    {
      status: 'approved',
      treatment: 'written_off',
      decidedById: head,
      decidedAt: at('2026-11-16', '15:30'),
    },
  );
}
