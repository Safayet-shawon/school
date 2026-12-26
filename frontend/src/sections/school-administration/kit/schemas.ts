import type { FieldValues } from 'react-hook-form';
import * as z from 'zod/mini';
import { isCalendarDay } from '@/shared/calendar-day';

/** Building blocks for forms. Messages are the short codes the API uses as well. */
const code = 'required';

/** Any schema a form can check itself with. */
export type FormSchema = z.ZodMiniType<FieldValues, FieldValues>;

export const text = (max = 120) =>
  z.string().check(z.trim(), z.minLength(1, code), z.maxLength(max, 'too_long'));
export const optionalText = (max = 120) => z.string().check(z.trim(), z.maxLength(max, 'too_long'));
export const bothLanguages = () => z.object({ en: text(), bn: text() });
export const optionalBoth = () => z.object({ en: optionalText(), bn: optionalText() });
export const shortCode = () =>
  z.string().check(
    z.trim(),
    z.minLength(1, code),
    z.refine(
      (value) => value === '' || /^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._/-]{0,19}$/u.test(value),
      'code_format',
    ),
  );
export const day = () => z.string().check(z.refine(isCalendarDay, code));
export const time = () => z.string().check(z.regex(/^\d{2}:\d{2}$/, code));
export const whole = (low: number, high: number) =>
  z.int('number').check(z.gte(low, 'number'), z.lte(high, 'number'));
export const choice = () => z.string().check(z.minLength(1, code));
/** An empty choice is sent as null. */
export const maybe = () => z.nullable(z.string());
export const ids = () => z.array(z.string());

export const endsAfterStart = <T extends { startsOn: string; endsOn: string }>() =>
  z.refine<T>((value) => !value.startsOn || !value.endsOn || value.endsOn >= value.startsOn, {
    error: 'range',
    path: ['endsOn'],
  });
