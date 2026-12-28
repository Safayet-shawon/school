import type {
  ExceptionKind,
  MockScenario,
  PaymentProvider,
  ProviderCallback,
  ProviderCallbackAnswer,
  SettlementLine,
} from '@/api/types';
import { sumOf } from '@/platform/finance/money';
import { confirmPayment, failPayment, isHeld, paymentBy, refundedOf, type Doing } from './finance';
import type {
  ExceptionRow,
  PaymentRow,
  ProviderTransactionRow,
  SettlementRow,
} from './finance-types';
import { accountOf, codes, credit, debit, moneyAccountOf, nextDocument, post } from './ledger';
import type { Dataset } from './types';

/**
 * Invented payment providers. No address, no key and no account of a real one is here or
 * anywhere else in this repository, and no money moves. They keep records of their own, the way
 * a real one would, and the school believes only what it finds there.
 */

export const transactionOf = (data: Dataset, payment: PaymentRow) =>
  data.providerTransactions.find((row) => row.id === payment.transactionId);

/** Another amount than was asked for, still above zero. */
const other = (amount: number) => (amount > 1000 ? amount - 1000 : amount + 1000);

const report = (row: ProviderTransactionRow, eventId: string): ProviderCallback => ({
  eventId,
  transactionId: row.id,
  paymentReference: row.paymentReference,
  status: row.state,
  amountMinor: row.amountMinor,
});

/** Opens a transaction with the provider and returns what it would report, in order. */
export function handOver(
  data: Dataset,
  payment: PaymentRow,
  scenario: MockScenario,
  at: string,
): ProviderCallback[] {
  const provider = payment.method as PaymentProvider;
  const { number } = nextDocument(data, 'SIM', at);
  const row: ProviderTransactionRow = {
    id: `${number}-${provider.toUpperCase()}`,
    provider,
    paymentId: payment.id,
    paymentReference: payment.reference,
    amountMinor: scenario === 'mismatch' ? other(payment.amountMinor) : payment.amountMinor,
    refundedMinor: 0,
    state: scenario === 'failure' ? 'failed' : 'succeeded',
    at,
    settlementId: null,
    late: false,
    closed: false,
  };
  data.providerTransactions.push(row);
  payment.status = 'pending';
  payment.transactionId = row.id;
  payment.version += 1;
  payment.events.push({ at, kind: 'submitted' });
  if (scenario === 'timeout') {
    payment.events.push({ at, kind: 'no_answer' });
    openException(data, 'missing_confirmation', { row, payment, at });
    return [];
  }
  const first = report(row, `evt-${row.id}-1`);
  return scenario === 'duplicate' ? [first, report(row, `evt-${row.id}-2`)] : [first];
}

/** Puts a transaction in the queue of things to look at. The same matter is there only once. */
export function openException(
  data: Dataset,
  kind: ExceptionKind,
  { row, payment, at }: { row: ProviderTransactionRow; payment?: PaymentRow; at: string },
) {
  if (data.financeExceptions.some((item) => item.kind === kind && item.transactionId === row.id)) {
    return;
  }
  data.financeExceptions.push({
    id: nextDocument(data, 'EXC', at).id,
    version: 1,
    kind,
    provider: row.provider,
    transactionId: row.id,
    paymentId: payment?.id ?? null,
    expectedMinor: payment?.amountMinor ?? null,
    receivedMinor: kind === 'missing_settlement' ? null : row.amountMinor,
    openedAt: at,
    action: null,
    note: '',
    resolvedAt: null,
    resolvedById: null,
  });
}

/** Ends an open question about a payment, because its answer came after all. */
function settleQuestion(data: Dataset, payment: PaymentRow, { at, byId }: Doing) {
  const row = data.financeExceptions.find(
    (item) =>
      item.kind === 'missing_confirmation' && item.paymentId === payment.id && !item.resolvedAt,
  );
  if (row) resolve(row, 'confirm_payment', '', { at, byId });
}

export function resolve(
  row: ExceptionRow,
  action: NonNullable<ExceptionRow['action']>,
  note: string,
  { at, byId }: Doing,
) {
  Object.assign(row, {
    action,
    note: note.trim(),
    resolvedAt: at,
    resolvedById: byId,
    version: row.version + 1,
  });
}

/**
 * Takes in what claims to be a report of a provider. The claim is compared with the provider's
 * own record first; null means that it does not hold, and then nothing at all may change.
 */
