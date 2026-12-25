import type { ActivityEntry, AppNotification, Approval, Notice } from '@/api/types';

const text = (en: string, bn: string) => ({ en, bn });
const people = {
  nasrin: text('Nasrin Jahan', 'নাসরিন জাহান'),
  golam: text('Golam Mostafa', 'গোলাম মোস্তফা'),
  sadia: text('Sadia Afrin', 'সাদিয়া আফরিন'),
  selina: text('Selina Khatun', 'সেলিনা খাতুন'),
  shirin: text('Shirin Rahman', 'শিরিন রহমান'),
  rafiq: text('Rafiqul Islam', 'রফিকুল ইসলাম'),
  farhana: text('Farhana Sultana', 'ফারহানা সুলতানা'),
  mahbub: text('Mahbub Alam', 'মাহবুব আলম'),
  anis: text('Anisur Rahman', 'আনিসুর রহমান'),
  lutfor: text('Lutfor Haque', 'লুৎফর হক'),
  mitali: text('Mitali Das', 'মিতালী দাস'),
};

type Seed = [
  kind: Approval['kind'],
  status: Approval['status'],
  title: ReturnType<typeof text>,
  detail: ReturnType<typeof text>,
  by: ReturnType<typeof text>,
  at: string,
  dueToday?: boolean,
];

const seeds: Seed[] = [
  [
    'leave',
    'pending',
    text('Casual leave, 2 days', 'নৈমিত্তিক ছুটি, ২ দিন'),
    text('18 to 19 November, family event', '১৮ থেকে ১৯ নভেম্বর, পারিবারিক অনুষ্ঠান'),
    people.sadia,
    '2026-11-17T09:20:00+06:00',
    true,
  ],
  [
    'admission',
    'pending',
    text('New admission, Class 9', 'নতুন ভর্তি, নবম শ্রেণি'),
    text('Younger sister of a current student', 'বর্তমান এক শিক্ষার্থীর ছোট বোন'),
    people.shirin,
    '2026-11-17T08:45:00+06:00',
    true,
  ],
  [
    'purchase',
    'pending',
    text('Laboratory glassware, ৳48,500', 'পরীক্ষাগারের কাচের সরঞ্জাম, ৳৪৮,৫০০'),
    text(
      '60 beakers and 40 flasks for practical exams',
      'ব্যবহারিক পরীক্ষার জন্য ৬০টি বিকার ও ৪০টি ফ্লাস্ক',
    ),
    people.selina,
    '2026-11-16T15:10:00+06:00',
    true,
  ],
  [
    'result_correction',
    'pending',
    text('Mark correction, Class 10 Chemistry', 'নম্বর সংশোধন, দশম শ্রেণি রসায়ন'),
    text('Roll 27: 68 to 78, adding error on script', 'রোল ২৭: ৬৮ থেকে ৭৮, যোগের ভুল'),
    people.rafiq,
    '2026-11-16T13:35:00+06:00',
  ],
  [
    'admission',
    'pending',
    text('Mid-year admission, Class 7', 'বছরের মাঝামাঝি ভর্তি, সপ্তম শ্রেণি'),
    text(
      'Seat available in Section B, documents checked',
      'শাখা খ-তে আসন আছে, কাগজপত্র যাচাই করা হয়েছে',
    ),
    people.anis,
    '2026-11-16T11:05:00+06:00',
  ],
  [
    'leave',
    'pending',
    text('Medical leave, 5 days', 'চিকিৎসা ছুটি, ৫ দিন'),
    text('From 22 November, doctor’s note attached', '২২ নভেম্বর থেকে, চিকিৎসকের ব্যবস্থাপত্র সংযুক্ত'),
    people.golam,
    '2026-11-15T14:25:00+06:00',
  ],
  [
    'purchase',
    'pending',
    text('Whiteboard markers, ৳6,200', 'হোয়াইটবোর্ড মার্কার, ৳৬,২০০'),
    text('Stock will last about one more week', 'বর্তমান মজুদে আর এক সপ্তাহ চলবে'),
    people.selina,
    '2026-11-15T12:00:00+06:00',
  ],
  [
    'result_correction',
    'pending',
    text('Mark correction, Class 12 Physics', 'নম্বর সংশোধন, দ্বাদশ শ্রেণি পদার্থবিজ্ঞান'),
    text('Roll 14: practical marks were left out', 'রোল ১৪: ব্যবহারিকের নম্বর বাদ পড়েছে'),
    people.mitali,
    '2026-11-15T10:40:00+06:00',
  ],
  [
    'leave',
    'pending',
    text('Half-day leave', 'অর্ধদিবস ছুটি'),
    text('19 November, after the tiffin break', '১৯ নভেম্বর, টিফিন বিরতির পর'),
    people.lutfor,
    '2026-11-12T13:15:00+06:00',
  ],
  [
    'leave',
    'approved',
    text('Casual leave, 1 day', 'নৈমিত্তিক ছুটি, ১ দিন'),
    text('16 November', '১৬ নভেম্বর'),
    people.nasrin,
    '2026-11-12T09:30:00+06:00',
  ],
  [
    'purchase',
    'approved',
    text('Laboratory shelving, ৳72,000', 'পরীক্ষাগারের তাক, ৳৭২,০০০'),
    text('Six steel racks for the chemistry room', 'রসায়ন কক্ষের জন্য ছয়টি স্টিলের তাক'),
    people.selina,
    '2026-11-11T14:50:00+06:00',
  ],
  [
    'admission',
    'approved',
    text('New admission, Class 8', 'নতুন ভর্তি, অষ্টম শ্রেণি'),
    text('Section A, day shift', 'শাখা ক, দিবা শাখা'),
    people.anis,
    '2026-11-10T11:20:00+06:00',
  ],
  [
    'purchase',
    'declined',
    text('Sound system, ৳185,000', 'সাউন্ড সিস্টেম, ৳১,৮৫,০০০'),
    text('Moved to next year’s budget', 'আগামী বছরের বাজেটে স্থানান্তরিত'),
    people.lutfor,
    '2026-11-09T10:10:00+06:00',
  ],
];

