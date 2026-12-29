import type { JournalLineInput, LedgerSource } from '@/api/types';

/**
 * The one door later phases use to write to the ledger. Phase 09 pays suppliers and Phase 10
 * pays salaries. Both keep their own records and hand over a finished, balanced posting. They
 * never write a journal row themselves, and this module never reads theirs.
 *
 * The pair of `source` and `sourceId` names the posting. Handing the same pair over twice gives
 * back the first journal entry and writes nothing.
 */
export interface LedgerPosting {
  source: Extract<
    LedgerSource,
    | 'supplier_payment'
    | 'payroll'
    // Phase 09: goods, what is owed for them, and the school store.
    | 'supplier_invoice'
    | 'supplier_adjustment'
    | 'purchase_return'
    | 'stock_opening'
    | 'stock_issue'
    | 'stock_adjustment'
    | 'store_sale'
    | 'store_return'
  >;
  sourceId: string;
  /** The day it counts for, not later than today. */
  on: string;
  narration: { en: string; bn: string };
  lines: JournalLineInput[];
}

/** Accounts that are kept ready for them. The codes are the same at every school. */
export const boundaryAccounts = {
  suppliersPayable: '2000',
  salariesPayable: '2010',
  // Phase 09.
  inventory: '1200',
  storeSales: '4200',
  goodsSold: '5200',
  stockAdjustments: '5210',
  suppliesUsed: '5220',
  // Phase 10.
  /** What was kept back from salaries for others, until the school hands it on. */
  payrollDeductionsPayable: '2020',
  salaryExpense: '5300',
} as const;
