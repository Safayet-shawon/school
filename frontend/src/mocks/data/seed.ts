import type { UserCategory } from '@/api/types';
import { institutionPolicies } from '../access';
import { applicationSeeds, cycleSeeds } from '../fixtures/admissions';
import { curriculumSeeds } from '../fixtures/curriculum';
import { addAssets, noAssets } from '../fixtures/assets';
import { addDiscipline, noDiscipline } from '../fixtures/discipline';
import { addExaminations, noExaminations } from '../fixtures/examinations';
import { addFinance, noFinance } from '../fixtures/finance';
import { activitySeeds, approvalSeeds, noticeSeeds, notificationSeeds } from '../fixtures/feeds';
import { addGuardianRequests } from '../fixtures/guardian-requests';
import { addInventory, noInventory } from '../fixtures/inventory';
import { memberSeeds, type MemberSeed } from '../fixtures/members';
import { peopleBySchool, personId, type PersonKey } from '../fixtures/people';
import { scheduleSeeds } from '../fixtures/schedule';
import { lessonSeeds, standbyTeachers } from '../fixtures/school';
import { policySeeds, settingsSeed } from '../fixtures/settings';
import { academicSeeds, recordId } from '../fixtures/structure';
import { studentSeeds } from '../fixtures/students';
import { addTeaching, noTeaching } from '../fixtures/teaching';
import { addStaff, noStaff } from '../fixtures/staff';
import { noAi } from '../fixtures/ai';
import { addCommunications, noCommunications } from '../fixtures/communications';
import type { AssignmentRow, Dataset } from './types';

/** Raise this when the shape changes. Saved data from another version is dropped. */
export const datasetVersion = 16;

const departments: Partial<Record<UserCategory, { en: string; bn: string }>> = {
  leadership: { en: 'Administration', bn: 'প্রশাসন' },
  teacher: { en: 'Academic', bn: 'শিক্ষা বিভাগ' },
  staff: { en: 'Office', bn: 'অফিস' },
};

function categoryOf({ roles }: MemberSeed): UserCategory {
  const main = roles[0]!.role;
  if (main === 'student' || main === 'guardian') return main;
  if (main === 'principal' || main === 'school_admin' || main === 'assistant_head') {
    return 'leadership';
  }
  return main === 'class_teacher' || main === 'subject_teacher' ? 'teacher' : 'staff';
}

/** A few changes from before the demo's own day, so the history is not empty. */
const auditSeeds = (slug: string, people: Record<PersonKey, string>): Dataset['audit'] => [
  {
    id: 'aud_2',
    at: '2026-11-10T12:20:00+06:00',
    actorId: people.mahbub,
    action: 'updated',
    resource: 'calendar_event',
    resourceId: recordId(slug, 'event-annual-exam'),
    resourceName: { en: 'Annual examination', bn: 'বার্ষিক পরীক্ষা' },
    changes: [
      {
        field: 'startsOn',
        before: { en: '2026-11-26', bn: '2026-11-26' },
        after: { en: '2026-11-29', bn: '2026-11-29' },
      },
    ],
    reason: 'Moved to leave more time for revision',
  },
  {
    id: 'aud_1',
    at: '2026-11-02T10:05:00+06:00',
    actorId: people.farhana,
    action: 'created',
    resource: 'academic_year',
    resourceId: recordId(slug, 'year-2027'),
    resourceName: { en: 'Academic year 2027', bn: 'শিক্ষাবর্ষ ২০২৭' },
    changes: [],
  },
];

