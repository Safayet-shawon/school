import type { ApprovalQuery } from '@/api/services/approvals';

/** The approvals the card asks for. The server prepares exactly the same list. */
export const firstApprovals: ApprovalQuery = { status: 'pending', page: 1, pageSize: 4 };
