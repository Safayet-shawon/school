'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { settingsService } from '@/api/services/administration';
import type { InstitutionSettings } from '@/api/types';
import { useRouter } from '@/i18n/navigation';
import { useQueryKeys } from '@/platform/workspace-context';

export function useSettings() {
  const keys = useQueryKeys();
  return useQuery({
    queryKey: keys.admin.settings,
    queryFn: ({ signal }) => settingsService.get(signal),
  });
}

/** Saves one part of the settings, then draws the shell again with the new name or colours. */
export function useSaveSettings<T>(save: (body: T) => Promise<InstitutionSettings>) {
  const client = useQueryClient();
  const keys = useQueryKeys();
  const router = useRouter();
  return useMutation({
    mutationFn: save,
    onSuccess: async (settings) => {
      client.setQueryData(keys.admin.settings, settings);
      router.refresh();
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.admin.all }),
        client.invalidateQueries({ queryKey: keys.dashboard.activity }),
      ]);
    },
  });
}
