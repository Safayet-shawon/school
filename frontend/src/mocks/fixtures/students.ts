import type { LocalizedText, StudentPersonal } from '@/api/types';
import type {
  AssignmentRow,
  DocumentRow,
  EnrollmentRow,
  GuardianLinkRow,
  MemberRow,
  StudentRow,
} from '../data/types';
import { personId } from './people';
import { recordId } from './structure';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });

/** Common first and family names, combined by number. None of these people exist. */
const girls = [
  text('Ayesha', 'আয়েশা'),
  text('Nusrat', 'নুসরাত'),
  text('Sumaiya', 'সুমাইয়া'),
  text('Maliha', 'মালিহা'),
  text('Raisa', 'রাইসা'),
  text('Tasnim', 'তাসনিম'),
  text('Jannatul', 'জান্নাতুল'),
  text('Priya', 'প্রিয়া'),
  text('Samia', 'সামিয়া'),
  text('Anika', 'আনিকা'),
  text('Lamia', 'লামিয়া'),
  text('Farzana', 'ফারজানা'),
  text('Ishrat', 'ইশরাত'),
];
const boys = [
  text('Rakib', 'রাকিব'),
  text('Sajid', 'সাজিদ'),
  text('Fahim', 'ফাহিম'),
  text('Nafis', 'নাফিস'),
  text('Ariful', 'আরিফুল'),
  text('Mehedi', 'মেহেদী'),
  text('Shanto', 'শান্ত'),
  text('Tanvir', 'তানভীর'),
  text('Imtiaz', 'ইমতিয়াজ'),
  text('Rohan', 'রোহান'),
  text('Zubair', 'জুবায়ের'),
];
const families = [
  text('Ahmed', 'আহমেদ'),
  text('Chowdhury', 'চৌধুরী'),
  text('Sarkar', 'সরকার'),
  text('Hossain', 'হোসেন'),
  text('Karim', 'করিম'),
  text('Mollah', 'মোল্লা'),
  text('Talukder', 'তালুকদার'),
  text('Biswas', 'বিশ্বাস'),
  text('Sheikh', 'শেখ'),
  text('Mia', 'মিয়া'),
  text('Das', 'দাস'),
  text('Khan', 'খান'),
  text('Bhuiyan', 'ভূঁইয়া'),
  text('Roy', 'রায়'),
  text('Siddique', 'সিদ্দিক'),
  text('Howlader', 'হাওলাদার'),
  text('Majumder', 'মজুমদার'),
];
const fathers = [
  text('Abdul', 'আব্দুল'),
  text('Jamal', 'জামাল'),
  text('Mostafa', 'মোস্তফা'),
  text('Shafiq', 'শফিক'),
];
const mothers = [text('Rahima', 'রহিমা'), text('Kohinoor', 'কোহিনূর'), text('Nasima', 'নাসিমা')];

const at = <T>(list: readonly T[], index: number) => list[index % list.length]!;
const join = (first: LocalizedText, last: LocalizedText) =>
  text(`${first.en} ${last.en}`, `${first.bn} ${last.bn}`);

/** The same number always gives the same invented child. */
export function inventedChild(index: number) {
  const girl = index % 2 === 0;
  const family = at(families, index * 5 + Math.floor(index / 17));
  return {
    gender: girl ? ('female' as const) : ('male' as const),
    name: join(at(girl ? girls : boys, Math.floor(index / 2) * 3 + Math.floor(index / 26)), family),
    guardian: join(at(index % 2 === 0 ? fathers : mothers, Math.floor(index / 2)), family),
    relationship: index % 2 === 0 ? ('father' as const) : ('mother' as const),
    // 01000 is not given to any operator, so none of these numbers can ring.
    phone: `01000-${String(100000 + index * 37).slice(0, 6)}`,
  };
}

const twoDigits = (value: number) => String(value).padStart(2, '0');
const bornFor = (level: number, index: number, year = 2026) =>
  `${year - level - 5}-${twoDigits((index % 12) + 1)}-${twoDigits((index % 27) + 1)}`;

