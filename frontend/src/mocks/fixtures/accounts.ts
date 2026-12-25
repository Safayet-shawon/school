import type { Session } from '@/api/types';

/** One shared password, because none of these people exist. */
export const demoPassword = 'demo-pass-2026';
export const demoRecoveryCode = '246810';

export const demoAccounts: readonly Session[] = [
  {
    user: {
      id: 'usr_admin',
      institutionalId: 'ADM-1001',
      name: { en: 'Farhana Sultana', bn: 'ফারহানা সুলতানা' },
      title: { en: 'School administrator', bn: 'স্কুল প্রশাসক' },
    },
    roles: ['school_admin', 'hr'],
  },
  {
    user: {
      id: 'usr_principal',
      institutionalId: 'PRN-1001',
      name: { en: 'Mahbub Alam', bn: 'মাহবুব আলম' },
      title: { en: 'Principal', bn: 'অধ্যক্ষ' },
    },
    roles: ['principal', 'school_admin'],
  },
  {
    user: {
      id: 'usr_teacher',
      institutionalId: 'TCH-2041',
      name: { en: 'Nasrin Jahan', bn: 'নাসরিন জাহান' },
      title: { en: 'Senior teacher, Mathematics', bn: 'সিনিয়র শিক্ষক, গণিত' },
    },
    roles: ['teacher', 'exam_controller'],
  },
  {
    user: {
      id: 'usr_exam',
      institutionalId: 'EXM-1003',
      name: { en: 'Rafiqul Islam', bn: 'রফিকুল ইসলাম' },
      title: { en: 'Examination controller', bn: 'পরীক্ষা নিয়ন্ত্রক' },
    },
    roles: ['exam_controller'],
  },
  {
    user: {
      id: 'usr_student',
      institutionalId: 'STU-60412',
      name: { en: 'Tahmid Rahman', bn: 'তাহমিদ রহমান' },
      title: { en: 'Class 9, Section B', bn: 'নবম শ্রেণি, শাখা খ' },
    },
    roles: ['student'],
  },
  {
    user: {
      id: 'usr_guardian',
      institutionalId: 'GRD-60412',
      name: { en: 'Shirin Rahman', bn: 'শিরিন রহমান' },
      title: { en: 'Guardian of Tahmid Rahman', bn: 'তাহমিদ রহমানের অভিভাবক' },
    },
    roles: ['guardian'],
  },
  {
    user: {
      id: 'usr_finance',
      institutionalId: 'ACC-1007',
      name: { en: 'Jahangir Kabir', bn: 'জাহাঙ্গীর কবির' },
      title: { en: 'Accounts officer', bn: 'হিসাব কর্মকর্তা' },
    },
    roles: ['finance'],
  },
  {
    user: {
      id: 'usr_inventory',
      institutionalId: 'INV-1004',
      name: { en: 'Selina Khatun', bn: 'সেলিনা খাতুন' },
      title: { en: 'Store keeper', bn: 'ভান্ডার রক্ষক' },
    },
    roles: ['inventory'],
  },
  {
    user: {
      id: 'usr_hr',
      institutionalId: 'HRM-1002',
      name: { en: 'Anisur Rahman', bn: 'আনিসুর রহমান' },
      title: { en: 'HR officer', bn: 'মানবসম্পদ কর্মকর্তা' },
    },
    roles: ['hr'],
  },
  {
    user: {
      id: 'usr_campus',
      institutionalId: 'CMP-1009',
      name: { en: 'Roksana Parvin', bn: 'রোকসানা পারভীন' },
      title: { en: 'Campus services officer', bn: 'ক্যাম্পাস সেবা কর্মকর্তা' },
    },
    roles: ['campus_services'],
  },
  {
    user: {
      id: 'usr_platform',
      institutionalId: 'ZS-0001',
      name: { en: 'Imran Hossain', bn: 'ইমরান হোসেন' },
      title: { en: 'Zerosoft26 operations', bn: 'জিরোসফট২৬ অপারেশনস' },
    },
    roles: ['platform_admin'],
  },
];

export function findSession(userId: string | undefined): Session | null {
  return demoAccounts.find((account) => account.user.id === userId) ?? null;
}