/** The starting records of one school, with its own people in every record. */
export function createDataset(slug: string): Dataset {
  const names = peopleBySchool[slug]!;
  const keys = Object.keys(names) as PersonKey[];
  const id = (key: PersonKey) => personId(slug, key);
  const name = (key: PersonKey) => names[key];
  const record = (key: string) => recordId(slug, key);
  const members = memberSeeds[slug]!;

  /** Seeds write scopes with short record IDs. */
  const scoped = (scope: AssignmentRow['scope']): AssignmentRow['scope'] => {
    if (scope.kind === 'shift') return { ...scope, shift: record(scope.shift) };
    if (scope.kind === 'sections') return { ...scope, sectionIds: scope.sectionIds.map(record) };
    if (scope.kind === 'subject') {
      return {
        ...scope,
        subjectId: record(scope.subjectId),
        sectionIds: scope.sectionIds.map(record),
      };
    }
    return scope;
  };

  const academic = academicSeeds(slug);
  const thisYear = academic.sections
    .filter((row) => row.yearId === record('year-2026'))
    .map((row) => row.id.replace(`${slug}_`, ''));
  const enrolled = studentSeeds(slug, thisYear);
  const applied = applicationSeeds(slug);
  const schedule = scheduleSeeds(slug, academic);

  const dataset = structuredClone<Dataset>({
    version: datasetVersion,
    institution: slug,
    settings: settingsSeed(slug),
    ...academic,
    ...schedule,
    ...curriculumSeeds(slug, schedule.timetables),
    cycles: cycleSeeds(slug),
    applications: applied.applications,
    enrollmentRules: { version: 1, rollScope: 'section', idPrefix: 'STU-' },
    students: enrolled.students,
    enrollments: enrolled.enrollments,
    documents: [...enrolled.documents, ...applied.documents],
    guardianLinks: enrolled.guardianLinks,
    promotions: [],
    policies: policySeeds(),
    people: {
      ...Object.fromEntries(keys.map((key) => [id(key), { id: id(key), name: name(key) }])),
      ...enrolled.people,
    },
    members: [
      ...members.map((seed) => ({
        id: `mbr_${slug}_${seed.person}`,
        userId: id(seed.person),
        version: 1,
        institutionalId: seed.code,
        category: categoryOf(seed),
        title: seed.title,
        department: departments[categoryOf(seed)] ?? { en: '', bn: '' },
        status: seed.suspended ? ('suspended' as const) : ('active' as const),
      })),
      ...enrolled.members,
    ],
    assignments: [
      ...members.flatMap((seed) =>
        seed.roles.map(({ role, scope, delegation }, index) => ({
          id: `mbr_${slug}_${seed.person}_${index + 1}`,
          memberId: `mbr_${slug}_${seed.person}`,
          role,
          scope: scoped(scope),
          ...(delegation ? { delegation } : {}),
          grantedById: delegation?.grantedBy ?? null,
          grantedAt: delegation ? '2026-11-01T09:00:00+06:00' : '2026-01-01T09:00:00+06:00',
        })),
      ),
      ...enrolled.assignments,
    ],
    roleOverrides: institutionPolicies[slug] ?? {},
    roleVersions: {},
    audit: auditSeeds(slug, { ...Object.fromEntries(keys.map((key) => [key, id(key)])) } as Record<
      PersonKey,
      string
    >),
    imports: [],
    approvals: approvalSeeds.map(({ by, ...rest }) => ({ ...rest, requestedById: id(by) })),
    notices: noticeSeeds.map(({ by, ...rest }) => ({ ...rest, authorId: id(by) })),
    activity: activitySeeds(name).map(({ by, ...rest }) => ({ ...rest, actorId: id(by) })),
    notifications: notificationSeeds(name),
    reads: { [id('farhana')]: ['ntf_4'] },
    // Who is away, and who can step in, is only known where there is a routine to miss.
    lessons: (schedule.timetables.length > 0 ? lessonSeeds : []).map(
      ({ by, section, subject, ...rest }) => ({
        ...rest,
        sectionId: record(section),
        subjectId: record(subject),
        teacherId: id(by),
      }),
    ),
    freeTeachers: (schedule.timetables.length > 0 ? standbyTeachers : []).map((key) => ({
      teacherId: id(key),
    })),
    ...noTeaching(),
    ...noDiscipline(),
    ...noExaminations(),
    ...noFinance(),
    ...noInventory(),
    ...noStaff(),
    ...noAssets(),
    ...noAi(),
    ...noCommunications(),
    guardianRequests: [],
    familyRequests: [],
    failedLogins: {},
    created: 0,
  });
  addTeaching(dataset, (key) => id(key as PersonKey));
  addDiscipline(dataset, id);
  addExaminations(dataset, id);
  addFinance(dataset, id);
  addInventory(dataset, id);
  addStaff(dataset, id);
  addGuardianRequests(dataset, id);
  addAssets(dataset, id);
  addCommunications(dataset, id);
  return dataset;
}
