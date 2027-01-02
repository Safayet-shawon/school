import type { CommunicationTemplate, LocalizedText } from '@/api/types';
import type { CommunicationData } from '../data/communications/types';
import type { Dataset } from '../data/types';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });

/** Starting points in both languages. What is written from them belongs to the notice alone. */
export const noticeTemplates: readonly CommunicationTemplate[] = [
  {
    id: 'holiday',
    name: text('School holiday', 'স্কুল ছুটি'),
    audience: 'everyone',
    title: text('School closed on [date]', '[তারিখ] স্কুল বন্ধ থাকবে'),
    body: text(
      'The school will be closed on [date] for [reason]. Classes start again on [date].',
      '[কারণ] উপলক্ষে [তারিখ] স্কুল বন্ধ থাকবে। [তারিখ] থেকে আবার ক্লাস শুরু হবে।',
    ),
  },
  {
    id: 'guardian_meeting',
    name: text('Guardian meeting', 'অভিভাবক সভা'),
    audience: 'guardians',
    title: text('Guardian meeting on [date]', '[তারিখ] অভিভাবক সভা'),
    body: text(
      'Please join the guardian meeting on [date] at [time] in [place]. You can speak with the class teacher after it.',
      '[তারিখ] [সময়] [স্থান]-এ অভিভাবক সভায় উপস্থিত থাকার অনুরোধ রইল। সভার পর শ্রেণিশিক্ষকের সঙ্গে কথা বলতে পারবেন।',
    ),
  },
  {
    id: 'examination',
    name: text('Examination reminder', 'পরীক্ষার কথা মনে করানো'),
    audience: 'students',
    title: text('Examinations start on [date]', '[তারিখ] পরীক্ষা শুরু'),
    body: text(
      'Examinations start on [date]. Bring your admit card and be in your seat 15 minutes early.',
      '[তারিখ] পরীক্ষা শুরু হবে। প্রবেশপত্র সঙ্গে আনবে এবং ১৫ মিনিট আগে আসনে বসবে।',
    ),
  },
  {
    id: 'staff_meeting',
    name: text('Staff meeting', 'কর্মী সভা'),
    audience: 'staff',
    title: text('Staff meeting on [date]', '[তারিখ] কর্মী সভা'),
    body: text(
      'There is a staff meeting on [date] at [time] in [place]. Topic: [topic].',
      '[তারিখ] [সময়] [স্থান]-এ কর্মী সভা হবে। বিষয়: [বিষয়]।',
    ),
  },
];

export const noCommunications = (): CommunicationData => ({
  deliveries: [],
  sentSources: [],
  channelChoices: {},
});

/** One notice that waits for a second person, one unfinished draft, and two with messages. */
export function addCommunications(data: Dataset, id: (key: 'farhana' | 'nurjahan') => string) {
  const base = {
    version: 1,
    classIds: [],
    sectionIds: [],
    roles: [],
    templateId: null,
  };
  for (const [noticeId, at] of [
    ['ntc_001', '2026-11-16T16:05:00+06:00'],
    ['ntc_002', '2026-11-15T10:00:00+06:00'],
  ] as const) {
    const notice = data.notices.find((row) => row.id === noticeId);
    if (!notice) continue;
    notice.hub = {
      ...base,
      stage: 'released',
      channels: noticeId === 'ntc_001' ? ['push'] : ['sms', 'push'],
      changedAt: at,
      history: [{ at, byId: notice.authorId, step: 'publish', note: '' }],
    };
  }
  // Only the first school has an assistant head, who leads its morning shift.
  const head = id('nurjahan');
  const section = data.members.some((row) => row.userId === head)
    ? data.sections.find((row) => row.id === 'c9-b')
    : undefined;
  if (section) {
    data.notices.push({
      id: 'ntc_review',
      audience: 'guardians',
      publishedOn: '2026-11-18',
      important: false,
      authorId: head,
      title: text('Please send drinking water', 'সঙ্গে খাবার পানি দিন'),
      body: text(
        'The water filter on this floor is being repaired until Thursday. Please send a bottle of water with your child.',
        'এই তলার পানির ফিল্টার বৃহস্পতিবার পর্যন্ত মেরামত করা হবে। অনুগ্রহ করে সন্তানের সঙ্গে এক বোতল পানি দিন।',
      ),
      hub: {
        ...base,
        version: 2,
        stage: 'in_review',
        sectionIds: [section.id],
        channels: ['sms', 'push'],
        changedAt: '2026-11-17T09:40:00+06:00',
        history: [
          { at: '2026-11-17T09:30:00+06:00', byId: head, step: 'draft', note: '' },
          { at: '2026-11-17T09:40:00+06:00', byId: head, step: 'submit', note: '' },
        ],
      },
    });
  }
  data.notices.push({
    id: 'ntc_draft',
    audience: 'staff',
    publishedOn: '2026-11-24',
    important: false,
    authorId: id('farhana'),
    title: text('Invigilation duties for the annual examination', ''),
    body: text('The list of duties is at the examination office.', ''),
    hub: {
      ...base,
      stage: 'draft',
      channels: [],
      changedAt: '2026-11-16T12:15:00+06:00',
      history: [{ at: '2026-11-16T12:15:00+06:00', byId: id('farhana'), step: 'draft', note: '' }],
    },
  });
}
