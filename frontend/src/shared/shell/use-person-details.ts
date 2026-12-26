'use client';

import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';

/** The title and ID a person has here: their membership's, or their Zerosoft26 staff record's. */
export function usePersonDetails() {
  const { membership, platform } = useWorkspace().session;
  const title = membership?.title ?? platform?.title;
  const localized = useLocalized();
  return {
    title: title ? localized(title) : '',
    id: membership?.institutionalId ?? platform?.staffId ?? '',
  };
}
