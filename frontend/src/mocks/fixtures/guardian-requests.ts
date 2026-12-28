import type { Dataset } from '../data/types';
import type { PersonKey } from './people';

const at = (day: string, time: string) => `${day}T${time}:00+06:00`;

/** One request that is finished, so a guardian sees how an answer looks. Invented, like the rest. */
export function addGuardianRequests(data: Dataset, person: (key: PersonKey) => string) {
  if (data.institution !== 'rajarbag') return;
  data.guardianRequests.push({
    id: 'grq_1',
    version: 3,
    kind: 'complaint',
    topic: 'facilities',
    status: 'closed',
    studentId: 'std_rajarbag_tahmid',
    byId: person('shirin'),
    message: 'The drinking water filter near Room 204 has not worked since last week.',
    preferredOn: null,
    preferredTime: null,
    sentAt: at('2026-10-26', '18:40'),
    appointment: null,
    history: [
      { at: at('2026-10-26', '18:40'), status: 'submitted', note: '', byId: person('shirin') },
      { at: at('2026-10-27', '09:15'), status: 'in_progress', note: '', byId: person('farhana') },
      {
        at: at('2026-10-29', '13:30'),
        status: 'closed',
        note: 'The filter was replaced on 28 October. Thank you for telling us.',
        byId: person('farhana'),
      },
    ],
  });
}
