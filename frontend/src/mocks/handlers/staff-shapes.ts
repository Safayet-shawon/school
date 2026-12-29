import { limits } from '@/shared/academic-planning/limits';
import { fieldsProblem, queryOf } from '../http';
import * as shape from '../rules/shape';
import { today } from '../clock';

const monthLike = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export const month: shape.Check = (value, at, fields) => {
  if (!monthLike(value)) {
    fields[at] = value === undefined || value === null || value === '' ? 'required' : 'malformed';
  }
};

export const command = { version: shape.version, submissionKey: shape.submissionKey };
export const reason = shape.words(limits.reason, { required: true });
export const note = shape.words(limits.reason);

/** The month a page asks for, or this one. Anything else is refused and never guessed. */
export function monthOf(request: Request, fallback = today().slice(0, 7)) {
  const value = queryOf(request).get('month');
  if (value === null) return fallback;
  return monthLike(value) ? value : fieldsProblem({ month: 'malformed' });
}

export const correction = {
  date: shape.day,
  additions: shape.list(
    shape.record({
      time: shape.time,
      nextDay: shape.flag,
      direction: shape.oneOf(['in', 'out']),
    }),
    { most: 4, tooMany: 'too_many' },
  ),
  ignored: shape.list(shape.id, { most: 4, tooMany: 'too_many', unique: true }),
  reason,
  submissionKey: shape.submissionKey,
};
export const taskProgress = {
  ...command,
  status: shape.oneOf(['assigned', 'in_progress', 'done', 'cancelled']),
  note,
};
export const requestStatuses = ['pending', 'approved', 'rejected', 'cancelled'] as const;
