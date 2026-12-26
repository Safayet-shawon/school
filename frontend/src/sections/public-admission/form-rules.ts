import * as z from 'zod/mini';
import type {
  ApplicationField,
  ApplicationSubmission,
  BloodGroup,
  DocumentKind,
  Gender,
  PublicAdmission,
  PublicOffer,
  Relationship,
} from '@/api/types';
import { latinDigits, phoneFormat } from '@/shared/digits';
import { bothLanguages, choice, day, optionalText, text } from '@/shared/forms/schemas';
import { uploadOf } from '@/shared/student-records/document-file';

export interface Choice {
  classId: string;
  groupId: string | null;
  shiftId: string;
  campusId: string;
}

export interface GuardianValues {
  name: { en: string; bn: string };
  relationship: string;
  phone: string;
  email: string;
  occupation: string;
}

export interface ApplyValues {
  choice: Choice;
  student: {
    name: { en: string; bn: string };
    dateOfBirth: string;
    gender: string;
    bloodGroup: string;
    religion: string;
    nationality: string;
    previousInstitution: string;
    address: string;
    phone: string;
  };
  guardians: GuardianValues[];
  /** Place in the list of the person the school calls first. */
  primary: number;
  documents: Partial<Record<DocumentKind, File>>;
  declaration: { accurate: boolean; privacy: boolean };
}

export const maxGuardians = 4;
export const emptyGuardian: GuardianValues = {
  name: { en: '', bn: '' },
  relationship: '',
  phone: '',
  email: '',
  occupation: '',
};

export const emptyValues = (): ApplyValues => ({
  choice: { classId: '', groupId: null, shiftId: '', campusId: '' },
  student: {
    name: { en: '', bn: '' },
    dateOfBirth: '',
    gender: '',
    bloodGroup: '',
    religion: '',
    nationality: '',
    previousInstitution: '',
    address: '',
    phone: '',
  },
  guardians: [emptyGuardian],
  primary: 0,
  documents: {},
  declaration: { accurate: false, privacy: false },
});

export const steps = ['choice', 'student', 'guardians', 'documents', 'review'] as const;
export type Step = (typeof steps)[number];

/** What each step answers for before the next one opens. */
export const partsOf: Record<Step, readonly (keyof ApplyValues)[]> = {
  choice: ['choice'],
  student: ['student'],
  guardians: ['guardians'],
  documents: ['documents'],
  review: ['declaration'],
};

export const ruleFor = (admission: PublicAdmission, field: ApplicationField) =>
  admission.fields.find((item) => item.field === field)?.rule ?? 'hidden';

const phone = (required: boolean) =>
  z.string().check(
    z.trim(),
    z.refine((value) => !required || value !== '', { error: 'required', abort: true }),
    z.refine((value) => value === '' || phoneFormat.test(latinDigits(value)), 'phone'),
  );

const email = (required: boolean) =>
  z.string().check(
    z.trim(),
    z.refine((value) => !required || value !== '', { error: 'required', abort: true }),
    z.refine((value) => value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'email'),
  );

