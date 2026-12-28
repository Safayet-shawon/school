import type { DisciplineCategory } from '@/api/types';
import { factsOn, guardiansOf, rosterOn } from '../data/registers';
import { sectionBy, subjectRef } from '../data/schedule';
import type {
  CaseEventRow,
  CorrectiveTaskRow,
  Dataset,
  DisciplineCaseRow,
  DisciplineData,
} from '../data/types';
import type { PersonKey } from './people';
import { recordId } from './structure';

export const noDiscipline = (): DisciplineData => ({
  disciplineCases: [],
  clearances: [],
  disciplineRequests: [],
});

type Step = [
  kind: CaseEventRow['kind'],
  at: string,
  by: PersonKey,
  reason?: string,
  changes?: CaseEventRow['changes'],
];

interface Seed {
  student: string;
  section: string;
  subject: string | null;
  by: PersonKey;
  /** The lesson of that subject on this day, where a routine names one. */
  on: string;
  reported?: string;
  category: DisciplineCategory;
  description: string;
  evidence?: DisciplineCaseRow['incident']['evidence'];
  level?: number;
  reviewBy: string;
  task?: Partial<Omit<CorrectiveTaskRow, 'reviewerId' | 'verifications'>> & {
    instructions: string;
    dueOn: string;
    reviewer: PersonKey;
    /** The day of the review lesson in the same subject as the reviewer teaches. */
    review?: string;
    checked?: ['completed' | 'incomplete', at: string, note: string];
  };
  steps?: Step[];
  finish?: (row: DisciplineCaseRow, person: (key: PersonKey) => string) => void;
}

const at = (day: string, time: string) => `${day}T${time}:00+06:00`;
const up = (from: number, to: number) => [
  { field: 'level' as const, before: String(from), after: String(to) },
];

