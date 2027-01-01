import type { AuditResource, LocalizedText } from '@/api/types';
import type { Dataset } from './types';

export const plain = (value: string): LocalizedText => ({ en: value, bn: value });

const join = (first: LocalizedText, second: LocalizedText, between = ', '): LocalizedText => ({
  en: `${first.en}${between}${second.en}`,
  bn: `${first.bn}${between}${second.bn}`,
});

type SectionLike = { classId: string; name: LocalizedText };

/** "Class 9, Section B", built from both records so a renamed class shows everywhere. */
export function sectionName(data: Dataset, section: SectionLike): LocalizedText {
  const level = data.classes.find((item) => item.id === section.classId)?.name ?? plain('');
  return {
    en: `${level.en}, Section ${section.name.en}`,
    bn: `${level.bn}, শাখা ${section.name.bn}`,
  };
}

export function mappingName(data: Dataset, mapping: { subjectId: string; classId: string }) {
  const subject = data.subjects.find((item) => item.id === mapping.subjectId)?.name ?? plain('');
  const level = data.classes.find((item) => item.id === mapping.classId)?.name ?? plain('');
  return join(subject, level);
}

/** Families send applications without an account, so the history names them this way. */
export const publicActor = 'public';
const applicant: LocalizedText = { en: 'Family, online', bn: 'পরিবার, অনলাইনে' };

/** A demonstration payment provider reports without an account at the school. */
export const providerActor = 'provider';
const provider: LocalizedText = { en: 'Payment simulation', bn: 'পেমেন্ট সিমুলেশন' };

/** Who did something, also when it was a family without an account. */
export const actorName = (data: Dataset, id: string): LocalizedText =>
  id === publicActor
    ? applicant
    : id === providerActor
      ? provider
      : (data.people[id]?.name ?? plain('—'));

/** The name behind an ID, whichever kind of record it is. Audit entries keep names, not IDs. */
export function nameOfId(data: Dataset, id: string): LocalizedText | undefined {
  const section = data.sections.find((item) => item.id === id);
  if (section) return sectionName(data, section);
  for (const list of [
    data.classes,
    data.groups,
    data.shifts,
    data.subjects,
    data.rooms,
    data.years,
    data.sessions,
    data.terms,
    data.campuses,
  ]) {
    const found = list.find((item) => item.id === id);
    if (found) return found.name;
  }
  return data.people[id]?.name;
}

