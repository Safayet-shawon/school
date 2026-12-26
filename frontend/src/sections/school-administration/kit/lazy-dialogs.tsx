'use client';

import { whenOpened } from '@/design-system/lib/when-opened';

export const RecordDialog = whenOpened(() =>
  import('./record-dialog').then((module) => module.RecordDialog),
);
