import { approvalsService } from '@/api/services/approvals';
import { assetsService } from '@/api/services/assets';
import { communicationsService } from '@/api/services/communications';
import { disciplineService } from '@/api/services/discipline';
import { examinationService } from '@/api/services/examinations';
import { financeService } from '@/api/services/finance';
import { procurementService, stockService, storeService } from '@/api/services/inventory';
import { payrollService, staffService } from '@/api/services/staff';
import { attendanceService } from '@/api/services/teaching';
import type { ApprovalCentreItem } from '@/api/types';

/**
 * Sends a decision to the area that owns the request. There is no address of its own for the
 * approval centre, so every rule, conflict and history entry of the area applies as it is.
 */
export function decide(
  item: Pick<ApprovalCentreItem, 'kind' | 'id' | 'parentId' | 'version'>,
  approves: boolean,
  note: string,
  submissionKey: string,
): Promise<unknown> {
  const { kind, id } = item;
  const version = item.version ?? 0;
  const parentId = item.parentId ?? '';
  const command = { version, submissionKey };
  const decision = {
    ...command,
    decision: approves ? ('approved' as const) : ('rejected' as const),
    note,
  };
  switch (kind) {
    case 'general':
      return approvalsService.decide(id, {
        decision: approves ? 'approved' : 'declined',
        ...(note ? { reason: note } : {}),
      });
    case 'marks_register':
      return approves
        ? examinationService.approveMarks(id, { ...command, note })
        : examinationService.returnMarks(id, { ...command, reason: note });
    case 'mark_adjustment':
      return examinationService.decideMark(parentId, id, decision);
    case 'result_correction':
      return examinationService.decideCorrection(id, decision);
    case 'incident_correction':
      return disciplineService.decideCorrection(parentId, id, decision);
    case 'attendance_correction':
      return attendanceService.decide(id, { version, decision: decision.decision, note });
    case 'requisition':
      return procurementService.decideRequisition(id, decision);
    case 'quotation':
      return procurementService.decideQuotation(id, decision);
    case 'order':
      return procurementService.decideOrder(id, decision);
    case 'purchase_return':
      return procurementService.decideReturn(id, decision);
    case 'payable_adjustment':
      return procurementService.decidePayable(id, decision);
    case 'stock_adjustment':
      return stockService.decideAdjustment(id, decision);
    case 'sale_return':
      return storeService.decideReturn(id, decision);
    case 'concession':
      return financeService.decideConcession(id, decision);
    case 'refund':
      return financeService.decideRefund(id, decision);
    case 'payroll':
      return payrollService.decide(id, {
        ...command,
        decision: approves ? 'approved' : 'returned',
        note,
      });
    case 'staff_leave':
      return staffService.decideLeave(id, decision);
    case 'staff_correction':
      return staffService.decideCorrection(id, decision);
    case 'asset_disposal':
      return assetsService.decideDisposal(id, decision);
    case 'notice':
      return communicationsService.step(id, {
        ...command,
        step: approves ? 'approve' : 'return',
        note,
      });
    case 'supplier_invoice':
      // Its lines are accepted one by one, so it is only ever decided on its own page.
      return Promise.reject(new Error('Decided on its own page'));
  }
}
