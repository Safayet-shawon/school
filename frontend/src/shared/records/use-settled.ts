'use client';

import { useEffect, useState } from 'react';

/** The value once someone stops typing, so a search does not ask for every letter. */
export function useSettled<T>(value: T, afterMs = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), afterMs);
    return () => clearTimeout(timer);
  }, [value, afterMs]);
  return settled;
}
