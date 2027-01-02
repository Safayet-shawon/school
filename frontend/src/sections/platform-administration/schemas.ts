import * as z from 'zod/mini';
import { parseTaka } from '@/platform/finance/money';
import { text } from '@/shared/forms/schemas';

/** Blocks for the forms of the control plane. The codes are the ones the API answers with. */
export const reasonText = () => text(500);
export const colour = () => z.string().check(z.regex(/^#[0-9A-Fa-f]{6}$/, 'malformed'));
export const themeShape = () =>
  z.object({ primary: colour(), signature: colour(), secondary: colour(), sun: colour() });

const fits = (value: string, least: number) => {
  const minor = parseTaka(value);
  return minor !== null && minor >= least;
};
/** An amount as somebody types it. It is read digit by digit and never calculated with. */
export const amount = (least = 1) =>
  z.string().check(
    z.minLength(1, 'required'),
    z.refine((value) => value.trim() === '' || fits(value, least), 'number'),
  );
export const maybeAmount = () =>
  z.string().check(z.refine((value) => value.trim() === '' || fits(value, 1), 'number'));
export const minorOf = (value: string) => (value.trim() ? parseTaka(value) : null);

const most = 10_000_000;
const units = /^\d{1,8}$/;
const unitsFit = (value: string) => units.test(value.trim()) && Number(value) <= most;
export const unitText = () =>
  z.string().check(
    z.minLength(1, 'required'),
    z.refine((value) => value.trim() === '' || unitsFit(value), 'number'),
  );
/** Empty means that there is no limit. */
export const maybeUnits = () =>
  z.string().check(z.refine((value) => value.trim() === '' || unitsFit(value), 'number'));
export const unitsOf = (value: string) => (value.trim() ? Number(value) : null);

export const allowanceShape = () =>
  z.object({
    aiIncluded: unitText(),
    aiLimit: maybeUnits(),
    smsIncluded: unitText(),
    smsLimit: maybeUnits(),
  });