export const approvalSeeds: Approval[] = seeds.map(
  ([kind, status, title, detail, requestedBy, requestedAt, dueToday = false], index) => ({
    id: `apr_${String(index + 1).padStart(3, '0')}`,
    kind,
    status,
    title,
    detail,
    requestedBy,
    requestedAt,
    dueToday,
  }),
);

export const noticeSeeds: Notice[] = [
  {
    id: 'ntc_001',
    audience: 'everyone',
    publishedOn: '2026-11-16',
    important: true,
    author: people.mahbub,
    title: text('Annual examination routine is ready', 'বার্ষিক পরীক্ষার রুটিন প্রকাশিত'),
    body: text(
      'Exams for Classes 6 to 9 run from 29 November to 10 December. Seat plans go up on 26 November.',
      'ষষ্ঠ থেকে নবম শ্রেণির পরীক্ষা ২৯ নভেম্বর থেকে ১০ ডিসেম্বর পর্যন্ত। আসন বিন্যাস ২৬ নভেম্বর প্রকাশ করা হবে।',
    ),
  },
  {
    id: 'ntc_002',
    audience: 'guardians',
    publishedOn: '2026-11-15',
    important: false,
    author: people.farhana,
    title: text('Guardian meeting for Class 10', 'দশম শ্রেণির অভিভাবক সভা'),
    body: text(
      'Saturday 21 November at 10:00 in the main auditorium. Please bring the student’s ID card.',
      '২১ নভেম্বর শনিবার সকাল ১০টায় মূল মিলনায়তনে। অনুগ্রহ করে শিক্ষার্থীর পরিচয়পত্র সঙ্গে আনুন।',
    ),
  },
  {
    id: 'ntc_003',
    audience: 'students',
    publishedOn: '2026-11-12',
    important: false,
    author: people.nasrin,
    title: text('Mathematics Olympiad team selection', 'গণিত অলিম্পিয়াড দল নির্বাচন'),
    body: text(
      'Give your name to your mathematics teacher by 18 November. The selection test is on 24 November.',
      '১৮ নভেম্বরের মধ্যে গণিত শিক্ষকের কাছে নাম জমা দাও। বাছাই পরীক্ষা ২৪ নভেম্বর।',
    ),
  },
  {
    id: 'ntc_004',
    audience: 'staff',
    publishedOn: '2026-11-11',
    important: false,
    author: people.farhana,
    title: text('Submit question papers by 19 November', '১৯ নভেম্বরের মধ্যে প্রশ্নপত্র জমা দিন'),
    body: text(
      'Hand sealed papers to the examination office. Late papers need the Principal’s signature.',
      'সিলগালা প্রশ্নপত্র পরীক্ষা শাখায় জমা দিন। দেরিতে জমার জন্য অধ্যক্ষের স্বাক্ষর লাগবে।',
    ),
  },
  {
    id: 'ntc_005',
    audience: 'everyone',
    publishedOn: '2026-11-09',
    important: false,
    author: people.farhana,
    title: text('Winter uniform from 1 December', '১ ডিসেম্বর থেকে শীতকালীন পোশাক'),
    body: text(
      'Navy sweaters without printed logos are allowed until the new stock arrives.',
      'নতুন মজুদ না আসা পর্যন্ত লোগোবিহীন নেভি ব্লু সোয়েটার পরা যাবে।',
    ),
  },
  {
    id: 'ntc_006',
    audience: 'students',
    publishedOn: '2026-11-08',
    important: false,
    author: people.mitali,
    title: text('Return sports kit before exams', 'পরীক্ষার আগে খেলার সরঞ্জাম ফেরত দাও'),
    body: text(
      'All borrowed kit is due by 25 November.',
      'ধার নেওয়া সব সরঞ্জাম ২৫ নভেম্বরের মধ্যে ফেরত দিতে হবে।',
    ),
  },
];