/** The form asks exactly what the school set for this admission. The API checks it all again. */
export function applySchema(admission: PublicAdmission) {
  const needs = (field: ApplicationField) => ruleFor(admission, field) === 'required';
  const line = (field: ApplicationField, max: number) =>
    needs(field) ? text(max) : optionalText(max);
  return z.object({
    choice: z.any().check((context) => {
      const { classId, groupId, shiftId, campusId } = context.value as Choice;
      const offer = admission.offers.find((item) => item.class.id === classId);
      const missing = [
        !offer && 'classId',
        offer?.choices.some((item) => item.group) && !groupId && 'groupId',
        offer && !shiftId && 'shiftId',
        offer && !campusId && 'campusId',
      ].filter((name) => typeof name === 'string');
      for (const name of missing) {
        context.issues.push({
          code: 'custom',
          input: context.value,
          path: [name],
          message: 'nothing_chosen',
        });
      }
    }),
    student: z.object({
      name: bothLanguages(),
      dateOfBirth: day(),
      gender: line('gender', 20),
      bloodGroup: line('blood_group', 4),
      religion: line('religion', 40),
      nationality: line('nationality', 40),
      previousInstitution: line('previous_institution', 120),
      address: line('address', 240),
      phone: phone(needs('student_phone')),
    }),
    guardians: z.array(
      z.object({
        name: bothLanguages(),
        relationship: choice(),
        phone: phone(true),
        email: email(needs('guardian_email')),
        occupation: line('guardian_occupation', 120),
      }),
    ),
    primary: z.number(),
    documents: z.any().check((context) => {
      const chosen = context.value as ApplyValues['documents'];
      for (const { kind, required } of admission.documents) {
        if (!required || chosen[kind]) continue;
        context.issues.push({
          code: 'custom',
          input: context.value,
          path: [kind],
          message: 'document_missing',
        });
      }
    }),
    declaration: z.any().check((context) => {
      const given = context.value as ApplyValues['declaration'];
      // Each box answers for itself, so the one that is still empty can be pointed out.
      for (const name of ['accurate', 'privacy'] as const) {
        if (given[name]) continue;
        context.issues.push({
          code: 'custom',
          input: context.value,
          path: [name],
          message: 'declaration',
        });
      }
    }),
  });
}

type Choices = PublicOffer['choices'];
const unique = <T extends { id: string }>(items: readonly T[]) => [
  ...new Map(items.map((item) => [item.id, item])).values(),
];

/** The answers still open to a family, each one narrowed by the answers before it. */
export function optionsFor(choices: Choices, { groupId, shiftId }: Choice) {
  const groups = unique(choices.flatMap((item) => item.group ?? []));
  const inGroup = choices.filter((item) => groups.length === 0 || item.group?.id === groupId);
  const inShift = inGroup.filter((item) => item.shift.id === shiftId);
  return {
    groups,
    shifts: unique(inGroup.map((item) => item.shift)),
    campuses: unique(inShift.map((item) => item.campus)),
  };
}

const keep = (options: readonly { id: string }[], chosen: string | null) => {
  if (options.length === 1) return options[0]!.id;
  return options.some((item) => item.id === chosen) ? chosen : null;
};

/** After a change, keeps the later answers that still fit and fills in those without a choice. */
export function settle(choices: Choices, asked: Choice): Choice {
  const next = { ...asked };
  next.groupId = keep(optionsFor(choices, next).groups, next.groupId);
  next.shiftId = keep(optionsFor(choices, next).shifts, next.shiftId) ?? '';
  next.campusId = keep(optionsFor(choices, next).campuses, next.campusId) ?? '';
  return next;
}

const given = <T extends Record<string, unknown>>(values: T) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '')) as Partial<T>;

export function submissionOf(
  cycleId: string,
  submissionKey: string,
  values: ApplyValues,
): ApplicationSubmission {
  const { name, dateOfBirth, gender, bloodGroup, ...rest } = values.student;
  return {
    submissionKey,
    cycleId,
    ...values.choice,
    student: {
      name,
      dateOfBirth,
      ...given(rest),
      ...(gender ? { gender: gender as Gender } : {}),
      ...(bloodGroup ? { bloodGroup: bloodGroup as BloodGroup } : {}),
    },
    guardians: values.guardians.map(({ email: address, occupation, ...guardian }, index) => ({
      ...guardian,
      ...given({ email: address, occupation }),
      relationship: guardian.relationship as Relationship,
      primary: index === values.primary,
    })),
    documents: Object.entries(values.documents).flatMap(([kind, file]) =>
      file ? [uploadOf(kind as DocumentKind, file)] : [],
    ),
    declaration: values.declaration,
  };
}

/** Which step shows the answer that a refusal from the API is about. */
export function stepOfField(field: string): Step {
  if (/^(classId|groupId|shiftId|campusId)$/.test(field)) return 'choice';
  const part = field.split('.')[0];
  return steps.find((step) => step === part) ?? 'review';
}

/** The name of an API field inside this form. */
export const formField = (field: string) => {
  if (stepOfField(field) === 'choice') return `choice.${field}`;
  return field === 'declaration' ? 'declaration.accurate' : field;
};
