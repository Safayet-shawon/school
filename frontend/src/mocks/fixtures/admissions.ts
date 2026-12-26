import type {
  ApplicationStatus,
  DocumentKind,
  FieldSetting,
  LocalizedText,
  RoleId,
} from '@/api/types';
import type { ApplicationRow, CycleRow, DocumentRow, EventRow } from '../data/types';
import { personId } from './people';
import { recordId } from './structure';
import { inventedChild } from './students';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });

const fields: FieldSetting[] = [
  { field: 'gender', rule: 'required' },
  { field: 'blood_group', rule: 'optional' },
  { field: 'religion', rule: 'hidden' },
  { field: 'nationality', rule: 'hidden' },
  { field: 'previous_institution', rule: 'optional' },
  { field: 'address', rule: 'required' },
  { field: 'student_phone', rule: 'hidden' },
  { field: 'guardian_email', rule: 'hidden' },
  { field: 'guardian_occupation', rule: 'optional' },
];

const papers: { kind: DocumentKind; required: boolean }[] = [
  { kind: 'birth_registration', required: true },
  { kind: 'student_photo', required: true },
  { kind: 'previous_result', required: false },
];

const deciders: RoleId[] = ['school_admin', 'principal'];

const instructions = text(
  'Keep the birth registration of the student and one photo ready. Filling in the form takes about ten minutes. Applying is free, and the school never asks for money by phone.',
  'শিক্ষার্থীর জন্ম নিবন্ধন ও একটি ছবি হাতের কাছে রাখুন। ফরম পূরণ করতে প্রায় দশ মিনিট লাগে। আবেদন করতে কোনো টাকা লাগে না, আর স্কুল কখনো ফোনে টাকা চায় না।',
);

/** When each school takes applications, so every state a family can meet is in the demo. */
const windows: Record<string, { opensOn: string; closesOn: string; groups: string[] }> = {
  rajarbag: {
    opensOn: '2026-11-01',
    closesOn: '2026-12-15',
    groups: ['science', 'business', 'humanities'],
  },
  shapla: { opensOn: '2026-11-10', closesOn: '2026-12-20', groups: ['science', 'humanities'] },
  meghna: { opensOn: '2026-10-01', closesOn: '2026-11-10', groups: ['science'] },
};

export function cycleSeeds(slug: string): CycleRow[] {
  const id = (key: string) => recordId(slug, key);
  const { groups, ...dates } = windows[slug]!;
  const offer = (level: number) => ({
    classId: id(`c${level}`),
    groupIds: level >= 9 ? groups.map(id) : [],
    shiftIds: [id('morning'), id('day')],
    campusIds: [id('campus-main')],
    sectionIds: [],
  });
  const shared = {
    fields,
    documents: papers,
    instructions,
    waitlist: true,
    decisionRoles: deciders,
  };
  return [
    {
      id: id('admission-2027'),
      version: 1,
      status: 'published',
      name: text('Admission 2027', 'ভর্তি ২০২৭'),
      yearId: id('year-2027'),
      sessionId: id('session-school-2027'),
      ...dates,
      offers: [6, 7, 9].map(offer),
      assessment: true,
      ...shared,
    },
    {
      id: id('admission-2027-hsc'),
      version: 1,
      status: 'draft',
      name: text('Class 11 admission 2027', 'একাদশ শ্রেণিতে ভর্তি ২০২৭'),
      yearId: id('year-2027'),
      sessionId: null,
      opensOn: '2027-05-15',
      closesOn: '2027-06-15',
      offers: [offer(11)],
      assessment: false,
      ...shared,
    },
    {
      id: id('admission-2026'),
      version: 1,
      status: 'closed',
      name: text('Admission 2026', 'ভর্তি ২০২৬'),
      yearId: id('year-2026'),
      sessionId: id('session-school-2026'),
      opensOn: '2025-11-01',
      closesOn: '2025-12-15',
      offers: [6, 9].map(offer),
      assessment: true,
      ...shared,
    },
  ];
}

/** Letters and digits that are hard to mix up when read aloud or copied by hand. */
export const referenceLetters = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

const seededReference = (slug: string, index: number) => {
  let value = [...slug].reduce((sum, char) => sum * 31 + char.charCodeAt(0), index * 7919 + 17);
  let out = '';
  for (let place = 0; place < 8; place += 1) {
    value = (value * 48271 + 11) % 2147483647;
    out += referenceLetters[value % referenceLetters.length];
  }
  return `APP-${out.slice(0, 4)}-${out.slice(4)}`;
};

const steps: Record<Exclude<ApplicationStatus, 'enrolled'>, readonly ApplicationStatus[]> = {
  submitted: ['submitted'],
  under_review: ['submitted', 'under_review'],
  needs_information: ['submitted', 'under_review', 'needs_information'],
  assessment_pending: ['submitted', 'under_review', 'assessment_pending'],
  accepted: ['submitted', 'under_review', 'assessment_pending', 'under_review', 'accepted'],
  waitlisted: ['submitted', 'under_review', 'assessment_pending', 'under_review', 'waitlisted'],
  rejected: ['submitted', 'under_review', 'rejected'],
};

