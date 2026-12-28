import type { Dataset, PolicyRow } from '../data/types';
import { institutions } from './institutions';

/**
 * Starting settings. Names, emblem and colours of the launch client are real.
 * Contact details are placeholders, and its EIIN is left empty until the school
 * confirms it, so that no invented number is taken for an official one.
 */
export function settingsSeed(slug: string): Dataset['settings'] {
  const { name, shortName, address, theme, enabledWorkspaces, ...rest } = institutions.find(
    (item) => item.slug === slug,
  )!;
  return {
    version: 1,
    profile: {
      name,
      shortName,
      address,
      code: { rajarbag: 'RPLSC', shapla: 'SMS', meghna: 'MSC' }[slug] ?? slug.toUpperCase(),
      eiin: slug === 'rajarbag' ? '' : '000000',
      kind: slug === 'meghna' ? 'college' : slug === 'shapla' ? 'school' : 'school_college',
      phone: '+880 1000-000000',
      email: `office@${slug}.example`,
      website: `https://${slug}.example`,
    },
    theme,
    enabledWorkspaces: [...enabledWorkspaces],
    preferences: {
      defaultLanguage: rest.defaultLanguage,
      timeZone: 'Asia/Dhaka',
      weekStartsOn: rest.weekStartsOn,
      weekend: rest.weekend,
      defaultSectionCapacity: 60,
    },
  };
}

const first = {
  revision: 1,
  effectiveFrom: '2026-01-01',
  demonstration: true,
  savedById: null,
  savedAt: '2026-01-01T09:00:00+06:00',
  note: '',
} satisfies Partial<PolicyRow>;

/** Demonstration defaults. Every one is marked as such until the school saves its own. */
export const policySeeds = (): Dataset['policies'] => ({
  attendance: [
    {
      ...first,
      attendance: {
        targetPercent: 92,
        minimumPercent: 75,
        lateAfterMinutes: 10,
        absentAfterMinutes: 40,
        lateCountsAsPresent: true,
        countBy: 'day',
        officialCheckpoint: 'start_of_day',
        secondCheckpoint: true,
        lessonAttendance: true,
        trackEarlyExit: true,
        excused: 'left_out',
        tellGuardians: true,
        opensBeforeMinutes: 60,
        submitWithinDays: 7,
        registersFrom: '2026-11-01',
      },
    },
  ],
  grading: [
    {
      ...first,
      grading: {
        templates: [
          {
            id: 'gpa-5',
            name: { en: 'GPA 5 scale', bn: 'জিপিএ ৫ স্কেল' },
            maxPoint: 5,
            passPercent: 33,
            optionalSubjectBonus: true,
            isDefault: true,
            bands: [
              { grade: 'A+', from: 80, to: 100, point: 5 },
              { grade: 'A', from: 70, to: 79, point: 4 },
              { grade: 'A-', from: 60, to: 69, point: 3.5 },
              { grade: 'B', from: 50, to: 59, point: 3 },
              { grade: 'C', from: 40, to: 49, point: 2 },
              { grade: 'D', from: 33, to: 39, point: 1 },
              { grade: 'F', from: 0, to: 32, point: 0 },
            ],
          },
        ],
        // Invented for the demo. No board or government rule is meant, and the school has to decide.
        examinations: {
          fractions: 'down',
          absent: 'fail',
          allowExempt: false,
          marksDecimals: 2,
          componentPassing: true,
          gpaMethod: 'equal',
          gpaDecimals: 2,
          gpaRounding: 'down',
          optionalAbovePoint: 2,
          failedCompulsory: 'fails_overall',
          approvalBy: ['principal', 'assistant_head'],
        },
      },
    },
  ],
  discipline: [
    {
      ...first,
      discipline: {
        countWithinDays: 90,
        steps: [
          {
            name: { en: 'Talk with the student', bn: 'শিক্ষার্থীর সঙ্গে কথা বলা' },
            afterIncidents: 1,
            handledBy: 'class_teacher',
            informGuardian: false,
          },
          {
            name: { en: 'Written warning', bn: 'লিখিত সতর্কতা' },
            afterIncidents: 3,
            handledBy: 'assistant_head',
            informGuardian: true,
          },
          {
            name: { en: 'Meeting with the guardian', bn: 'অভিভাবকের সঙ্গে সভা' },
            afterIncidents: 5,
            handledBy: 'principal',
            informGuardian: true,
          },
        ],
        // An example for the demo. The school still has to approve every value of it.
        warnings: {
          levels: [
            {
              name: { en: 'Subject teacher', bn: 'বিষয় শিক্ষক' },
              handledBy: ['subject_teacher', 'class_teacher'],
              reviewWithinDays: 3,
            },
            {
              name: { en: 'Class teacher', bn: 'শ্রেণি শিক্ষক' },
              handledBy: ['class_teacher'],
              reviewWithinDays: 5,
            },
            {
              name: { en: 'Assistant head', bn: 'সহকারী প্রধান' },
              handledBy: ['assistant_head'],
              reviewWithinDays: 5,
            },
            {
              name: { en: 'Principal', bn: 'অধ্যক্ষ' },
              handledBy: ['principal'],
              reviewWithinDays: 7,
            },
          ],
          requireVerification: true,
          mostDeferrals: 2,
          escalateWhenIncomplete: true,
          escalateWhenOverdue: true,
          escalateWhenNotImproved: true,
          allowSkipping: false,
          informGuardianFromLevel: 2,
          guardianAnswerWithinDays: 3,
          warningEndsAfterDays: 30,
          clearanceFromLevel: 3,
          allowRestriction: false,
          clearanceBy: ['principal'],
          overrideBy: ['principal'],
        },
      },
    },
  ],
  approvals: [
    {
      ...first,
      approvals: {
        rules: [
          {
            kind: 'leave',
            approvers: ['principal', 'school_admin'],
            secondApprover: null,
            answerWithinDays: 2,
          },
          {
            kind: 'admission',
            approvers: ['school_admin'],
            secondApprover: null,
            answerWithinDays: 3,
          },
          {
            kind: 'purchase',
            approvers: ['school_admin'],
            secondApprover: 'principal',
            answerWithinDays: 5,
          },
          {
            kind: 'result_correction',
            approvers: ['principal'],
            secondApprover: null,
            answerWithinDays: 3,
          },
        ],
      },
    },
  ],
  corrections: [
    {
      ...first,
      corrections: {
        requestedBy: ['class_teacher', 'subject_teacher'],
        approvedBy: ['exam_controller', 'principal', 'assistant_head', 'school_admin'],
        windowDays: 14,
        reasonRequired: true,
        allowInClosedYear: false,
      },
    },
  ],
});
