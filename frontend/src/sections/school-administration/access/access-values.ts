import * as z from 'zod/mini';
import type { AccessRequest, Permission, RoleId, Scope } from '@/api/types';
import { choice, ids, optionalText } from '../kit/schemas';

/** The form keeps every kind of scope side by side. Only the chosen one is sent. */
export interface AccessValues {
  memberId: string;
  role: RoleId;
  kind: Scope['kind'];
  campusId: string;
  shift: string;
  yearId: string;
  classIds: string[];
  sectionIds: string[];
  subjectId: string;
  permissions: Permission[];
  endsOn: string;
  reason: string;
}

const needed: Record<Scope['kind'], readonly (keyof AccessValues)[]> = {
  institution: [],
  campus: ['campusId'],
  shift: ['shift'],
  year: ['yearId'],
  classes: ['classIds'],
  sections: ['sectionIds'],
  subject: ['subjectId', 'sectionIds'],
};

export const accessSchema = z
  .object({
    memberId: choice(),
    role: choice(),
    kind: choice(),
    campusId: z.string(),
    shift: z.string(),
    yearId: z.string(),
    classIds: ids(),
    sectionIds: ids(),
    subjectId: z.string(),
    permissions: ids(),
    endsOn: z.string(),
    reason: optionalText(300),
  })
  .check((context) => {
    const value = context.value as unknown as AccessValues;
    const delegated = value.role === 'delegated_admin';
    const fields: (keyof AccessValues)[] = [
      ...needed[value.kind],
      ...(delegated ? (['permissions', 'endsOn'] as const) : []),
    ];
    for (const field of fields) {
      if (value[field].length > 0) continue;
      context.issues.push({
        code: 'custom',
        input: context.value,
        path: [field],
        message:
          field === 'permissions' ? 'nothing_chosen' : field === 'endsOn' ? 'end_date' : 'required',
      });
    }
  });

function scopeOf(values: AccessValues): Scope {
  switch (values.kind) {
    case 'institution':
      return { kind: 'institution' };
    case 'campus':
      return { kind: 'campus', campusId: values.campusId };
    case 'shift':
      return { kind: 'shift', shift: values.shift };
    case 'year':
      return { kind: 'year', yearId: values.yearId };
    case 'classes':
      return { kind: 'classes', classIds: values.classIds };
    case 'sections':
      return { kind: 'sections', sectionIds: values.sectionIds };
    case 'subject':
      return { kind: 'subject', subjectId: values.subjectId, sectionIds: values.sectionIds };
  }
}

export const requestOf = (values: AccessValues): AccessRequest => ({
  memberId: values.memberId,
  role: values.role,
  scope: scopeOf(values),
  ...(values.role === 'delegated_admin'
    ? { permissions: values.permissions, endsOn: values.endsOn }
    : {}),
  ...(values.reason.trim() ? { reason: values.reason.trim() } : {}),
});