/** The launch school has enough applications to need pages, the others only a few. */
const queue: Record<string, (keyof typeof steps)[]> = {
  rajarbag: [
    'submitted',
    'submitted',
    'under_review',
    'needs_information',
    'assessment_pending',
    'accepted',
    'accepted',
    'waitlisted',
    'rejected',
    'submitted',
    'under_review',
    'submitted',
    'accepted',
    'needs_information',
    'submitted',
    'assessment_pending',
    'under_review',
    'submitted',
    'accepted',
    'submitted',
    'rejected',
    'under_review',
    'submitted',
    'submitted',
  ],
  shapla: ['submitted', 'under_review', 'accepted'],
  meghna: ['submitted', 'accepted', 'rejected'],
};

const reasons: Partial<Record<ApplicationStatus, string>> = {
  needs_information: 'The photo of the birth registration cannot be read. Please send it again.',
  rejected: 'The student is younger than the class allows.',
};

export function applicationSeeds(slug: string): {
  applications: ApplicationRow[];
  documents: DocumentRow[];
} {
  const id = (key: string) => recordId(slug, key);
  const { groups } = windows[slug]!;
  const [reviewer, decider] = [personId(slug, 'farhana'), personId(slug, 'mahbub')];
  const applications: ApplicationRow[] = [];
  const documents: DocumentRow[] = [];

  queue[slug]!.forEach((status, index) => {
    const applicationId = `apl_${slug}_${index + 1}`;
    const child = inventedChild(index + 400);
    const level = [6, 7, 9][index % 3]!;
    const group = level >= 9 ? groups[Math.floor(index / 3) % groups.length]! : null;
    // Science meets in the morning and the other groups by day, as the sections do.
    const morning = group ? group === 'science' : index % 2 === 0;
    const day = (offset: number) => String(Math.max(1, 16 - index + offset)).padStart(2, '0');
    const month = slug === 'meghna' ? '10' : '11';
    const time = (offset: number) => `2026-${month}-${day(offset)}T1${offset}:15:00+06:00`;
    const path = steps[status];
    const events: EventRow[] = path.map((to, step) => ({
      id: `${applicationId}_e${step + 1}`,
      at: time(Math.min(step, 1)),
      actorId:
        step === 0
          ? 'public'
          : ['accepted', 'waitlisted', 'rejected'].includes(to)
            ? decider
            : reviewer,
      from: path[step - 1] ?? null,
      to,
      ...(reasons[to] ? { reason: reasons[to] } : {}),
      exceptional: false,
    }));
    const assessed = path.includes('assessment_pending');
    const checked = assessed || status === 'waitlisted';
    applications.push({
      id: applicationId,
      version: path.length,
      reference: seededReference(slug, index + 1),
      submissionKey: `seed-${slug}-${index + 1}`,
      cycleId: id('admission-2027'),
      status,
      submittedAt: time(0),
      classId: id(`c${level}`),
      groupId: group && id(group),
      shiftId: id(morning ? 'morning' : 'day'),
      campusId: id('campus-main'),
      student: {
        name: child.name,
        dateOfBirth: `${2027 - level - 5}-${String((index % 12) + 1).padStart(2, '0')}-10`,
        gender: child.gender,
        address: `House ${index + 4}, invented address`,
        ...(index % 2 ? { previousInstitution: 'Invented Primary School' } : {}),
      },
      guardians: [
        {
          name: child.guardian,
          relationship: child.relationship,
          phone: child.phone,
          primary: true,
        },
      ],
      assessments: assessed
        ? [
            {
              id: `${applicationId}_a1`,
              heldOn: status === 'assessment_pending' ? '2026-11-24' : '2026-11-16',
              status: status === 'assessment_pending' ? 'scheduled' : 'completed',
              score: status === 'assessment_pending' ? null : 58 + ((index * 7) % 35),
              note: '',
              recordedById: status === 'assessment_pending' ? null : reviewer,
            },
          ]
        : [],
      request:
        status === 'needs_information'
          ? { message: reasons.needs_information!, documents: ['birth_registration'] }
          : null,
      answer: null,
      events,
      studentId: null,
    });
    for (const kind of ['birth_registration', 'student_photo'] as const) {
      const unreadable = status === 'needs_information' && kind === 'birth_registration';
      const state = unreadable ? 'rejected' : checked ? 'verified' : 'submitted';
      documents.push({
        id: `doc_${applicationId}_${kind}`,
        kind,
        contentType: kind === 'student_photo' ? 'image/jpeg' : 'application/pdf',
        size: 148_480 + index * 2048,
        status: state,
        receivedAt: time(0),
        ...(state === 'submitted' ? {} : { checkedById: reviewer, checkedAt: time(1) }),
        ...(unreadable ? { note: 'Not readable' } : {}),
        applicationId,
        studentId: null,
      });
    }
  });
  return { applications, documents };
}