export const activitySeeds: ActivityEntry[] = [
  {
    id: 'act_1',
    kind: 'attendance',
    actor: people.nasrin,
    summary: text('took attendance for Class 9, Section B', 'নবম শ্রেণি, শাখা খ-এর উপস্থিতি নিয়েছেন'),
    at: '2026-11-17T10:31:00+06:00',
  },
  {
    id: 'act_2',
    kind: 'approval',
    actor: people.sadia,
    summary: text('asked for 2 days of casual leave', '২ দিনের নৈমিত্তিক ছুটির আবেদন করেছেন'),
    at: '2026-11-17T09:20:00+06:00',
  },
  {
    id: 'act_3',
    kind: 'staff',
    actor: people.anis,
    summary: text('marked Delwar Hossain absent', 'দেলোয়ার হোসেনকে অনুপস্থিত চিহ্নিত করেছেন'),
    at: '2026-11-17T08:20:00+06:00',
  },
  {
    id: 'act_4',
    kind: 'notice',
    actor: people.mahbub,
    summary: text('published the annual examination routine', 'বার্ষিক পরীক্ষার রুটিন প্রকাশ করেছেন'),
    at: '2026-11-16T16:05:00+06:00',
  },
  {
    id: 'act_5',
    kind: 'admission',
    actor: people.anis,
    summary: text(
      'checked admission documents for Class 7',
      'সপ্তম শ্রেণির ভর্তির কাগজপত্র যাচাই করেছেন',
    ),
    at: '2026-11-16T11:05:00+06:00',
  },
];

export const notificationSeeds: AppNotification[] = [
  {
    id: 'ntf_1',
    kind: 'approval',
    title: text(
      'Sadia Afrin asked for leave from tomorrow',
      'সাদিয়া আফরিন আগামীকাল থেকে ছুটি চেয়েছেন',
    ),
    at: '2026-11-17T09:20:00+06:00',
    read: false,
    target: 'approvals',
  },
  {
    id: 'ntf_2',
    kind: 'attendance',
    title: text(
      'Class 10 attendance is below the 92% target',
      'দশম শ্রেণির উপস্থিতি ৯২% লক্ষ্যমাত্রার নিচে',
    ),
    at: '2026-11-17T09:05:00+06:00',
    read: false,
    target: 'overview',
  },
  {
    id: 'ntf_3',
    kind: 'approval',
    title: text('An admission request is due today', 'একটি ভর্তির আবেদন আজকের মধ্যে দেখতে হবে'),
    at: '2026-11-17T08:45:00+06:00',
    read: false,
    target: 'approvals',
  },
  {
    id: 'ntf_4',
    kind: 'notice',
    title: text(
      'The annual examination routine was published',
      'বার্ষিক পরীক্ষার রুটিন প্রকাশিত হয়েছে',
    ),
    at: '2026-11-16T16:05:00+06:00',
    read: true,
    target: 'notices',
  },
];
