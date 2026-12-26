import type {
  LocalizedText,
  Membership,
  Permission,
  PlatformAccess,
  RoleAssignment,
  RoleId,
  Scope,
  Session,
} from '@/api/types';
import { activeAssignments, audiencesOf, resolveGrants } from '../access';
import { institutions } from './institutions';
import { peopleBySchool, personId, type PersonKey } from './people';
import { demoDate } from './school';

/** One shared password, because none of these people exist. */
export const demoPassword = 'demo-pass-2026';
export const demoRecoveryCode = '246810';

type Role = Pick<RoleAssignment, 'role' | 'scope' | 'delegation'>;

interface MemberSeed {
  person: PersonKey;
  code: string;
  title: LocalizedText;
  roles: Role[];
  suspended?: boolean;
}

const role = (id: RoleId, scope: Scope = { kind: 'institution' }): Role => ({ role: id, scope });
const text = (en: string, bn: string): LocalizedText => ({ en, bn });

const administrator = text('School administrator', 'স্কুল প্রশাসক');
const principal = text('Principal', 'অধ্যক্ষ');

const members: Record<string, MemberSeed[]> = {
  rajarbag: [
    {
      person: 'farhana',
      code: 'ADM-1001',
      title: administrator,
      roles: [role('school_admin'), role('hr')],
    },
    {
      person: 'kamrul',
      code: 'ADM-1014',
      title: text('Office superintendent, acting administrator', 'অফিস সুপার, ভারপ্রাপ্ত প্রশাসক'),
      roles: [
        {
          role: 'delegated_admin',
          scope: { kind: 'institution' },
          delegation: {
            grantedBy: 'usr_farhana',
            permissions: ['dashboard.view', 'attendance.view', 'cover.assign'],
            endsOn: '2026-11-30',
          },
        },
      ],
    },
    {
      person: 'mahbub',
      code: 'PRN-1001',
      title: principal,
      roles: [role('principal'), role('school_admin')],
    },
    {
      person: 'lutfor',
      code: 'AHD-1003',
      title: text('Assistant head, day shift', 'সহকারী প্রধান, দিবা শাখা'),
      roles: [role('assistant_head', { kind: 'shift', shift: 'day' })],
    },
    {
      person: 'nasrin',
      code: 'TCH-2041',
      title: text('Class teacher, Class 9 Section B', 'শ্রেণি শিক্ষক, নবম শ্রেণি শাখা খ'),
      roles: [
        role('class_teacher', { kind: 'sections', sectionIds: ['c9-b'] }),
        role('subject_teacher', {
          kind: 'subject',
          subjectId: 'mathematics',
          sectionIds: ['c9-a', 'c9-b', 'c10-a'],
        }),
        role('exam_controller'),
      ],
    },
    {
      person: 'sadia',
      code: 'TCH-2067',
      title: text('Subject teacher, English', 'বিষয় শিক্ষক, ইংরেজি'),
      roles: [
        role('subject_teacher', {
          kind: 'subject',
          subjectId: 'english',
          sectionIds: ['c8-a', 'c8-c'],
        }),
      ],
    },
    {
      person: 'rafiq',
      code: 'EXM-1003',
      title: text('Examination controller', 'পরীক্ষা নিয়ন্ত্রক'),
      roles: [role('exam_controller')],
    },
    {
      person: 'tahmid',
      code: 'STU-60412',
      title: text('Class 9, Section B', 'নবম শ্রেণি, শাখা খ'),
      roles: [role('student')],
    },
    {
      person: 'shirin',
      code: 'GRD-60412',
      title: text('Guardian of Tahmid Rahman', 'তাহমিদ রহমানের অভিভাবক'),
      roles: [role('guardian')],
    },
    {
      person: 'jahangir',
      code: 'ACC-1007',
      title: text('Accounts officer', 'হিসাব কর্মকর্তা'),
      roles: [role('finance')],
    },
    {
      person: 'selina',
      code: 'INV-1004',
      title: text('Store keeper', 'ভান্ডার রক্ষক'),
      roles: [role('inventory')],
    },
    {
      person: 'anis',
      code: 'HRM-1002',
      title: text('HR officer', 'মানবসম্পদ কর্মকর্তা'),
      roles: [role('hr')],
    },
    {
      person: 'roksana',
      code: 'CMP-1009',
      title: text('Campus services officer', 'ক্যাম্পাস সেবা কর্মকর্তা'),
      roles: [role('campus_services')],
    },
  ],
  shapla: [
    { person: 'farhana', code: 'ADM-3001', title: administrator, roles: [role('school_admin')] },
    { person: 'mahbub', code: 'PRN-3001', title: principal, roles: [role('principal')] },
    {
      person: 'nasrin',
      code: 'TCH-3018',
      title: text('Subject teacher, Mathematics', 'বিষয় শিক্ষক, গণিত'),
      roles: [
        role('subject_teacher', {
          kind: 'subject',
          subjectId: 'mathematics',
          sectionIds: ['c7-a'],
        }),
      ],
    },
    {
      person: 'tahmid',
      code: 'STU-30207',
      title: text('Class 7, Section A', 'সপ্তম শ্রেণি, শাখা ক'),
      roles: [role('student')],
    },
    {
      person: 'shirin',
      code: 'GRD-30207',
      title: text('Guardian of Arif Hossain', 'আরিফ হোসেনের অভিভাবক'),
      roles: [role('guardian')],
    },
    {
      person: 'jahangir',
      code: 'ACC-3002',
      title: text('Accounts officer', 'হিসাব কর্মকর্তা'),
      roles: [role('finance')],
    },
  ],
  meghna: [
    { person: 'farhana', code: 'ADM-5001', title: administrator, roles: [role('school_admin')] },
    { person: 'mahbub', code: 'PRN-5001', title: principal, roles: [role('principal')] },
    {
      person: 'nasrin',
      code: 'TCH-5022',
      title: text('Class teacher, Class 11 Section A', 'শ্রেণি শিক্ষক, একাদশ শ্রেণি শাখা ক'),
      roles: [role('class_teacher', { kind: 'sections', sectionIds: ['c11-a'] })],
    },
    {
      person: 'rafiq',
      code: 'EXM-5002',
      title: text('Examination controller', 'পরীক্ষা নিয়ন্ত্রক'),
      roles: [role('exam_controller')],
    },
    {
      person: 'tahmid',
      code: 'STU-51140',
      title: text('Class 11, Section A', 'একাদশ শ্রেণি, শাখা ক'),
      roles: [role('student')],
    },
    {
      person: 'anis',
      code: 'HRM-5001',
      title: text('HR officer', 'মানবসম্পদ কর্মকর্তা'),
      roles: [role('hr')],
    },
    {
      person: 'golam',
      code: 'TCH-5031',
      title: text('Subject teacher, Physics', 'বিষয় শিক্ষক, পদার্থবিজ্ঞান'),
      roles: [
        role('subject_teacher', {
          kind: 'subject',
          subjectId: 'physics',
          sectionIds: ['c11-a'],
        }),
      ],
      suspended: true,
    },
  ],
};