export function receive(
  data: Dataset,
  provider: string,
  claim: ProviderCallback,
  doing: Doing,
): ProviderCallbackAnswer['outcome'] | null {
  const row = data.providerTransactions.find((item) => item.id === claim.transactionId);
  const payment = row?.paymentId ? paymentBy(data, row.paymentId) : undefined;
  if (
    !row ||
    !payment ||
    row.provider !== provider ||
    row.paymentReference !== claim.paymentReference ||
    row.state !== claim.status ||
    row.amountMinor !== claim.amountMinor
  ) {
    return null;
  }
  if (data.providerEvents.includes(claim.eventId)) return 'already_processed';
  data.providerEvents.push(claim.eventId);
  if (!isHeld(payment)) {
    if (row.state === 'succeeded') {
      openException(data, 'duplicate_confirmation', { row, payment, at: doing.at });
      payment.events.push({ at: doing.at, kind: 'duplicate_ignored' });
      payment.version += 1;
    }
    return 'already_processed';
  }
  if (row.state === 'failed') {
    failPayment(payment, 'declined', doing.at);
    return 'failed';
  }
  if (row.amountMinor !== payment.amountMinor) {
    openException(data, 'amount_mismatch', { row, payment, at: doing.at });
    if (payment.events.at(-1)!.kind !== 'amount_held') {
      payment.events.push({ at: doing.at, kind: 'amount_held' });
      payment.version += 1;
    }
    return 'held';
  }
  confirmPayment(data, payment, doing);
  settleQuestion(data, payment, doing);
  return 'confirmed';
}

/** Asks the provider about a payment without an answer. Asking again changes nothing more. */
export function askProvider(data: Dataset, payment: PaymentRow, doing: Doing) {
  const row = transactionOf(data, payment);
  return row ? receive(data, row.provider, report(row, `ask-${row.id}`), doing) : null;
}

/**
 * Compares the provider's statement with the payments of the school. What fits goes from the
 * account of the provider to the bank. What does not fit moves no money and joins the queue.
 */
export function runSettlement(data: Dataset, provider: PaymentProvider, doing: Doing) {
  const waiting = data.providerTransactions.filter(
    (row) =>
      row.provider === provider && row.state === 'succeeded' && !row.settlementId && !row.closed,
  );
  const listed = waiting.filter((row) => !row.late && row.amountMinor > row.refundedMinor);
  const late = waiting.filter((row) => row.late);
  if (listed.length + late.length === 0) return null;
  const { id, number } = nextDocument(data, 'SET', doing.at);
  const matched: ProviderTransactionRow[] = [];
  const lines = listed.map((row): SettlementLine => {
    const payment = row.paymentId ? paymentBy(data, row.paymentId) : undefined;
    const amountMinor = row.amountMinor - row.refundedMinor;
    const line = {
      transactionId: row.id,
      paymentReference: payment?.reference ?? null,
      expectedMinor: payment ? payment.amountMinor - refundedOf(data, payment.id) : null,
      amountMinor,
    };
    if (!payment) {
      openException(data, 'unknown_transaction', { row, at: doing.at });
      return { ...line, result: 'unknown' };
    }
    if (payment.transactionId !== row.id) {
      openException(data, 'duplicate_confirmation', { row, payment, at: doing.at });
      return { ...line, result: 'duplicate' };
    }
    if (line.expectedMinor !== amountMinor) {
      openException(data, 'amount_mismatch', { row, payment, at: doing.at });
      return { ...line, result: 'mismatched' };
    }
    if (payment.status !== 'confirmed') {
      openException(data, 'missing_confirmation', { row, payment, at: doing.at });
      return { ...line, result: 'unconfirmed' };
    }
    matched.push(row);
    return { ...line, result: 'matched' };
  });
  for (const row of late) {
    openException(data, 'missing_settlement', {
      row,
      payment: row.paymentId ? paymentBy(data, row.paymentId) : undefined,
      at: doing.at,
    });
  }
  for (const row of matched) row.settlementId = id;
  const total = sumOf(matched, (row) => row.amountMinor - row.refundedMinor);
  const journal =
    total > 0
      ? post(data, {
          source: 'settlement',
          sourceId: id,
          on: doing.at.slice(0, 10),
          ...doing,
          narration: { en: `Settlement ${number}`, bn: `নিষ্পত্তি ${number}` },
          lines: [
            debit(accountOf(data, codes.bank).id, total),
            credit(moneyAccountOf(data, provider).id, total),
          ],
        })
      : null;
  const settlement: SettlementRow = {
    id,
    number,
    provider,
    at: doing.at,
    byId: doing.byId,
    lines,
    missing: late.length,
    journalId: journal?.id ?? null,
  };
  data.settlements.push(settlement);
  return settlement;
}
