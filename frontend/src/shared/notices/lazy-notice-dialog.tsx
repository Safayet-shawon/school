'use client';

import { whenOpened } from '@/design-system/lib/when-opened';

export const NoticeDialog = whenOpened(() =>
  import('./notice-dialog').then((module) => module.NoticeDialog),
);

export const PreferencesDialog = whenOpened(() =>
  import('./preferences-dialog').then((module) => module.PreferencesDialog),
);