/** Invented incidents about invented students, one for every stage of the work. */
const seeds: Seed[] = [
  {
    // Finished weeks ago: it counts in the history and no longer as a warning.
    student: 'tahmid',
    section: 'c9-b',
    subject: 'mathematics',
    by: 'nasrin',
    on: '2026-09-14',
    category: 'homework',
    description:
      'Three sets of geometry homework were not handed in during the first half of September.',
    reviewBy: '2026-09-17',
    task: {
      instructions: 'Complete exercises 6.1 to 6.3 and show the working for each step.',
      dueOn: '2026-09-17',
      reviewer: 'nasrin',
      status: 'completed',
      checked: ['completed', at('2026-09-17', '08:50'), 'All three sets are complete.'],
    },
    finish: (row, person) =>
      resolve(
        row,
        person('nasrin'),
        at('2026-09-17', '09:05'),
        'improved',
        'The work is up to date and was explained well.',
      ),
  },
  {
    student: 's133',
    section: 'c9-b',
    subject: 'english',
    by: 'sadia',
    on: '2026-11-15',
    category: 'homework',
    description:
      'The composition about village life was not written, and the notebook was left at home.',
    reviewBy: '2026-11-18',
    task: {
      instructions:
        'Write the composition, about 150 words, and bring the notebook to the next lesson.',
      dueOn: '2026-11-17',
      reviewer: 'sadia',
      review: '2026-11-17',
    },
  },
  {
    student: 's134',
    section: 'c9-b',
    subject: 'mathematics',
    by: 'nasrin',
    on: '2026-11-16',
    category: 'classroom_conduct',
    description: 'Talked through the explanation of the new theorem and missed the class exercise.',
    reviewBy: '2026-11-19',
    task: {
      instructions: 'Copy the theorem with its proof and solve the two class exercises.',
      dueOn: '2026-11-17',
      reviewer: 'nasrin',
      review: '2026-11-17',
    },
  },
  {
    student: 's135',
    section: 'c9-b',
    subject: 'physics',
    by: 'golam',
    on: '2026-11-11',
    category: 'homework',
    description: 'The report of the pendulum experiment was not handed in after two reminders.',
    evidence: {
      kind: 'notebook_page',
      reference: 'PHY-9B-NB-05',
      note: 'Practical notebook, pages 14 and 15 are empty',
    },
    reviewBy: '2026-11-18',
    task: {
      instructions: 'Finish the report with the table of results and one conclusion.',
      dueOn: '2026-11-15',
      reviewer: 'golam',
      status: 'incomplete',
      checked: [
        'incomplete',
        at('2026-11-15', '10:05'),
        'The table is there, the conclusion is still missing.',
      ],
    },
  },
  {
    student: 's132',
    section: 'c9-b',
    subject: 'bangla',
    by: 'habibur',
    on: '2026-11-09',
    category: 'punctuality',
    description: 'Came to the first lesson between 10 and 20 minutes late on four days.',
    level: 2,
    reviewBy: '2026-11-19',
    task: {
      instructions:
        'Agree on a morning plan with the class teacher and be in class before the bell.',
      dueOn: '2026-11-11',
      reviewer: 'habibur',
      status: 'incomplete',
      checked: ['incomplete', at('2026-11-12', '09:30'), 'Late again on two of three days.'],
    },
    steps: [
      [
        'escalated',
        at('2026-11-12', '12:20'),
        'nasrin',
        'The plan did not work yet and the reason seems to lie on the way to school.',
        up(1, 2),
      ],
      [
        'intervention_started',
        at('2026-11-12', '12:35'),
        'nasrin',
        'Weekly talk with the class teacher about the way to school and the morning.',
      ],
      [
        'guardian_told',
        at('2026-11-15', '09:50'),
        'nasrin',
        'We would like to talk about the way to school in the morning.',
      ],
      [
        'meeting_requested',
        at('2026-11-16', '09:40'),
        'nasrin',
        'Find a way to arrive on time together.',
      ],
    ],
    finish(row, person) {
      row.interventions.push({
        id: `${row.id}_support`,
        level: 2,
        kind: 'mentoring',
        plan: 'Weekly talk with the class teacher about the way to school and the morning.',
        followUpOn: '2026-11-19',
        outcome: 'ongoing',
        note: '',
        startedById: person('nasrin'),
        startedAt: at('2026-11-12', '12:35'),
        closedAt: null,
      });
      row.contacts.push({
        id: `${row.id}_contact`,
        kind: 'contact_request',
        message: 'We would like to talk about the way to school in the morning.',
        answerBy: '2026-11-18',
        sentById: person('nasrin'),
        sentAt: at('2026-11-15', '09:50'),
        toIds: [],
        answers: [],
      });
      row.meetings.push({
        id: `${row.id}_meeting`,
        version: 1,
        status: 'requested',
        purpose: 'Find a way to arrive on time together.',
        requestedById: person('nasrin'),
        requestedAt: at('2026-11-16', '09:40'),
        date: null,
        startsAt: null,
        endsAt: null,
        place: '',
        invitedIds: [],
        attendedIds: [],
        answer: '',
        outcome: '',
        internalNote: '',
        followUp: '',
      });
    },
  },
  {
    // Resolved a week ago, so its warning still runs for a while.
    student: 's136',
    section: 'c9-b',
    subject: 'bangla',
    by: 'habibur',
    on: '2026-11-03',
    category: 'device_use',
    description: 'Used a phone during the lesson after being asked to put it away.',
    reviewBy: '2026-11-06',
    task: {
      instructions: 'Hand the phone to the office each morning for one week.',
      dueOn: '2026-11-09',
      reviewer: 'habibur',
      status: 'completed',
      checked: ['completed', at('2026-11-10', '09:20'), 'The phone was handed in every day.'],
    },
    finish: (row, person) =>
      resolve(
        row,
        person('habibur'),
        at('2026-11-10', '12:15'),
        'improved',
        'The agreement was kept for a full week.',
      ),
  },
  {
    // Nobody looked at it in time. That alone moves nothing; somebody has to decide.
    student: 's169',
    section: 'c10-a',
    subject: 'english',
    by: 'sadia',
    on: '2026-11-08',
    category: 'uniform',
    description: 'Came without the school badge on three days in one week.',
    reviewBy: '2026-11-11',
  },
  {
    student: 's084',
    section: 'c8-a',
    subject: 'english',
    by: 'sadia',
    on: '2026-11-04',
    category: 'respect_and_safety',
    description: 'Pushed a classmate on the stairs during a quarrel. Nobody was hurt.',
    evidence: {
      kind: 'witness_statement',
      reference: 'OFFICE-FILE-2026-31',
      note: 'Statement of the teacher on duty, kept in the office',
    },
    level: 3,
    reviewBy: '2026-11-19',
    steps: [
      [
        'escalated',
        at('2026-11-08', '11:10'),
        'sadia',
        'The review date passed and the quarrel is not settled.',
        up(1, 2),
      ],
      [
        'guardian_told',
        at('2026-11-08', '12:00'),
        'nurjahan',
        'There was a quarrel at school. Please contact us, we want to solve it together.',
      ],
      [
        'escalated',
        at('2026-11-15', '10:30'),
        'nurjahan',
        'The review date passed, so the assistant head takes the case over.',
        up(2, 3),
      ],
      [
        'intervention_started',
        at('2026-11-15', '10:45'),
        'nurjahan',
        'Two talks with both students, led by the assistant head.',
      ],
    ],
    finish(row, person) {
      row.contacts.push({
        id: `${row.id}_contact`,
        kind: 'contact_request',
        message: 'There was a quarrel at school. Please contact us, we want to solve it together.',
        // Silence of a guardian is noted, and changes nothing for the student.
        answerBy: '2026-11-11',
        sentById: person('nurjahan'),
        sentAt: at('2026-11-08', '12:00'),
        toIds: [],
        answers: [],
      });
      row.interventions.push({
        id: `${row.id}_support`,
        level: 3,
        kind: 'counselling',
        plan: 'Two talks with both students, led by the assistant head.',
        followUpOn: '2026-11-19',
        outcome: 'ongoing',
        note: '',
        startedById: person('nurjahan'),
        startedAt: at('2026-11-15', '10:45'),
        closedAt: null,
      });
    },
  },
  {
    student: 's168',
    section: 'c10-a',
    subject: 'physics',
    by: 'delwar',
    on: '2026-10-19',
    category: 'property',
    description:
      'A measuring instrument of the laboratory was broken during a game between lessons.',
    evidence: {
      kind: 'photo_on_file',
      reference: 'LAB-2026-07',
      note: 'Kept by the laboratory assistant',
    },
    level: 4,
    reviewBy: '2026-11-22',
    task: {
      instructions: 'Help the laboratory assistant to list the instruments.',
      dueOn: '2026-10-22',
      reviewer: 'delwar',
      status: 'incomplete',
      checked: ['incomplete', at('2026-10-22', '10:20'), 'Did not come to the laboratory.'],
    },
    steps: [
      ['escalated', at('2026-10-25', '09:00'), 'delwar', 'The agreed work was not done.', up(1, 2)],
      [
        'intervention_started',
        at('2026-10-25', '09:15'),
        'delwar',
        'Behaviour plan for the laboratory, reviewed every week.',
      ],
      [
        'meeting_requested',
        at('2026-10-26', '09:00'),
        'delwar',
        'Talk about the laboratory and the plan.',
      ],
      [
        'meeting_scheduled',
        at('2026-10-26', '09:05'),
        'delwar',
        '',
        [{ field: 'time', before: null, after: '2026-10-29 11:30' }],
      ],
      ['meeting_not_attended', at('2026-10-29', '12:00'), 'delwar'],
      [
        'intervention_closed',
        at('2026-11-08', '10:00'),
        'delwar',
        'Two of three weekly talks were missed.',
        [{ field: 'result', before: 'ongoing', after: 'not_improved' }],
      ],
      [
        'escalated',
        at('2026-11-08', '10:10'),
        'delwar',
        'The plan of the class teacher was not enough.',
        up(2, 3),
      ],
      [
        'escalated',
        at('2026-11-15', '09:30'),
        'nurjahan',
        'The review date passed and the school needs one decision.',
        up(3, 4),
      ],
    ],
    finish(row, person) {
      row.interventions.push({
        id: `${row.id}_support`,
        level: 2,
        kind: 'behaviour_plan',
        plan: 'Behaviour plan for the laboratory, reviewed every week.',
        followUpOn: '2026-11-08',
        outcome: 'not_improved',
        note: 'Two of three weekly talks were missed.',
        startedById: person('delwar'),
        startedAt: at('2026-10-25', '09:15'),
        closedAt: at('2026-11-08', '10:00'),
      });
      row.meetings.push({
        id: `${row.id}_meeting`,
        version: 3,
        status: 'not_attended',
        purpose: 'Talk about the laboratory and the plan.',
        requestedById: person('delwar'),
        requestedAt: at('2026-10-26', '09:00'),
        date: '2026-10-29',
        startsAt: '11:30',
        endsAt: '12:00',
        place: 'Teachers’ room',
        invitedIds: [],
        attendedIds: [],
        answer: '',
        outcome: '',
        internalNote: '',
        followUp: '',
      });
    },
  },
  {
    // The day shift has a class without a published routine: the review follows a plain date.
    student: '',
    section: 'c8-c',
    subject: null,
    by: 'shamima',
    on: '2026-11-08',
    category: 'classroom_conduct',
    description: 'Left the classroom twice without permission during the last lesson.',
    level: 3,
    reviewBy: '2026-11-21',
    steps: [
      [
        'escalated',
        at('2026-11-12', '15:00'),
        'shamima',
        'The review date passed without a change.',
        up(1, 2),
      ],
      [
        'escalated',
        at('2026-11-16', '15:20'),
        'lutfor',
        'The assistant head takes the case over after the review date.',
        up(2, 3),
      ],
    ],
  },
];

