import { limits } from '@/shared/academic-planning/limits';
import { isCalendarDay } from '@/shared/calendar-day';
import { isTime } from '@/shared/school-time';
import { fieldsProblem } from '../http';
import type { Fields } from './academics';

/**
 * Compares a request with what the contract allows, before anything is trimmed, sorted or saved.
 * A value that is too long, of the wrong kind or missing is named with its place, for example
 * `days.0.periods.3.name`. Nothing is repaired: whoever sent it has to learn about it.
 */
export type Check = (value: unknown, at: string, fields: Fields) => void;

const isEmpty = (value: unknown) => value === undefined || value === null || value === '';

const whenGood =
  (isGood: (value: unknown) => boolean): Check =>
  (value, at, fields) => {
    if (!isGood(value)) fields[at] = isEmpty(value) ? 'required' : 'malformed';
  };

/** An ID of a record. Whether the record exists is decided later, and by whoever may see it. */
export const id = whenGood((value) => typeof value === 'string' && value !== '');
export const version = whenGood(Number.isInteger);
/** Any number. JSON can say 1e999, which would be read as infinity. */
export const number = whenGood(Number.isFinite);
export const flag = whenGood((value) => typeof value === 'boolean');
export const day = whenGood(isCalendarDay);
export const time = whenGood(isTime);
export const oneOf = (values: readonly string[]) =>
  whenGood((value) => values.includes(value as string));
export const weekday = whenGood(
  (value) => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 6,
);

export const whole =
  (low: number, high: number): Check =>
  (value, at, fields) => {
    const inside = Number.isInteger(value) && (value as number) >= low && (value as number) <= high;
    if (!inside) fields[at] = 'number';
  };

/** Names one attempt to send a form, so that sending it twice does nothing twice. */
export const submissionKey: Check = (value, at, fields) => {
  if (value === undefined || value === null || value === '') fields[at] = 'required';
  else if (typeof value !== 'string' || value.length < 8) fields[at] = 'malformed';
  else if (value.length > 64) fields[at] = 'too_long';
};

/** Words of a person. Spaces alone count as nothing. */
export const words =
  (most: number, { required = false } = {}): Check =>
  (value, at, fields) => {
    if (value === undefined || value === null) fields[at] = 'required';
    else if (typeof value !== 'string') fields[at] = 'malformed';
    else if (value.length > most) fields[at] = 'too_long';
    else if (required && !value.trim()) fields[at] = 'required';
  };

/** A name in both languages, marked as one field. */
export const bothNames: Check = (value, at, fields) => {
  if (isEmpty(value)) return void (fields[at] = 'required');
  if (typeof value !== 'object' || Array.isArray(value)) return void (fields[at] = 'malformed');
  const found: Fields = {};
  for (const language of ['en', 'bn'] as const) {
    words(limits.name, { required: true })((value as Record<string, unknown>)[language], at, found);
  }
  Object.assign(fields, found);
};

/** Text in both languages that may be empty, marked as one field. */
export const bothWords =
  (most: number): Check =>
  (value, at, fields) => {
    if (isEmpty(value)) return void (fields[at] = 'required');
    if (typeof value !== 'object' || Array.isArray(value)) return void (fields[at] = 'malformed');
    for (const language of ['en', 'bn'] as const) {
      words(most)((value as Record<string, unknown>)[language], at, fields);
    }
  };

export const nullable =
  (check: Check): Check =>
  (value, at, fields) => {
    if (value !== null) check(value, at, fields);
  };

/** A field that may be left out altogether. */
export const optional =
  (check: Check): Check =>
  (value, at, fields) => {
    if (value !== undefined) check(value, at, fields);
  };

export const list =
  (
    check: Check,
    { most, tooMany, unique = false }: { most: number; tooMany: string; unique?: boolean },
  ): Check =>
  (value, at, fields) => {
    if (!Array.isArray(value)) fields[at] = isEmpty(value) ? 'required' : 'malformed';
    else if (value.length > most) fields[at] = tooMany;
    else {
      // Not forEach, which would step over a hole.
      for (const [index, item] of value.entries()) check(item, `${at}.${index}`, fields);
      if (unique && new Set(value).size < value.length) fields[at] = 'twice';
    }
  };

export const record =
  (checks: Record<string, Check>): Check =>
  (value, at, fields) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      fields[at || 'body'] = 'malformed';
      return;
    }
    for (const [key, check] of Object.entries(checks)) {
      check((value as Record<string, unknown>)[key], at ? `${at}.${key}` : key, fields);
    }
  };

/** The body of a request, or an answer that names every field that is wrong. */
export async function bodyAs<T>(request: Request, checks: Record<string, Check>) {
  const body: unknown = await request.json().catch(() => undefined);
  const fields: Fields = {};
  record(checks)(body, '', fields);
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : (body as T);
}

/** The same, for handlers that only want a good body: MSW answers with the problem it throws. */
export async function bodyOf<T>(request: Request, checks: Record<string, Check>): Promise<T> {
  const body = await bodyAs<T>(request, checks);
  if (body instanceof Response) throw body;
  return body;
}

/**
 * For requests where the state of the record is told before what is missing in the form. `wrong`
 * has to be returned before anything but `version` and the reason is read.
 */
export async function lateBodyOf<T>(request: Request, checks: Record<string, Check>) {
  const copy = request.clone();
  const body = await bodyOf<T>(request, {});
  const checked = await bodyAs<T>(copy, checks);
  return { body, wrong: checked instanceof Response ? checked : null };
}
