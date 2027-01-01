/** The filters each list keeps in its address. The page and the server read the same ones. */
export const registerKeys = [
  'status',
  'categoryId',
  'department',
  'custody',
  'campusId',
  'roomId',
  'condition',
  'method',
  'verification',
  'sort',
] as const;
export const sourceKeys = ['state'] as const;
export const workKeys = ['status', 'kind'] as const;
export const checkKeys = ['status'] as const;
export const lineKeys = ['show'] as const;
export const disposalKeys = ['status'] as const;
export const historyKeys = ['kind', 'from', 'to'] as const;

/** A printed sheet holds as many as one answer of the API may hold. */
export const sheetSize = 100;
