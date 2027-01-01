'use client';

import { useWatch } from 'react-hook-form';
import { Letters } from './letters';

/**
 * Counts the letters of a field of a form. Only the count is drawn again while somebody types.
 * It stands apart from `Letters`, so a page that only asks for a reason loads no form library.
 */
export function FieldLetters({ name, most }: { name: string; most: number }) {
  const value: unknown = useWatch({ name });
  return <Letters text={typeof value === 'string' ? value : ''} most={most} />;
}
