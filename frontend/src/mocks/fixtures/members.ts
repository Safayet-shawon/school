import type { LocalizedText, RoleAssignment, RoleId, Scope } from '@/api/types';
import type { PersonKey } from './people';

type Role = Pick<RoleAssignment, 'role' | 'scope' | 'delegation'>;

export interface MemberSeed {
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

export const memberSeeds: Record<string, MemberSeed[]> = {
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
      // Reviews applications but may not decide them, which keeps the two apart.
      person: 'rubina',
      code: 'ADM-1021',
      title: text('Admission officer', 'ভর্তি কর্মকর্তা'),
      roles: [
        {
          role: 'delegated_admin',
          scope: { kind: 'institution' },
          delegation: {
            grantedBy: 'usr_farhana',
            permissions: [
              'admissions.view',
              'admissions.review',
              'student_documents.view',
              'guardians.view',
            ],
            endsOn: '2027-01-31',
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
      person: 'nurjahan',
      code: 'AHD-1004',
      title: text('Assistant head, morning shift', 'সহকারী প্রধান, প্রভাতি শাখা'),
      roles: [role('assistant_head', { kind: 'shift', shift: 'morning' })],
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
          sectionIds: ['c8-a', 'c8-c', 'c9-a', 'c9-b', 'c10-a'],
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
    {
      person: 'golam',
      code: 'TCH-2012',
      title: text('Senior teacher, Physics', 'জ্যেষ্ঠ শিক্ষক, পদার্থবিজ্ঞান'),
      roles: [
        role('subject_teacher', {
          kind: 'subject',
          subjectId: 'physics',
          sectionIds: ['c9-a', 'c9-b', 'c11-a'],
        }),
      ],
    },
    {
      person: 'delwar',
      code: 'TCH-2019',
      title: text('Class teacher, Class 10 Section A', 'শ্রেণি শিক্ষক, দশম শ্রেণি শাখা ক'),
      roles: [
        role('class_teacher', { kind: 'sections', sectionIds: ['c10-a'] }),
        role('subject_teacher', { kind: 'subject', subjectId: 'physics', sectionIds: ['c10-a'] }),
      ],
    },
    {
      person: 'habibur',
      code: 'TCH-2025',
      title: text('Assistant teacher, Bangla', 'সহকারী শিক্ষক, বাংলা'),
      roles: [
        role('subject_teacher', {
          kind: 'subject',
          subjectId: 'bangla',
          sectionIds: ['c9-a', 'c9-b'],
        }),
      ],
    },
    {
      person: 'shamima',
      code: 'TCH-2033',
      title: text('Class teacher, Class 8 Section C', 'শ্রেণি শিক্ষক, অষ্টম শ্রেণি শাখা গ'),
      roles: [role('class_teacher', { kind: 'sections', sectionIds: ['c8-c'] })],
    },
    {
      person: 'kaniz',
      code: 'TCH-2038',
      title: text('Class teacher, Class 6 Section D', 'শ্রেণি শিক্ষক, ষষ্ঠ শ্রেণি শাখা ঘ'),
      roles: [
        role('class_teacher', { kind: 'sections', sectionIds: ['c6-d'] }),
        role('subject_teacher', { kind: 'subject', subjectId: 'bangla', sectionIds: ['c6-d'] }),
      ],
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
    {
      person: 'golam',
      code: 'TCH-3021',
      title: text('Class teacher, Class 9 Section A', 'শ্রেণি শিক্ষক, নবম শ্রেণি শাখা ক'),
      roles: [role('class_teacher', { kind: 'sections', sectionIds: ['c9-a'] })],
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
