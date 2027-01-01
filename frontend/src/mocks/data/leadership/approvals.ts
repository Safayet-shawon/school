import type {
  ApprovalCentreDetail,
  ApprovalCentreItem,
  ApprovalCentreKind,
  ApprovalDomain,
  ApprovalState,
  InventoryApproval,
  LocalizedText,
  Session,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { sumOf } from '@/platform/finance/money';
import { assetFor } from '../asset-views';
import { correctionDecisionRefusal, seesAll, wordsOf, type Refusal } from '../discipline';
import { adjustmentRefusal, approvalRefusal, approves, examOf, setupOf } from '../exam-marks';
import { decisionRefusal as resultRefusal, seesCorrection } from '../exam-results';
import { examBy } from '../examinations';
import { paymentBy } from '../finance';
import {
  approvalsFor,
  claimOf,
  estimateOf,
  quotationTotal,
  requisitionOf,
  supplierRef,
} from '../inventory-views';
import { orderTotal } from '../procurement';
import { actorName, plain } from '../names';
import { hubOf } from '../communications/notices';
import { approvalBar } from '../payroll';
import { auditChange, decisionRefusal as attendanceRefusal, registerName } from '../registers';
import { reachesCourse, sectionBy, sectionRef, subjectRef } from '../schedule';
import { staffBy, staffRef } from '../staff';
import { isParty } from '../staff-views';
import { studentName } from '../students';
import type { Dataset } from '../types';

/**
 * Everything that waits for a decision, read from the records of each area. Nothing is copied and
 * nothing can be decided here: a decision goes to the area's own address, which asks again who may
 * take it. So this list can be out of date for a moment, but never more powerful than the area.
 *
 * Question papers are left out on purpose. Nobody outside their review may learn of them.
 */
type Fact = ApprovalCentreDetail['facts'][number];
type Step = ApprovalCentreDetail['history'][number];
interface Entry {
  item: ApprovalCentreItem;
  /** Only worked out for the one request somebody opens. */
  facts: () => Fact[];
  history: () => Step[];
}

export const domainOf: Record<ApprovalCentreKind, ApprovalDomain> = {
  general: 'general',
  marks_register: 'examinations',
  mark_adjustment: 'examinations',
  result_correction: 'examinations',
  incident_correction: 'discipline',
  attendance_correction: 'attendance',
  requisition: 'procurement',
  quotation: 'procurement',
  order: 'procurement',
  supplier_invoice: 'procurement',
  purchase_return: 'procurement',
  stock_adjustment: 'procurement',
  payable_adjustment: 'finance',
  sale_return: 'finance',
  concession: 'finance',
  refund: 'finance',
  payroll: 'payroll',
  staff_leave: 'staff',
  staff_correction: 'staff',
  asset_disposal: 'assets',
  notice: 'notices',
};
export const approvalKinds = Object.keys(domainOf) as ApprovalCentreKind[];
export const approvalDomains = [...new Set(Object.values(domainOf))];
export const approvalStates: readonly ApprovalState[] = ['pending', 'approved', 'rejected'];

const text = (en: string, bn: string): LocalizedText => ({ en, bn });
const both = (...parts: LocalizedText[]): LocalizedText => ({
  en: parts.map((part) => part.en).join(', '),
  bn: parts.map((part) => part.bn).join(', '),
});
const fact = (en: string, bn: string, value: LocalizedText | string): Fact => ({
  label: text(en, bn),
  value: typeof value === 'string' ? plain(value) : value,
});
const beforeAfter = (before: LocalizedText | string, after: LocalizedText | string) => [
  fact('Before', 'আগে', before),
  fact('After', 'পরে', after),
];

/** The first code of a refusal. "role" means that it is for somebody else. */
const codeOf = (refusal: Refusal | null) =>
  refusal === null ? null : 'scope' in refusal ? 'role' : Object.values(refusal.fields)[0]!;

interface Decided {
  byId: string | null;
  at: string | null;
  note: string;
}
const undecided: Decided = { byId: null, at: null, note: '' };

interface Given {
  kind: ApprovalCentreKind;
  id: string;
  parentId?: string | null;
  version: number | null;
  reference: string;
  title: LocalizedText;
  byId: string;
  at: string;
  reason?: string;
  amountMinor?: number | null;
  state: ApprovalState;
  decided?: Decided;
  blocked?: string | null;
  onRecord?: boolean;
  facts?: () => Fact[];
  history?: () => Step[];
}

function entry(data: Dataset, given: Given): Entry {
  const { byId, at, state, decided = undecided, blocked = null } = given;
  const reason = given.reason ?? '';
  return {
    item: {
      kind: given.kind,
      domain: domainOf[given.kind],
      id: given.id,
      parentId: given.parentId ?? null,
      version: given.version,
      reference: given.reference,
      title: given.title,
      requestedBy: actorName(data, byId),
      requestedAt: at,
      reason,
      amountMinor: given.amountMinor ?? null,
      state,
      decidedBy: decided.byId ? actorName(data, decided.byId) : null,
      decidedAt: decided.at,
      note: decided.note,
      mayDecide: state === 'pending' && blocked === null,
      blocked: state === 'pending' ? blocked : null,
      onRecord: given.onRecord ?? false,
    },
    facts: given.facts ?? (() => []),
    history:
      given.history ??
      (() => [
        { at, by: actorName(data, byId), action: 'requested', note: reason },
        ...(decided.byId && decided.at
          ? [
              {
                at: decided.at,
                by: actorName(data, decided.byId),
                action: state,
                note: decided.note,
              },
            ]
          : []),
      ]),
  };
}

const steps = (
  data: Dataset,
  rows: readonly { at: string; byId: string; action: string; note: string }[],
): Step[] => rows.map(({ byId, ...row }) => ({ ...row, by: actorName(data, byId) }));

const own = (session: Session, byId: string) =>
  byId === session.user.id ? ('own_request' as const) : null;

interface AskedLike {
  requestedById: string;
  requestedAt: string;
  decidedById: string | null;
  decidedAt: string | null;
}
const answerOf = (row: AskedLike, note: string): Decided => ({
  byId: row.decidedById,
  at: row.decidedAt,
  note,
});

/* ---------------------------------------------------------------- General */

function general(data: Dataset, session: Session): Entry[] {
  if (!canEverywhere(session, 'approvals.view')) return [];
  return data.approvals.map((row) => {
    const log = data.audit.find(
      (item) => item.resource === 'approval' && item.resourceId === row.id,
    );
    return entry(data, {
      kind: 'general',
      id: row.id,
      version: null,
      reference: '',
      title: row.title,
      byId: row.requestedById,
      at: row.requestedAt,
      state: row.status === 'declined' ? 'rejected' : row.status,
      decided: {
        byId: row.decidedById ?? null,
        at: log?.at ?? null,
        note: row.reason ?? '',
      },
      blocked: canEverywhere(session, 'approvals.decide') ? null : 'role',
      facts: () => [fact('Details', 'বিস্তারিত', row.detail)],
    });
  });
}

/* ------------------------------------------------------------ Examinations */

const markWords = (mark: { status?: string; marks?: number | null } & object): LocalizedText => {
  const { marks, status } = mark as { marks?: number | null; status?: string };
  return plain(marks === null || marks === undefined ? (status ?? '—') : String(marks));
};

function examinations(data: Dataset, session: Session): Entry[] {
  const found: Entry[] = [];
  for (const row of data.marksRegisters) {
    if (!approves(data, session, row)) continue;
    const exam = examOf(data, row);
    const about = both(
      exam.config.name,
      sectionRef(data, row.sectionId).name,
      subjectRef(data, setupOf(data, row).subjectId).name,
    );
    const handedIn = row.submissions.at(-1);
    const returned = row.events.filter((item) => item.kind === 'marks_returned').at(-1);
    const state: ApprovalState | null =
      row.state === 'verified'
        ? 'pending'
        : row.state === 'approved'
          ? 'approved'
          : returned && (row.state === 'draft' || row.state === 'not_started')
            ? 'rejected'
            : null;
    if (handedIn && state) {
      const last = row.approvals.at(-1);
      found.push(
        entry(data, {
          kind: 'marks_register',
          id: row.id,
          version: row.version,
          reference: '',
          title: about,
          byId: handedIn.byId,
          at: handedIn.at,
          state,
          decided:
            state === 'approved' && last
              ? { byId: last.byId, at: last.at, note: '' }
              : state === 'rejected'
                ? { byId: returned!.byId, at: returned!.at, note: returned!.reason }
                : undecided,
          blocked: codeOf(approvalRefusal(data, session, row)),
          facts: () => [
            fact('Examination', 'পরীক্ষা', exam.config.name),
            fact('Students', 'শিক্ষার্থী', String(handedIn.entries.length)),
          ],
          history: () =>
            row.events.map(({ at, byId, kind, reason }) => ({
              at,
              by: actorName(data, byId),
              action: kind,
              note: reason,
            })),
        }),
      );
    }
    for (const item of row.adjustments) {
      found.push(
        entry(data, {
          kind: 'mark_adjustment',
          id: item.id,
          parentId: row.id,
          version: item.version,
          reference: '',
          title: about,
          byId: item.byId,
          at: item.at,
          reason: item.reason,
          state: item.status === 'proposed' ? 'pending' : item.status,
          decided: { byId: item.decidedById, at: item.decidedAt, note: item.note },
          blocked: codeOf(adjustmentRefusal(data, session, row, item)),
          facts: () => [
            fact('Student', 'শিক্ষার্থী', nameOfStudent(data, item.studentId)),
            ...beforeAfter(markWords(item.before), markWords(item.after)),
          ],
        }),
      );
    }
  }
  for (const row of data.resultCorrections) {
    const subject = examBy(data, row.examId)?.config.subjects.find(
      (item) => item.id === row.examSubjectId,
    );
    const decides =
      subject &&
      reachesCourse(
        session,
        'result_corrections.decide',
        sectionBy(data, row.sectionId),
        subject.subjectId,
      );
    if (!decides || !seesCorrection(data, session, row)) continue;
    const last = row.decisions.at(-1);
    found.push(
      entry(data, {
        kind: 'result_correction',
        id: row.id,
        version: row.version,
        reference: '',
        title: both(
          nameOfStudent(data, row.studentId),
          examBy(data, row.examId)!.config.name,
          subjectRef(data, subject.subjectId).name,
        ),
        byId: row.requestedById,
        at: row.requestedAt,
        reason: row.reason,
        state: row.status === 'requested' ? 'pending' : row.status,
        decided: last ? { byId: last.byId, at: last.at, note: last.note } : undecided,
        blocked: codeOf(resultRefusal(data, session, row)),
        facts: () => beforeAfter(markWords(row.before), markWords(row.after)),
        history: () => [
          ...steps(data, [
            { at: row.requestedAt, byId: row.requestedById, action: 'requested', note: row.reason },
            ...row.decisions.map(({ decision, ...item }) => ({ ...item, action: decision })),
          ]),
        ],
      }),
    );
  }
  return found;
}

const nameOfStudent = (data: Dataset, id: string): LocalizedText => {
  const student = data.students.find((row) => row.id === id);
  return student ? studentName(data, student) : plain('—');
};

/* ------------------------------------------------- Discipline, attendance */

const discipline = (data: Dataset, session: Session): Entry[] =>
  data.disciplineCases
    .filter((row) => seesAll(data, session, row))
    .flatMap((row) =>
      row.corrections.map((item) =>
        entry(data, {
          kind: 'incident_correction',
          id: item.id,
          parentId: row.id,
          version: row.version,
          reference: row.reference,
          title: both(nameOfStudent(data, row.studentId), sectionRef(data, row.sectionId).name),
          byId: item.requestedById,
          at: item.requestedAt,
          reason: item.reason,
          state: item.status === 'requested' ? 'pending' : item.status,
          decided: answerOf(item, item.note),
          blocked: codeOf(correctionDecisionRefusal(data, session, row, item)),
          facts: () => [
            fact('Words now', 'বর্তমান বিবরণ', wordsOf(row).description),
            ...beforeAfter(item.before.description, item.after.description),
          ],
        }),
      ),
    );

const attendance = (data: Dataset, session: Session): Entry[] =>
  data.corrections.flatMap((row) => {
    const refusal = attendanceRefusal(data, session, row);
    if (refusal === 'role') return [];
    const register = data.registers.find((item) => item.id === row.registerId)!;
    return [
      entry(data, {
        kind: 'attendance_correction',
        id: row.id,
        version: row.version,
        reference: '',
        title: registerName(data, register),
        byId: row.requestedById,
        at: row.requestedAt,
        reason: row.reason,
        state: row.status === 'requested' ? 'pending' : row.status,
        decided: answerOf(row, row.note),
        blocked: refusal,
        facts: () =>
          row.changes
            .map((change) => auditChange(data, change))
            .flatMap(({ before, after }) => beforeAfter(before, after)),
      }),
    ];
  });

/* ------------------------------------------- Purchasing, stock and store */

function purchasing(data: Dataset, session: Session): Entry[] {
  const { inventory } = data;
  const holds = {
    buy: canEverywhere(session, 'procurement.approve'),
    stock: canEverywhere(session, 'inventory.approve'),
    money: canEverywhere(session, 'finance.approve'),
    store: canEverywhere(session, 'store.authorize'),
  };
  // The area says itself what waits, and who may not be the one to decide.
  const waiting = new Map(
    approvalsFor(data, session).map((item) => [`${item.kind} ${item.id}`, item] as const),
  );
  const found: Entry[] = [];
  const add = (
    given: Omit<Given, 'blocked' | 'state' | 'kind'> & {
      kind: InventoryApproval['kind'];
      state: ApprovalState | null;
    },
  ) => {
    const item = waiting.get(`${given.kind} ${given.id}`);
    const state = item ? 'pending' : given.state;
    if (state === null) return;
    // Something that waits but is not on the area's list is not for this person.
    if (state === 'pending' && !item) return;
    found.push(entry(data, { ...given, state, blocked: item?.own ? 'own_request' : null }));
  };
  const settled = (status: string): ApprovalState | null =>
    status === 'approved' || status === 'sent'
      ? 'approved'
      : status === 'rejected'
        ? 'rejected'
        : null;
  type Logged = { at: string; byId: string; action: string; note: string };
  const lastOf = (rows: readonly Logged[], ...actions: string[]): Logged | undefined =>
    rows.filter(({ action }) => actions.includes(action)).at(-1);
  const supplier = (id: string) => supplierRef(data, id).name;

  if (holds.buy) {
    for (const row of inventory.requisitions) {
      const sent = lastOf(row.history, 'submitted');
      const answer = lastOf(row.history, 'approved', 'rejected');
      add({
        kind: 'requisition',
        id: row.id,
        version: row.version,
        reference: row.number,
        title: plain(row.purpose),
        byId: row.requestedById,
        at: (sent ?? { at: row.createdAt }).at,
        amountMinor: estimateOf(row),
        state: settled(row.status),
        decided: answer ?? undecided,
        facts: () => [
          fact('Needed by', 'যে তারিখে দরকার', row.neededOn),
          fact('Lines', 'পণ্যের সারি', String(row.lines.length)),
        ],
        history: () => steps(data, row.history),
      });
    }
    for (const row of inventory.quotationRequests) {
      const { selection } = row;
      const chosen = row.quotations.find((item) => item.id === selection?.quotationId);
      if (!selection || !chosen) continue;
      add({
        kind: 'quotation',
        id: row.id,
        version: row.version,
        reference: row.number,
        title: supplier(chosen.supplierId),
        byId: selection.byId,
        at: selection.at,
        reason: selection.justification,
        amountMinor: quotationTotal(requisitionOf(data, row.requisitionId), chosen),
        state:
          row.status === 'approved'
            ? 'approved'
            : row.status === 'open' && selection.decidedAt
              ? 'rejected'
              : null,
        decided: {
          byId: selection.decidedById,
          at: selection.decidedAt,
          note: selection.decisionNote,
        },
        facts: () => [fact('Quotations to compare', 'তুলনার দরপত্র', String(row.quotations.length))],
      });
    }
    for (const row of inventory.orders) {
      const sent = lastOf(row.history, 'submitted');
      add({
        kind: 'order',
        id: row.id,
        version: row.version,
        reference: row.number,
        title: supplier(row.supplierId),
        byId: row.createdById,
        at: (sent ?? { at: row.createdAt }).at,
        reason: row.note,
        amountMinor: orderTotal(row),
        state: settled(row.status),
        decided: lastOf(row.history, 'approved', 'rejected') ?? undecided,
        facts: () => [fact('Expected on', 'আসার তারিখ', row.expectedOn)],
        history: () => steps(data, row.history),
      });
    }
    for (const row of inventory.invoices) {
      add({
        kind: 'supplier_invoice',
        id: row.id,
        version: row.version,
        reference: row.number,
        title: supplier(row.supplierId),
        byId: row.recordedById,
        at: row.recordedAt,
        amountMinor: claimOf(row),
        state: settled(row.decision),
        decided: answerOf({ ...row, requestedById: '', requestedAt: '' }, row.decisionNote),
        // Each line is accepted or cut on its own, beside what was ordered and received.
        onRecord: true,
        facts: () => [fact('Due on', 'পরিশোধের শেষ তারিখ', row.dueOn)],
      });
    }
  }
  const asked = (
    kind: InventoryApproval['kind'],
    row:
      | (typeof inventory.purchaseReturns)[number]
      | Omit<(typeof inventory.adjustments)[number], 'kind'>,
    more: { parentId?: string; amountMinor?: number } = {},
  ) =>
    add({
      kind,
      id: row.id,
      version: row.version,
      reference: row.number,
      title: plain(row.reason),
      byId: row.requestedById,
      at: row.requestedAt,
      reason: row.reason,
      state: settled(row.status),
      decided: answerOf(row, row.decisionNote),
      ...more,
    });
  if (holds.buy) for (const row of inventory.purchaseReturns) asked('purchase_return', row);
  if (holds.stock) for (const row of inventory.adjustments) asked('stock_adjustment', row);
  if (holds.money) {
    for (const row of inventory.payableAdjustments) {
      const { invoiceId, amountMinor } = row;
      asked(
        'payable_adjustment',
        { ...row, lines: [], locationId: '' },
        { parentId: invoiceId, amountMinor },
      );
    }
  }
  if (holds.store) {
    for (const row of inventory.saleReturns) {
      const amountMinor = sumOf(row.lines, (line) => line.amountMinor);
      asked(
        'sale_return',
        { ...row, lines: [], locationId: '' },
        { parentId: row.saleId, amountMinor },
      );
    }
  }
  return found;
}

/* ------------------------------------------------------- Finance, payroll */

function finance(data: Dataset, session: Session): Entry[] {
  if (!canEverywhere(session, 'finance.approve')) return [];
  return [
    ...data.concessions.map((row) =>
      entry(data, {
        kind: 'concession',
        id: row.id,
        version: row.version,
        reference: row.reference,
        title: nameOfStudent(data, row.studentId),
        byId: row.requestedById,
        at: row.requestedAt,
        reason: row.reason,
        amountMinor: row.amountMinor,
        state:
          row.status === 'requested'
            ? 'pending'
            : row.status === 'rejected'
              ? 'rejected'
              : 'approved',
        decided: answerOf(row, row.decisionNote),
        blocked: own(session, row.requestedById),
        facts: () => (row.percent === null ? [] : [fact('Percent', 'শতকরা', `${row.percent}%`)]),
      }),
    ),
    ...data.refunds.map((row) =>
      entry(data, {
        kind: 'refund',
        id: row.id,
        version: row.version,
        reference: row.reference,
        title: nameOfStudent(data, paymentBy(data, row.paymentId)!.studentId),
        byId: row.requestedById,
        at: row.requestedAt,
        reason: row.reason,
        amountMinor: row.amountMinor,
        state:
          row.status === 'requested'
            ? 'pending'
            : row.status === 'rejected'
              ? 'rejected'
              : 'approved',
        decided: answerOf(row, row.decisionNote),
        blocked: own(session, row.requestedById),
      }),
    ),
  ];
}

const payrollStates: Partial<Record<string, ApprovalState>> = {
  submitted: 'pending',
  approved: 'approved',
  published: 'approved',
  returned: 'rejected',
};

function payroll(data: Dataset, session: Session): Entry[] {
  if (!canEverywhere(session, 'payroll.approve')) return [];
  return data.payrollRuns.flatMap((run) => {
    const state = payrollStates[run.status];
    if (!state) return [];
    const sent = run.history.filter(({ action }) => action === 'submitted').at(-1);
    const answer = run.history
      .filter(({ action }) => ['approved', 'rejected', 'returned'].includes(action))
      .at(-1);
    return [
      entry(data, {
        kind: 'payroll',
        id: run.id,
        version: run.version,
        reference: run.reference,
        title: text(`Payroll for ${run.month}`, `${run.month} মাসের বেতন`),
        byId: sent?.byId ?? run.preparedById,
        at: sent?.at ?? run.preparedAt,
        state,
        decided: state === 'pending' ? undecided : (answer ?? undecided),
        blocked: approvalBar(data, session, run),
        facts: () => [fact('People', 'কর্মী', String(run.lines.length))],
        history: () => steps(data, run.history),
      }),
    ];
  });
}

/* ---------------------------------------------- Staff, assets and notices */

function staff(data: Dataset, session: Session): Entry[] {
  const person = (memberId: string) => staffRef(data, staffBy(data, memberId)!).name;
  const leave = !canEverywhere(session, 'staff_leave.decide')
    ? []
    : data.staffLeaves.map((row) => ({
        row,
        kind: 'staff_leave' as const,
        facts: () => [
          fact('From', 'শুরু', row.from),
          fact('To', 'শেষ', row.to),
          fact('Working days', 'কর্মদিবস', String(row.days)),
        ],
      }));
  const corrections = !canEverywhere(session, 'staff_attendance.decide')
    ? []
    : data.staffCorrections.map((row) => ({
        row,
        kind: 'staff_correction' as const,
        facts: () => [fact('Day', 'দিন', row.date)],
      }));
  return [...leave, ...corrections].flatMap(({ row, kind, facts }) =>
    row.status === 'pending' || row.status === 'approved' || row.status === 'rejected'
      ? [
          entry(data, {
            kind,
            id: row.id,
            version: row.version,
            reference: '',
            title: person(row.memberId),
            byId: row.requestedById,
            at: row.requestedAt,
            reason: row.reason,
            state: row.status,
            decided: answerOf(row, row.decisionNote),
            blocked: isParty(data, session, row) ? 'own_request' : null,
            facts,
          }),
        ]
      : [],
  );
}

const disposalStates: Partial<Record<string, ApprovalState>> = {
  requested: 'pending',
  approved: 'approved',
  completed: 'approved',
  rejected: 'rejected',
};

const assets = (data: Dataset, session: Session): Entry[] =>
  data.assets.disposals.flatMap((row) => {
    const asset = assetFor(data, session, row.assetId, 'assets.approve_disposal');
    const state = disposalStates[row.status];
    return asset && state
      ? [
          entry(data, {
            kind: 'asset_disposal',
            id: row.id,
            parentId: row.assetId,
            version: row.version,
            reference: row.number,
            title: both(plain(asset.tag), asset.name),
            byId: row.requestedById,
            at: row.requestedAt,
            reason: row.reason,
            state,
            decided: answerOf(row, row.decisionNote),
            blocked: own(session, row.requestedById),
          }),
        ]
      : [];
  });

function notices(data: Dataset, session: Session): Entry[] {
  if (!canEverywhere(session, 'notices.publish')) return [];
  return data.notices.flatMap((row) => {
    const hub = hubOf(row);
    const asked = hub.history.filter(({ step }) => step === 'submit').at(-1);
    if (!asked) return [];
    const answer = hub.history
      .filter(({ step, at }) => (step === 'approve' || step === 'return') && at >= asked.at)
      .at(-1);
    const state: ApprovalState | null =
      hub.stage === 'in_review'
        ? 'pending'
        : answer
          ? answer.step === 'approve'
            ? 'approved'
            : 'rejected'
          : null;
    return state
      ? [
          entry(data, {
            kind: 'notice',
            id: row.id,
            version: hub.version,
            reference: '',
            title: row.title,
            byId: asked.byId,
            at: asked.at,
            state,
            decided: state === 'pending' ? undecided : (answer ?? undecided),
            blocked: own(session, asked.byId),
            facts: () => [
              fact('Message', 'বার্তা', row.body),
              fact('Publish on', 'প্রকাশের তারিখ', row.publishedOn),
            ],
            history: () =>
              steps(
                data,
                hub.history.map(({ step, ...item }) => ({ ...item, action: step })),
              ),
          }),
        ]
      : [];
  });
}

/* ------------------------------------------------------------------- Lists */

const sources: Record<ApprovalDomain, (data: Dataset, session: Session) => Entry[]> = {
  general,
  examinations,
  discipline,
  attendance,
  // One function reads the stock book, so its entries are sorted into their areas afterwards.
  procurement: (data, session) => purchasing(data, session),
  finance,
  payroll,
  staff,
  assets,
  notices,
};

const all = (data: Dataset, session: Session) =>
  Object.values(sources).flatMap((read) => read(data, session));

/** What waits comes first and the oldest of it on top. What is decided starts with the newest. */
export function approvalItems(
  data: Dataset,
  session: Session,
  state: ApprovalState | null = null,
): ApprovalCentreItem[] {
  const when = (item: ApprovalCentreItem) => item.decidedAt ?? item.requestedAt;
  return all(data, session)
    .map(({ item }) => item)
    .filter((item) => !state || item.state === state)
    .sort(
      (a, b) =>
        Number(b.state === 'pending') - Number(a.state === 'pending') ||
        (a.state === 'pending'
          ? Date.parse(a.requestedAt) - Date.parse(b.requestedAt)
          : Date.parse(when(b)) - Date.parse(when(a))) ||
        a.id.localeCompare(b.id),
    );
}

export function approvalDetail(
  data: Dataset,
  session: Session,
  kind: string,
  id: string,
): ApprovalCentreDetail | null {
  const domain = domainOf[kind as ApprovalCentreKind];
  if (!Object.hasOwn(domainOf, kind)) return null;
  const read =
    kind === 'sale_return' || kind === 'payable_adjustment' ? purchasing : sources[domain];
  const found = read(data, session).find(({ item }) => item.kind === kind && item.id === id);
  return found ? { item: found.item, facts: found.facts(), history: found.history() } : null;
}
