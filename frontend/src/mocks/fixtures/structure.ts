import type { LocalizedText, SubjectCategory } from '@/api/types';
import type { AcademicData } from '../data/types';
import { personId, type PersonKey } from './people';

const text = (en: string, bn: string): LocalizedText => ({ en, bn });

/** Records of the launch school keep short IDs. The other schools add their own name in front. */
export const recordId = (slug: string, key: string) =>
  slug === 'rajarbag' ? key : `${slug}_${key}`;

const classNames: Record<number, LocalizedText> = {
  6: text('Class 6', 'ষষ্ঠ শ্রেণি'),
  7: text('Class 7', 'সপ্তম শ্রেণি'),
  8: text('Class 8', 'অষ্টম শ্রেণি'),
  9: text('Class 9', 'নবম শ্রেণি'),
  10: text('Class 10', 'দশম শ্রেণি'),
  11: text('Class 11', 'একাদশ শ্রেণি'),
  12: text('Class 12', 'দ্বাদশ শ্রেণি'),
};

const letters = {
  a: text('A', 'ক'),
  b: text('B', 'খ'),
  c: text('C', 'গ'),
  d: text('D', 'ঘ'),
};
type Letter = keyof typeof letters;

const groupNames = {
  science: text('Science', 'বিজ্ঞান'),
  business: text('Business Studies', 'ব্যবসায় শিক্ষা'),
  humanities: text('Humanities', 'মানবিক'),
};
type GroupKey = keyof typeof groupNames;

/** How the three schools differ. None of this is assumed anywhere in the product. */
const schools: Record<
  string,
  {
    campuses: [key: string, name: LocalizedText, address: LocalizedText][];
    groups: GroupKey[];
    sections: (level: number) => Letter[];
    groupOf: Partial<Record<Letter, GroupKey>>;
    classTeachers: Partial<Record<string, PersonKey>>;
  }
> = {
  rajarbag: {
    campuses: [
      [
        'main',
        text('Main campus', 'মূল ক্যাম্পাস'),
        text('Rajarbag, Dhaka-1217', 'রাজারবাগ, ঢাকা-১২১৭'),
      ],
    ],
    groups: ['science', 'business', 'humanities'],
    sections: () => ['a', 'b', 'c', 'd'],
    groupOf: { a: 'science', b: 'science', c: 'business', d: 'humanities' },
    classTeachers: {
      'c9-b': 'nasrin',
      'c8-c': 'shamima',
      'c10-a': 'delwar',
      'c6-d': 'kaniz',
      'c8-a': 'sadia',
    },
  },
  shapla: {
    campuses: [
      [
        'main',
        text('Main campus', 'মূল ক্যাম্পাস'),
        text('Fictional school, Khulna', 'কাল্পনিক স্কুল, খুলনা'),
      ],
    ],
    groups: ['science', 'humanities'],
    sections: (level) => (level === 6 ? ['a', 'b', 'c', 'd'] : ['a', 'b', 'c']),
    groupOf: { a: 'science', b: 'humanities', c: 'humanities' },
    classTeachers: { 'c9-a': 'golam' },
  },
  meghna: {
    campuses: [
      [
        'main',
        text('River campus', 'নদীতীর ক্যাম্পাস'),
        text('Fictional college, Chandpur', 'কাল্পনিক কলেজ, চাঁদপুর'),
      ],
      [
        'north',
        text('North campus', 'উত্তর ক্যাম্পাস'),
        text('Fictional site, Matlab', 'কাল্পনিক স্থান, মতলব'),
      ],
    ],
    groups: ['science'],
    sections: (level) => (level === 6 ? ['a', 'b', 'c', 'd'] : ['a', 'b', 'c']),
    groupOf: { a: 'science', b: 'science', c: 'science' },
    classTeachers: { 'c11-a': 'nasrin' },
  },
};

const subjects: [
  key: string,
  code: string,
  name: LocalizedText,
  category: SubjectCategory,
  practical: number,
][] = [
  ['bangla', '101', text('Bangla', 'বাংলা'), 'language', 0],
  ['english', '107', text('English', 'ইংরেজি'), 'language', 0],
  ['mathematics', '109', text('Mathematics', 'গণিত'), 'mathematics', 0],
  ['religion', '111', text('Religion and Moral Education', 'ধর্ম ও নৈতিক শিক্ষা'), 'religion', 0],
  ['general-science', '127', text('General Science', 'সাধারণ বিজ্ঞান'), 'science', 0],
  ['physics', '136', text('Physics', 'পদার্থবিজ্ঞান'), 'science', 25],
  ['chemistry', '137', text('Chemistry', 'রসায়ন'), 'science', 25],
  ['biology', '138', text('Biology', 'জীববিজ্ঞান'), 'science', 25],
  ['accounting', '146', text('Accounting', 'হিসাববিজ্ঞান'), 'business', 0],
  [
    'global-studies',
    '150',
    text('Bangladesh and Global Studies', 'বাংলাদেশ ও বিশ্বপরিচয়'),
    'humanities',
    0,
  ],
  ['history', '153', text('History', 'ইতিহাস'), 'humanities', 0],
  [
    'ict',
    '154',
    text('Information and Communication Technology', 'তথ্য ও যোগাযোগ প্রযুক্তি'),
    'technology',
    25,
  ],
];