/** Zerosoft26 staff belong to no school, so they hold no school permission. */
const platformStaff: { id: string; name: LocalizedText; access: PlatformAccess }[] = [
  {
    id: 'usr_platform',
    name: text('Imran Hossain', 'ইমরান হোসেন'),
    access: {
      staffId: 'ZS-0001',
      title: text('Zerosoft26 operations', 'জিরোসফট২৬ অপারেশনস'),
      permissions: ['platform.institutions.view', 'platform.billing.view'],
    },
  },
];

function membershipOf(slug: string, seed: MemberSeed, today: string): Membership {
  const institution = institutions.find((item) => item.slug === slug)!;
  const id = `mbr_${slug}_${seed.person}`;
  const all = seed.roles.map((item, index) => ({ id: `${id}_${index + 1}`, ...item }));
  const assignments = seed.suspended ? [] : activeAssignments(all, today);
  const holds = (userId: string, permission: Permission) => {
    const source = members[slug]?.find((item) => personId(slug, item.person) === userId);
    // A delegated right cannot be passed on, so only roles of their own count here.
    return resolveGrants(
      slug,
      (source?.suspended ? [] : (source?.roles ?? []))
        .filter((item) => !item.delegation)
        .map((item) => ({ id: '', ...item })),
      () => false,
    ).some((grant) => grant.permission === permission);
  };
  return {
    id,
    institutionId: institution.id,
    institutionalId: seed.code,
    title: seed.title,
    status: seed.suspended ? 'suspended' : 'active',
    audiences: audiencesOf(assignments),
    assignments,
    grants: resolveGrants(slug, assignments, holds),
  };
}

function sessionOf(slug: string, seed: MemberSeed, today: string): Session {
  return {
    institutionId: institutions.find((item) => item.slug === slug)!.id,
    user: { id: personId(slug, seed.person), name: peopleBySchool[slug]![seed.person] },
    membership: membershipOf(slug, seed, today),
    platform: null,
  };
}

/** The accounts that can sign in at one school, Zerosoft26 staff last. */
export function accountsAt(slug: string, today = demoDate): Session[] {
  const institution = institutions.find((item) => item.slug === slug)!;
  return [
    ...(members[slug] ?? [])
      .filter((seed) => !seed.suspended)
      .map((seed) => sessionOf(slug, seed, today)),
    ...platformStaff.map(({ id, name, access }) => ({
      institutionId: institution.id,
      user: { id, name },
      membership: null,
      platform: access,
    })),
  ];
}

export function suspendedAt(slug: string): Session[] {
  return (members[slug] ?? [])
    .filter((seed) => seed.suspended)
    .map((seed) => sessionOf(slug, seed, demoDate));
}

/**
 * Who a user ID is at one school. Someone known only elsewhere is still signed
 * in, but with no membership here, so nothing opens for them.
 */
export function sessionAt(slug: string, userId: string | undefined, today = demoDate) {
  if (!userId) return null;
  const here = [...accountsAt(slug, today), ...suspendedAt(slug)].find(
    (item) => item.user.id === userId,
  );
  if (here) return here;
  const elsewhere = institutions
    .flatMap((item) => accountsAt(item.slug, today))
    .find((item) => item.user.id === userId);
  if (!elsewhere) return null;
  const { id } = institutions.find((item) => item.slug === slug)!;
  return { ...elsewhere, institutionId: id, membership: null };
}

/** The code printed on a card, or a Zerosoft26 staff number. */
export const signInIdOf = (session: Session) =>
  session.membership?.institutionalId ?? session.platform?.staffId ?? '';

export const titleOf = (session: Session): LocalizedText =>
  session.membership?.title ?? session.platform?.title ?? session.user.name;
