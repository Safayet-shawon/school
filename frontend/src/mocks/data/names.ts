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
};