export const resourceNames: Record<AuditResource, LocalizedText> = {
  institution: { en: 'school settings', bn: 'স্কুলের সেটিংস' },
  campus: { en: 'campus', bn: 'ক্যাম্পাস' },
  academic_year: { en: 'academic year', bn: 'শিক্ষাবর্ষ' },
  academic_session: { en: 'session', bn: 'সেশন' },
  term: { en: 'term', bn: 'পর্ব' },
  shift: { en: 'shift', bn: 'শিফট' },
  class: { en: 'class', bn: 'শ্রেণি' },
  group: { en: 'group', bn: 'বিভাগ' },
  section: { en: 'section', bn: 'শাখা' },
  subject: { en: 'subject', bn: 'বিষয়' },
  subject_mapping: { en: 'subject plan', bn: 'বিষয় বিন্যাস' },
  room: { en: 'room', bn: 'কক্ষ' },
  calendar_event: { en: 'calendar date', bn: 'ক্যালেন্ডারের তারিখ' },
  policy: { en: 'policy', bn: 'নীতিমালা' },
  member: { en: 'account', bn: 'অ্যাকাউন্ট' },
  role: { en: 'role', bn: 'ভূমিকা' },
  assignment: { en: 'access', bn: 'অনুমতি' },
  import: { en: 'import', bn: 'ইমপোর্ট' },
  approval: { en: 'request', bn: 'আবেদন' },
  notice: { en: 'notice', bn: 'নোটিশ' },
  cover: { en: 'cover', bn: 'বদলি শিক্ষক' },
  admission_cycle: { en: 'admission', bn: 'ভর্তি কার্যক্রম' },
  application: { en: 'application', bn: 'ভর্তির আবেদন' },
  enrollment_rules: { en: 'enrollment rules', bn: 'নিবন্ধনের নিয়ম' },
  student: { en: 'student record', bn: 'শিক্ষার্থীর তথ্য' },
  enrollment: { en: 'enrollment', bn: 'শ্রেণিতে নিবন্ধন' },
  guardian_link: { en: 'guardian link', bn: 'অভিভাবক সংযোগ' },
  student_document: { en: 'student document', bn: 'শিক্ষার্থীর কাগজ' },
  promotion: { en: 'promotion', bn: 'শ্রেণি উন্নয়ন' },
  period_template: { en: 'period times', bn: 'পিরিয়ডের সময়সূচি' },
  scheduling_settings: { en: 'scheduling settings', bn: 'রুটিনের সেটিংস' },
  weekly_need: { en: 'weekly periods', bn: 'সাপ্তাহিক পিরিয়ড' },
  availability: { en: 'availability', bn: 'সময়ের সীমা' },
  timetable: { en: 'routine', bn: 'রুটিন' },
  curriculum: { en: 'syllabus', bn: 'পাঠ্যসূচি' },
  syllabus_progress: { en: 'syllabus progress', bn: 'পাঠ্যসূচির অগ্রগতি' },
  lesson_plan: { en: 'lesson plan', bn: 'পাঠ পরিকল্পনা' },
  homework: { en: 'homework', bn: 'বাড়ির কাজ' },
  attendance_session: { en: 'attendance register', bn: 'হাজিরা খাতা' },
  attendance_correction: { en: 'attendance correction', bn: 'হাজিরা সংশোধন' },
  classroom_record: { en: 'lesson record', bn: 'ক্লাসের বিবরণ' },
  homework_follow_up: { en: 'homework follow-up', bn: 'বাড়ির কাজের খোঁজ' },
  discipline_case: { en: 'discipline case', bn: 'শৃঙ্খলা বিষয়ক কেস' },
  discipline_task: { en: 'corrective task', bn: 'সংশোধনমূলক কাজ' },
  guardian_contact: { en: 'message to guardians', bn: 'অভিভাবকের কাছে বার্তা' },
  guardian_meeting: { en: 'guardian meeting', bn: 'অভিভাবক সভা' },
  clearance_review: { en: 'clearance review', bn: 'অনাপত্তি পর্যালোচনা' },
  discipline_export: { en: 'discipline export', bn: 'শৃঙ্খলা তথ্য এক্সপোর্ট' },
  examination: { en: 'examination', bn: 'পরীক্ষা' },
  exam_type: { en: 'kind of examination', bn: 'পরীক্ষার ধরন' },
  exam_schedule: { en: 'examination schedule', bn: 'পরীক্ষার সময়সূচি' },
  marks_register: { en: 'marks register', bn: 'নম্বরের খাতা' },
  mark_adjustment: { en: 'mark adjustment', bn: 'নম্বর সমন্বয়' },
  exam_result: { en: 'examination result', bn: 'পরীক্ষার ফলাফল' },
  result_correction: { en: 'result correction', bn: 'ফলাফল সংশোধন' },
  seating_plan: { en: 'seating plan', bn: 'আসন বিন্যাস' },
  invigilation: { en: 'invigilation duty', bn: 'পরিদর্শনের দায়িত্ব' },
  admit_card: { en: 'admit card', bn: 'প্রবেশপত্র' },
  exam_question: { en: 'examination question', bn: 'পরীক্ষার প্রশ্ন' },
  question_paper: { en: 'question paper', bn: 'প্রশ্নপত্র' },
  fee_category: { en: 'fee category', bn: 'ফির খাত' },
  fee_structure: { en: 'fee structure', bn: 'ফি কাঠামো' },
  invoice_batch: { en: 'batch of invoices', bn: 'একসঙ্গে তৈরি ইনভয়েস' },
  invoice: { en: 'invoice', bn: 'ইনভয়েস' },
  payment: { en: 'payment', bn: 'পেমেন্ট' },
  concession: { en: 'discount or scholarship', bn: 'ছাড় বা বৃত্তি' },
  refund: { en: 'refund', bn: 'ফেরত' },
  fee_reminder: { en: 'fee reminder', bn: 'ফির তাগাদা' },
  ledger_account: { en: 'ledger account', bn: 'হিসাবের খাত' },
  money_entry: { en: 'income or expense', bn: 'আয় বা ব্যয়' },
  journal_entry: { en: 'journal entry', bn: 'জাবেদা দাখিলা' },
  settlement: { en: 'settlement', bn: 'নিষ্পত্তি' },
  finance_exception: { en: 'transaction to check', bn: 'যাচাইযোগ্য লেনদেন' },
  finance_export: { en: 'finance export', bn: 'আর্থিক তথ্য এক্সপোর্ট' },
  leadership_export: { en: 'leadership report export', bn: 'নেতৃত্বের প্রতিবেদন এক্সপোর্ট' },
  stock_item: { en: 'stock item', bn: 'মজুত পণ্য' },
  stock_setup: { en: 'stock list', bn: 'মজুতের তালিকা' },
  stock_issue: { en: 'issue of goods', bn: 'পণ্য প্রদান' },
  stock_move: { en: 'move between stores', bn: 'এক স্টোর থেকে অন্য স্টোরে নেওয়া' },
  stock_count: { en: 'stock count', bn: 'মজুত গণনা' },
  stock_adjustment: { en: 'stock adjustment', bn: 'মজুত সমন্বয়' },
  supplier: { en: 'supplier', bn: 'সরবরাহকারী' },
  supplier_payment_info: { en: 'payment details of a supplier', bn: 'সরবরাহকারীর পরিশোধের তথ্য' },
  requisition: { en: 'purchase request', bn: 'ক্রয়ের চাহিদা' },
  quotation_request: { en: 'request for quotations', bn: 'দরপত্রের অনুরোধ' },
  purchase_order: { en: 'purchase order', bn: 'ক্রয়াদেশ' },
  delivery: { en: 'goods received', bn: 'গৃহীত পণ্য' },
  purchase_return: { en: 'return to a supplier', bn: 'সরবরাহকারীকে ফেরত' },
  supplier_invoice: { en: 'supplier invoice', bn: 'সরবরাহকারীর ইনভয়েস' },
  supplier_payment: { en: 'supplier payment', bn: 'সরবরাহকারীকে পরিশোধ' },
  payable_adjustment: { en: 'correction of a supplier balance', bn: 'সরবরাহকারীর পাওনা সংশোধন' },
  store_sale: { en: 'store sale', bn: 'স্টোরের বিক্রি' },
  store_return: { en: 'store return', bn: 'স্টোরে ফেরত' },
  employee: { en: 'employment record', bn: 'কর্মীর তথ্য' },
  staff_schedule: { en: 'duty schedule', bn: 'দায়িত্বের সময়সূচি' },
  staff_task: { en: 'duty or task', bn: 'দায়িত্ব বা কাজ' },
  staff_correction: { en: 'staff attendance correction', bn: 'কর্মীর হাজিরা সংশোধন' },
  staff_event: { en: 'device event', bn: 'ডিভাইসের তথ্য' },
  leave_type: { en: 'kind of leave', bn: 'ছুটির ধরন' },
  staff_leave: { en: 'staff leave', bn: 'কর্মীর ছুটি' },
  staff_policy: { en: 'staff rules', bn: 'কর্মী নীতিমালা' },
  pay_component: { en: 'allowance or deduction', bn: 'ভাতা বা কর্তন' },
  salary: { en: 'salary', bn: 'বেতন' },
  payroll: { en: 'payroll', bn: 'বেতন প্রস্তুতি' },
  payroll_settlement: { en: 'salary payout', bn: 'বেতন পরিশোধ' },
  hr_export: { en: 'HR export', bn: 'কর্মীর তথ্য এক্সপোর্ট' },
  guardian_request: { en: 'request of a guardian', bn: 'অভিভাবকের অনুরোধ' },
  asset: { en: 'asset', bn: 'সম্পদ' },
  asset_category: { en: 'asset category', bn: 'সম্পদের ধরন' },
  asset_settings: { en: 'asset settings', bn: 'সম্পদের সেটিংস' },
  asset_maintenance: { en: 'asset maintenance', bn: 'সম্পদ রক্ষণাবেক্ষণ' },
  asset_verification: { en: 'asset check', bn: 'সম্পদ যাচাই' },
  asset_disposal: { en: 'asset disposal', bn: 'সম্পদ বাতিল' },
  asset_export: { en: 'asset export', bn: 'সম্পদের তথ্য এক্সপোর্ট' },
  ai_generation: { en: 'AI demonstration run', bn: 'এআই প্রদর্শনীর কাজ' },
  ai_draft: { en: 'AI draft', bn: 'এআই খসড়া' },
  ai_answer_key: { en: 'answers of an AI draft', bn: 'এআই খসড়ার উত্তরমালা' },
  ai_report: { en: 'AI-assisted report', bn: 'এআই সহায়তায় তৈরি প্রতিবেদন' },
  ai_settings: { en: 'AI demonstration settings', bn: 'এআই প্রদর্শনীর সেটিংস' },
};