const letterRoom = { a: 0, b: 1, c: 0, d: 1 } as const;
/** Morning and day sections share a room, which is why a clash is checked within one shift. */
const classRooms: Record<number, [string, string]> = {
  6: ['107', '108'],
  7: ['207', '208'],
  8: ['304', '303'],
  9: ['307', '308'],
  10: ['412', '411'],
  11: ['501', '502'],
  12: ['503', '504'],
};

const base = { version: 1, status: 'active' as const };

/** The starting academic structure of one school. */
export function academicSeeds(slug: string): AcademicData {
  const school = schools[slug]!;
  const id = (key: string) => recordId(slug, key);
  const levels = Object.keys(classNames).map(Number);
  const campus = id('campus-main');
  const sectionIds = levels.flatMap((level) =>
    school.sections(level).map((letter) => `c${level}-${letter}`),
  );
  const has = (key: string) => sectionIds.includes(key);
  const room = (level: number, letter: Letter) =>
    id(`room-${classRooms[level]![letterRoom[letter]]}`);

  const section = (yearId: string, level: number, letter: Letter) => {
    const key = `c${level}-${letter}`;
    const group = level >= 9 ? school.groupOf[letter] : undefined;
    const teacher = school.classTeachers[key];
    return {
      ...base,
      yearId,
      classId: id(`c${level}`),
      groupId: group ? id(group) : null,
      shiftId: id(letter === 'a' || letter === 'b' ? 'morning' : 'day'),
      campusId: campus,
      name: letters[letter],
      code: `C${level}-${letter.toUpperCase()}`,
      capacity: 100,
      roomId: room(level, letter),
      classTeacherId: teacher ? personId(slug, teacher) : null,
    };
  };

  const mapping = (
    key: string,
    subject: string,
    level: number,
    groups: GroupKey[] = [],
    teachers: Partial<Record<string, PersonKey>> = {},
  ) => ({
    ...base,
    id: id(`map-${key}-c${level}`),
    yearId: id('year-2026'),
    subjectId: id(subject),
    classId: id(`c${level}`),
    requirement: 'compulsory' as const,
    groupIds: groups.filter((group) => school.groups.includes(group)).map(id),
    sectionIds: [],
    teachers: Object.entries(teachers)
      .filter(([sectionKey]) => has(sectionKey))
      .map(([sectionKey, person]) => ({
        sectionId: id(sectionKey),
        teacherId: personId(slug, person!),
      })),
  });

  const teachersHere = slug === 'rajarbag';
  return {
    campuses: school.campuses.map(([key, name, address]) => ({
      ...base,
      id: id(`campus-${key}`),
      name,
      code: key.toUpperCase(),
      address,
    })),
    years: [
      {
        id: id('year-2025'),
        version: 1,
        status: 'completed',
        name: text('Academic year 2025', 'শিক্ষাবর্ষ ২০২৫'),
        code: '2025',
        startsOn: '2025-01-01',
        endsOn: '2025-12-31',
      },
      {
        id: id('year-2026'),
        version: 1,
        status: 'active',
        name: text('Academic year 2026', 'শিক্ষাবর্ষ ২০২৬'),
        code: '2026',
        startsOn: '2026-01-01',
        endsOn: '2026-12-31',
      },
      {
        id: id('year-2027'),
        version: 1,
        status: 'upcoming',
        name: text('Academic year 2027', 'শিক্ষাবর্ষ ২০২৭'),
        code: '2027',
        startsOn: '2027-01-01',
        endsOn: '2027-12-31',
      },
    ],
    sessions: [
      {
        ...base,
        id: id('session-school-2026'),
        yearId: id('year-2026'),
        name: text('School session 2026', 'স্কুল সেশন ২০২৬'),
        code: 'SCH-26',
        startsOn: '2026-01-01',
        endsOn: '2026-12-31',
        classIds: [6, 7, 8, 9, 10].map((level) => id(`c${level}`)),
      },
      {
        ...base,
        id: id('session-hsc-2026'),
        yearId: id('year-2026'),
        name: text('Higher secondary session 2026–27', 'উচ্চ মাধ্যমিক সেশন ২০২৬–২৭'),
        code: 'HSC-26-27',
        startsOn: '2026-07-01',
        endsOn: '2027-06-30',
        classIds: [11, 12].map((level) => id(`c${level}`)),
      },
      {
        ...base,
        id: id('session-school-2027'),
        yearId: id('year-2027'),
        name: text('School session 2027', 'স্কুল সেশন ২০২৭'),
        code: 'SCH-27',
        startsOn: '2027-01-01',
        endsOn: '2027-12-31',
        classIds: [6, 7, 8, 9, 10].map((level) => id(`c${level}`)),
      },
    ],
    terms: [
      ...(['2025', '2026'] as const).flatMap((year) =>
        (
          [
            ['1', 'First term', 'প্রথম পর্ব', '01-01', '04-30'],
            ['2', 'Second term', 'দ্বিতীয় পর্ব', '05-01', '08-31'],
            ['3', 'Final term', 'শেষ পর্ব', '09-01', '12-31'],
          ] as const
        ).map(([number, en, bn, from, to]) => ({
          ...base,
          id: id(`term-${year}-${number}`),
          yearId: id(`year-${year}`),
          sessionId: null,
          kind: 'term' as const,
          name: text(en, bn),
          code: `T${number}`,
          startsOn: `${year}-${from}`,
          endsOn: `${year}-${to}`,
        })),
      ),
    ],
    shifts: [
      {
        ...base,
        id: id('morning'),
        name: text('Morning', 'প্রভাতি'),
        code: 'MOR',
        startsAt: '08:00',
        endsAt: '13:25',
        attendanceSessions: [
          { name: text('Morning roll call', 'সকালের হাজিরা'), opensAt: '08:00', closesAt: '08:30' },
        ],
      },
      {
        ...base,
        id: id('day'),
        name: text('Day', 'দিবা'),
        code: 'DAY',
        startsAt: '12:30',
        endsAt: '17:30',
        attendanceSessions: [
          { name: text('Opening roll call', 'শুরুর হাজিরা'), opensAt: '12:30', closesAt: '13:00' },
          { name: text('After break', 'বিরতির পর'), opensAt: '15:15', closesAt: '15:30' },
        ],
      },
    ],
    classes: levels.map((level) => ({
      ...base,
      id: id(`c${level}`),
      name: classNames[level]!,
      code: `C${level}`,
      level,
      groupIds: level >= 9 ? school.groups.map(id) : [],
    })),
    groups: school.groups.map((key) => ({
      ...base,
      id: id(key),
      name: groupNames[key],
      code: key.slice(0, 3).toUpperCase(),
    })),
    sections: [
      ...levels.flatMap((level) =>
        school.sections(level).map((letter) => ({
          ...section(id('year-2026'), level, letter),
          id: id(`c${level}-${letter}`),
        })),
      ),
      // A little history, to show that a finished year stays readable and closed.
      ...(
        [
          [8, 'b'],
          [9, 'a'],
          [10, 'a'],
        ] as const
      ).map(([level, letter]) => ({
        ...section(id('year-2025'), level, letter),
        id: id(`c${level}-${letter}-2025`),
      })),
      // Next year's sections, so there is somewhere to admit and promote students into.
      ...levels.flatMap((level) =>
        school.sections(level).map((letter) => ({
          ...section(id('year-2027'), level, letter),
          id: id(`c${level}-${letter}-2027`),
          capacity: 60,
          roomId: null,
          classTeacherId: null,
        })),
      ),
    ],
    subjects: subjects.map(([key, code, name, category, practical]) => ({
      ...base,
      id: id(key),
      name,
      code,
      category,
      format: practical ? ('both' as const) : ('theory' as const),
      theoryMarks: 100 - practical,
      practicalMarks: practical,
    })),
    mappings: [
      mapping('bangla', 'bangla', 6, [], teachersHere ? { 'c6-b': 'kaniz', 'c6-d': 'kaniz' } : {}),
      mapping('mathematics', 'mathematics', 6, [], teachersHere ? { 'c6-b': 'delwar' } : {}),
      mapping('mathematics', 'mathematics', 7, [], slug === 'shapla' ? { 'c7-a': 'nasrin' } : {}),
      mapping(
        'english',
        'english',
        8,
        [],
        teachersHere ? { 'c8-a': 'sadia', 'c8-b': 'shamima', 'c8-c': 'sadia' } : {},
      ),
      mapping(
        'bangla',
        'bangla',
        9,
        [],
        teachersHere ? { 'c9-a': 'habibur', 'c9-b': 'habibur' } : {},
      ),
      mapping(
        'mathematics',
        'mathematics',
        9,
        [],
        teachersHere ? { 'c9-a': 'nasrin', 'c9-b': 'nasrin' } : {},
      ),
      mapping(
        'physics',
        'physics',
        9,
        ['science'],
        teachersHere ? { 'c9-a': 'golam', 'c9-b': 'golam' } : {},
      ),
      mapping('mathematics', 'mathematics', 10, [], teachersHere ? { 'c10-a': 'nasrin' } : {}),
      mapping('physics', 'physics', 10, ['science'], teachersHere ? { 'c10-a': 'delwar' } : {}),
      mapping('physics', 'physics', 11, ['science'], teachersHere ? { 'c11-a': 'golam' } : {}),
      mapping('ict', 'ict', 11),
      // The launch school has a few more, so that a class has a routine worth looking at.
      ...(teachersHere
        ? [
            mapping('bangla', 'bangla', 8, [], {
              'c8-a': 'habibur',
              'c8-b': 'kaniz',
              'c8-c': 'kaniz',
            }),
            mapping('mathematics', 'mathematics', 8, [], {
              'c8-a': 'delwar',
              'c8-b': 'delwar',
              'c8-c': 'delwar',
            }),
            mapping('english', 'english', 9, [], { 'c9-a': 'sadia', 'c9-b': 'sadia' }),
            mapping('religion', 'religion', 9, [], { 'c9-a': 'kaniz', 'c9-b': 'kaniz' }),
            mapping('global-studies', 'global-studies', 9, [], {
              'c9-a': 'shamima',
              'c9-b': 'shamima',
            }),
            mapping('bangla', 'bangla', 10, [], { 'c10-a': 'habibur' }),
            mapping('english', 'english', 10, [], { 'c10-a': 'sadia' }),
            mapping('religion', 'religion', 10, [], { 'c10-a': 'kaniz' }),
          ]
        : []),
    ],
    rooms: [
      ...levels.flatMap((level) =>
        classRooms[level]!.map((code) => ({
          ...base,
          id: id(`room-${code}`),
          name: text(`Room ${code}`, `কক্ষ ${code}`),
          code,
          campusId: campus,
          building: 'Academic building',
          floor: code.slice(0, 1),
          capacity: 110,
          category: 'classroom' as const,
          availability: 'available' as const,
        })),
      ),
      ...(
        [
          ['PHY-LAB', 'Physics laboratory', 'পদার্থবিজ্ঞান পরীক্ষাগার', 'science_lab', 45],
          ['COM-LAB', 'Computer laboratory', 'কম্পিউটার পরীক্ষাগার', 'computer_lab', 50],
          ['HALL', 'Main auditorium', 'মূল মিলনায়তন', 'hall', 600],
        ] as const
      ).map(([code, en, bn, category, capacity]) => ({
        ...base,
        id: id(`room-${code.toLowerCase()}`),
        name: text(en, bn),
        code,
        campusId: campus,
        building: 'Science building',
        floor: '1',
        capacity,
        category,
        availability: 'available' as const,
      })),
    ],
    events: (
      [
        [
          'language-day',
          'Language Martyrs’ Day',
          'শহিদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস',
          'holiday',
          '2026-02-21',
          '2026-02-21',
        ],
        [
          'independence-day',
          'Independence Day',
          'স্বাধীনতা দিবস',
          'holiday',
          '2026-03-26',
          '2026-03-26',
        ],
        [
          'guardian-meeting',
          'Guardian meeting for Class 10',
          'দশম শ্রেণির অভিভাবক সভা',
          'event',
          '2026-11-21',
          '2026-11-21',
        ],
        [
          'question-papers',
          'Question papers due',
          'প্রশ্নপত্র জমার শেষ দিন',
          'important_date',
          '2026-11-19',
          '2026-11-19',
        ],
        [
          'annual-exam',
          'Annual examination',
          'বার্ষিক পরীক্ষা',
          'examination',
          '2026-11-29',
          '2026-12-10',
        ],
        ['victory-day', 'Victory Day', 'বিজয় দিবস', 'holiday', '2026-12-16', '2026-12-16'],
        ['winter-closure', 'Winter closure', 'শীতকালীন বন্ধ', 'closure', '2026-12-20', '2026-12-31'],
      ] as const
    ).map(([key, en, bn, category, startsOn, endsOn]) => ({
      id: id(`event-${key}`),
      version: 1,
      status: 'scheduled' as const,
      yearId: id('year-2026'),
      title: text(en, bn),
      details: '',
      category,
      startsOn,
      endsOn,
    })),
  };
}
