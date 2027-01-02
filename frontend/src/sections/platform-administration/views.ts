/** The filters each list keeps in its address. The page and the server read the same ones. */
export const overviewKeys = ['months', 'state', 'planId'] as const;
export const tenantKeys = ['state', 'planId', 'subscription', 'sort'] as const;
export const requestKeys = ['status', 'kind'] as const;
export const subscriptionKeys = ['status', 'planId', 'usage', 'renewal'] as const;
export const invoiceKeys = ['status', 'currency'] as const;
export const ticketKeys = ['status', 'priority', 'assignee'] as const;
export const auditKeys = ['resource', 'operatorId', 'tenantId', 'from', 'to'] as const;

type Read = (key: string) => string | null | undefined;

/** The overview has no pages and no search, so only its filters are sent. */
export const overviewQuery = (read: Read) =>
  Object.fromEntries(
    overviewKeys.flatMap((key) => {
      const value = read(key);
      return value ? [[key, value]] : [];
    }),
  );
