import type { LocalizedText } from '@/api/types';

/** What the account pickers need. The list comes from the saved records, so a new person appears in it. */
export interface DemoAccount {
  userId: string;
  signInId: string;
  name: LocalizedText;
  title: LocalizedText;
  home: string;
}