export interface StudentSeeds {
  people: Record<string, { id: string; name: LocalizedText }>;
  members: MemberRow[];
  assignments: AssignmentRow[];
  students: StudentRow[];
  enrollments: EnrollmentRow[];
  documents: DocumentRow[];
  guardianLinks: GuardianLinkRow[];
}

/** How many invented students sit in each section. Enough at the launch school to need pages. */
const perSection: Record<string, number> = { rajarbag: 10, shapla: 3, meghna: 3 };
/** Student IDs begin at a number of their own at each school. */
const firstNumber: Record<string, number> = { rajarbag: 61001, shapla: 31001, meghna: 52001 };

/** The student with a demo account: section, roll, and the invented personal details. */
const known: Record<string, { section: string; roll: number; level: number }> = {
  rajarbag: { section: 'c9-b', roll: 12, level: 9 },
  shapla: { section: 'c7-a', roll: 7, level: 7 },
  meghna: { section: 'c11-a', roll: 4, level: 11 },
};

const started = '2026-01-01T09:00:00+06:00';

/** Everyone enrolled when the demo starts, with one identity each like any other person. */
export function studentSeeds(slug: string, sectionIds: readonly string[]): StudentSeeds {
  const id = (key: string) => recordId(slug, key);
  const seeds: StudentSeeds = {
    people: {},
    members: [],
    assignments: [],
    students: [],
    enrollments: [],
    documents: [],
    guardianLinks: [],
  };

  const person = (key: string, name: LocalizedText, code: string, role: 'student' | 'guardian') => {
    const userId = `usr_${slug}_${key}`;
    const memberId = `mbr_${slug}_${key}`;
    seeds.people[userId] = { id: userId, name };
    seeds.members.push({
      id: memberId,
      userId,
      version: 1,
      institutionalId: code,
      category: role,
      title: { en: '', bn: '' },
      department: { en: '', bn: '' },
      // They have not signed in yet, so the demo's account list stays short.
      status: 'invited',
    });
    seeds.assignments.push({
      id: `${memberId}_1`,
      memberId,
      role,
      scope: { kind: 'institution' },
      grantedById: null,
      grantedAt: started,
    });
    return memberId;
  };

  const student = (
    key: string,
    memberId: string,
    personal: StudentPersonal,
    status: StudentRow['status'] = 'active',
  ) => {
    seeds.students.push({
      id: `std_${slug}_${key}`,
      version: 1,
      memberId,
      status,
      personal,
      applicationId: null,
      achievements: [],
    });
    return `std_${slug}_${key}`;
  };

  const enroll = (
    studentId: string,
    section: string,
    roll: number,
    { year = 2026, session = null as string | null, closed = false } = {},
  ) =>
    seeds.enrollments.push({
      id: `enr_${studentId}_${year}`,
      version: 1,
      studentId,
      sectionId: id(section),
      sessionId: session && id(session),
      roll,
      startsOn: `${year}-01-01`,
      endsOn: closed ? `${year}-12-31` : null,
      closedAs: closed ? 'completed' : null,
      source: 'initial',
    });

  const paper = (studentId: string, kind: DocumentRow['kind'], status: DocumentRow['status']) =>
    seeds.documents.push({
      id: `doc_${studentId}_${kind}`,
      kind,
      contentType: kind === 'student_photo' ? 'image/jpeg' : 'application/pdf',
      size: 184_320,
      status,
      receivedAt: started,
      ...(status === 'submitted'
        ? {}
        : { checkedById: personId(slug, 'farhana'), checkedAt: started }),
      applicationId: null,
      studentId,
    });

  const link = (row: Partial<GuardianLinkRow> & Pick<GuardianLinkRow, 'studentId' | 'name'>) =>
    seeds.guardianLinks.push({
      id: `gln_${row.studentId}_${seeds.guardianLinks.length + 1}`,
      version: 1,
      memberId: null,
      status: 'pending',
      relationship: 'mother',
      phone: '01000-100000',
      primary: true,
      requestedAt: started,
      ...row,
    });
  const verified = {
    status: 'verified' as const,
    method: 'seen_in_person' as const,
    decidedById: personId(slug, 'farhana'),
    decidedAt: started,
  };

  const session = (level: number) => (level <= 10 ? 'session-school-2026' : 'session-hsc-2026');

  // The student and the guardian who can sign in to the demo.
  const own = known[slug]!;
  const tahmid = student('tahmid', `mbr_${slug}_tahmid`, {
    dateOfBirth: bornFor(own.level, 14),
    gender: slug === 'meghna' ? 'female' : 'male',
    bloodGroup: 'B+',
    nationality: 'Bangladeshi',
    address: 'House 12, Road 3, invented address',
  });
  if (slug === 'rajarbag') enroll(tahmid, 'c8-b-2025', 15, { year: 2025, closed: true });
  enroll(tahmid, own.section, own.roll, { session: session(own.level) });
  paper(tahmid, 'birth_registration', 'verified');
  paper(tahmid, 'student_photo', 'verified');
  if (slug === 'rajarbag') {
    seeds.students[0]!.achievements.push({
      id: 'ach_tahmid_1',
      version: 1,
      title: text('Second place, inter-school science fair', 'আন্তঃস্কুল বিজ্ঞান মেলায় দ্বিতীয় স্থান'),
      kind: 'academic',
      awardedOn: '2026-08-14',
      note: 'Project on river water',
    });
  }

  let index = 0;
  const count = perSection[slug]!;
  for (const section of sectionIds) {
    const level = Number(/c(\d+)-/.exec(section)![1]);
    for (let roll = 1; roll <= count; roll += 1) {
      index += 1;
      const key = `s${String(index).padStart(3, '0')}`;
      const child = inventedChild(index);
      const memberId = person(key, child.name, `STU-${firstNumber[slug]! + index - 1}`, 'student');
      const studentId = student(key, memberId, {
        dateOfBirth: bornFor(level, index),
        gender: child.gender,
        nationality: 'Bangladeshi',
      });
      // A little history: these students of Class 10 were in Class 9 last year.
      if (section === 'c10-a' && roll <= 6) {
        enroll(studentId, 'c9-a-2025', roll + 1, { year: 2025, closed: true });
      }
      enroll(studentId, section, roll, { session: session(level) });
      if (index % 7 !== 0) paper(studentId, 'birth_registration', 'verified');
      else if (index % 2 === 0) paper(studentId, 'birth_registration', 'submitted');
      const contact = {
        studentId,
        name: child.guardian,
        relationship: child.relationship,
        phone: child.phone,
      };
      if (index % 6 === 0) {
        const guardian = person(
          `g${String(index).padStart(3, '0')}`,
          child.guardian,
          `GRD-${firstNumber[slug]! + index - 1}`,
          'guardian',
        );
        link({ ...contact, ...verified, memberId: guardian });
      } else if (index % 6 === 3) link(contact);
    }
  }

  // Students who finished Class 10 last year.
  for (let roll = 1; roll <= 6; roll += 1) {
    index += 1;
    const key = `s${String(index).padStart(3, '0')}`;
    const child = inventedChild(index);
    const memberId = person(key, child.name, `STU-${firstNumber[slug]! + index - 1}`, 'student');
    const studentId = student(
      key,
      memberId,
      { dateOfBirth: bornFor(10, index, 2025), gender: child.gender },
      roll <= 3 ? 'alumni' : 'completed',
    );
    enroll(studentId, 'c10-a-2025', roll, { year: 2025, closed: true });
    paper(studentId, 'birth_registration', 'verified');
  }

  if (slug !== 'meghna') {
    const guardian = {
      memberId: `mbr_${slug}_shirin`,
      relationship: 'mother' as const,
      phone: '01000-604120',
    };
    const name =
      slug === 'rajarbag'
        ? text('Shirin Rahman', 'শিরিন রহমান')
        : text('Salma Hossain', 'সালমা হোসেন');
    link({ studentId: tahmid, name, ...guardian, ...verified });
    // One guardian can have several children here. This is the first student of the first section.
    link({ studentId: `std_${slug}_s001`, name, ...guardian, ...verified });
  }
  return seeds;
}
