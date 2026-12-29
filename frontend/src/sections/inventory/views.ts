/** The filters each list keeps in its address. The page and the server read the same ones. */
export const itemKeys = ['categoryId', 'locationId', 'kind', 'level', 'status'] as const;
export const movementKeys = ['itemId', 'locationId', 'kind', 'from', 'to'] as const;
export const requisitionKeys = ['status', 'department'] as const;
export const statusKeys = ['status'] as const;
export const partnerKeys = ['status', 'supplierId'] as const;
export const deliveryKeys = ['orderId'] as const;
export const saleKeys = ['status', 'method', 'from', 'to'] as const;
export const issueKeys = ['department'] as const;
