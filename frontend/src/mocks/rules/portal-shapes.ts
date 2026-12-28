import { limits } from '@/shared/academic-planning/limits';
import { day, nullable, oneOf, record, submissionKey, time, version, words } from './shape';

export const requestKinds = ['appointment', 'complaint'];
export const requestTopics = [
  'studies',
  'attendance',
  'behaviour',
  'wellbeing',
  'safety',
  'facilities',
  'other',
];
export const requestStatuses = [
  'submitted',
  'in_progress',
  'scheduled',
  'closed',
  'declined',
  'withdrawn',
];

/** What the bodies of the portals may hold. A test compares this with the contract. */
export const portalShapes = {
  request: {
    submissionKey,
    kind: oneOf(requestKinds),
    topic: oneOf(requestTopics),
    message: words(limits.request, { required: true }),
    preferredOn: nullable(day),
    preferredTime: nullable(oneOf(['morning', 'midday', 'afternoon'])),
  },
  withdrawal: { version },
  answer: {
    version,
    status: oneOf(['in_progress', 'scheduled', 'closed', 'declined']),
    note: words(limits.reason),
    appointment: nullable(
      record({ date: day, startsAt: time, place: words(limits.name, { required: true }) }),
    ),
  },
};