function resolve(
  row: DisciplineCaseRow,
  byId: string,
  when: string,
  outcome: 'improved',
  reason: string,
) {
  row.state = 'resolved';
  row.resolutions.push({
    outcome,
    reason,
    level: row.level,
    policyRevision: 1,
    byId,
    at: when,
    reopened: null,
  });
  row.events.push({
    id: `${row.id}_end`,
    kind: 'resolved',
    at: when,
    byId,
    level: row.level,
    reason,
    override: false,
    changes: [
      { field: 'state', before: 'open', after: 'resolved' },
      { field: 'result', before: null, after: outcome },
    ],
  });
}

/** Only the school with a routine has cases. The others show what an empty start looks like. */
export function addDiscipline(data: Dataset, person: (key: PersonKey) => string) {
  if (data.timetables.length === 0) return;
  const record = (key: string) => recordId(data.institution, key);
  for (const seed of seeds) {
    const sectionId = record(seed.section);
    const roster = rosterOn(data, sectionId, seed.on);
    const place = seed.student
      ? roster.find((row) => row.studentId === `std_${data.institution}_${seed.student}`)
      : roster[2];
    if (!place || !sectionBy(data, sectionId)) continue;
    const subjectId = seed.subject && record(seed.subject);
    const lessonOn = (day: string) =>
      factsOn(data, day).find((row) => row.sectionId === sectionId && row.subjectId === subjectId);
    const lesson = lessonOn(seed.on);
    const number = String(data.disciplineCases.length + 1).padStart(4, '0');
    const id = `dcs_${data.institution}_${number}`;
    const reportedAt = at(seed.reported ?? seed.on, lesson?.endsAt ?? '13:30');
    const { task } = seed;
    const row: DisciplineCaseRow = {
      id,
      version: 1,
      reference: `DC-2026-${number}`,
      studentId: place.studentId,
      enrollmentId: place.id,
      roll: place.roll,
      sectionId,
      incident: {
        id: `${id}_incident`,
        occurredOn: seed.on,
        subjectId,
        lessonId: lesson?.id ?? null,
        lesson: lesson
          ? {
              en: `${subjectRef(data, lesson.subjectId).name.en}, ${lesson.period.en}`,
              bn: `${subjectRef(data, lesson.subjectId).name.bn}, ${lesson.period.bn}`,
            }
          : null,
        category: seed.category,
        description: seed.description,
        evidence: seed.evidence ?? null,
        reportedById: person(seed.by),
        reportedAt,
      },
      state: 'open',
      level: seed.level ?? 1,
      reviewBy: seed.reviewBy,
      tasks: [],
      interventions: [],
      contacts: [],
      meetings: [],
      resolutions: [],
      corrections: [],
      events: [],
    };
    let level = 1;
    const line = ([kind, when, by, reason = '', changes = []]: Step) => {
      if (kind === 'escalated') level = Number(changes[0]!.after);
      row.events.push({
        id: `${id}_${row.events.length + 1}`,
        kind,
        at: when,
        byId: person(by),
        level,
        reason,
        override: false,
        changes,
      });
    };
    line([
      'incident_reported',
      reportedAt,
      seed.by,
      '',
      [{ field: 'level', before: null, after: '1' }],
    ]);
    if (task) {
      const review = task.review ? lessonOn(task.review) : undefined;
      row.tasks.push({
        id: `${id}_task`,
        version: task.checked ? 2 : 1,
        level: 1,
        instructions: task.instructions,
        assignedById: person(seed.by),
        assignedAt: reportedAt,
        dueOn: task.dueOn,
        reviewerId: person(task.reviewer),
        lesson: review ? { id: review.id, date: review.date, subjectId: review.subjectId } : null,
        status: task.status ?? 'open',
        moved: false,
        deferrals: 0,
        verifications: task.checked
          ? [
              {
                result: task.checked[0],
                at: task.checked[1],
                note: task.checked[2],
                byId: person(task.reviewer),
                lessonId: null,
              },
            ]
          : [],
      });
      line([
        'task_assigned',
        reportedAt,
        seed.by,
        task.instructions,
        [{ field: 'due', before: null, after: task.dueOn }],
      ]);
      if (task.checked) {
        const [result, when, note] = task.checked;
        line([
          'task_verified',
          when,
          task.reviewer,
          note,
          [{ field: 'result', before: null, after: result }],
        ]);
      }
    }
    seed.steps?.forEach(line);
    seed.finish?.(row, person);
    const guardians = [...guardiansOf(data, row.studentId)];
    for (const contact of row.contacts) contact.toIds = guardians;
    for (const meeting of row.meetings) meeting.invitedIds = guardians;
    row.version = row.events.length;
    data.disciplineCases.push(row);
  }
}
