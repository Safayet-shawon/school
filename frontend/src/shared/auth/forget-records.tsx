'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

/**
 * Stands on the pages of somebody who is signed out. The records the last person looked at leave
 * the memory of the browser, and not only when the next person signs in.
 */
export function ForgetRecords() {
  const client = useQueryClient();
  useEffect(() => {
    // Only what no part of the page uses any more, so this page keeps its own.
    client.removeQueries({ type: 'inactive' });
    client.getMutationCache().clear();
  }, [client]);
  return null;
}
