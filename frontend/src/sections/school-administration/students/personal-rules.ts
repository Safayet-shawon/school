import * as z from 'zod/mini';
import type { ApplicantDetails } from '@/api/types';
import { day, optionalText } from '../kit/schemas';

/** Only the shape is checked here. Which answers are needed is the school's own rule. */
export const personalSchema = z.object({
  dateOfBirth: day(),
  gender: z.optional(z.nullable(z.string())),
  bloodGroup: z.optional(z.nullable(z.string())),
  religion: optionalText(),
  nationality: optionalText(),
  previousInstitution: optionalText(200),
  address: optionalText(300),
  phone: optionalText(30),
});

/** Every question has a place in the form, answered or not. */
export const answersOf = (person: Omit<ApplicantDetails, 'name'>) => ({
  dateOfBirth: person.dateOfBirth,
  gender: person.gender,
  bloodGroup: person.bloodGroup,
  religion: person.religion ?? '',
  nationality: person.nationality ?? '',
  previousInstitution: person.previousInstitution ?? '',
  address: person.address ?? '',
  phone: person.phone ?? '',
});
