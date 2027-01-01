import type { AuditAction, AuditChange, AuditResource, LocalizedText, Session } from '@/api/types';
import { clock } from '../clock';
import { nameOfId, plain, resourceNames } from './names';
import type { ActivityRecord, AuditRow, Dataset } from './types';

/** Whoever did it. A family without an account is an actor too. */
type Actor = Pick<Session, 'user'>;

const nextId = (data: Dataset, prefix: string) => `${prefix}_new_${(data.created += 1)}`;

/** Adds a line to "Recent activity" on the overview. */
export function record(
  data: Dataset,
  session: Actor,
  kind: ActivityRecord['kind'],
  summary: LocalizedText,
) {
  data.activity.unshift({
    id: nextId(data, 'act'),
    kind,
    actorId: session.user.id,
    summary,
    at: clock.now,
  });
}

const verbs: Partial<Record<AuditAction, LocalizedText>> = {
  created: { en: 'added', bn: 'যোগ করেছেন' },
  updated: { en: 'changed', bn: 'পরিবর্তন করেছেন' },
  status_changed: { en: 'changed the status of', bn: 'অবস্থা পরিবর্তন করেছেন' },
  archived: { en: 'archived', bn: 'আর্কাইভ করেছেন' },
  restored: { en: 'restored', bn: 'ফিরিয়ে এনেছেন' },
  deleted: { en: 'removed', bn: 'মুছে দিয়েছেন' },
  granted: { en: 'gave access to', bn: 'অনুমতি দিয়েছেন' },
  revoked: { en: 'ended access for', bn: 'অনুমতি বাতিল করেছেন' },
  suspended: { en: 'suspended', bn: 'স্থগিত করেছেন' },
  reactivated: { en: 'reactivated', bn: 'আবার চালু করেছেন' },
  invited: { en: 'invited', bn: 'আমন্ত্রণ জানিয়েছেন' },
  imported: { en: 'imported', bn: 'ইমপোর্ট করেছেন' },
  submitted: { en: 'sent', bn: 'পাঠিয়েছেন' },
  verified: { en: 'verified', bn: 'যাচাই করেছেন' },
  rejected: { en: 'refused', bn: 'নাকচ করেছেন' },
  decided: { en: 'decided on', bn: 'বিষয়ে সিদ্ধান্ত দিয়েছেন' },
  enrolled: { en: 'enrolled', bn: 'নিবন্ধন করেছেন' },
  promoted: { en: 'carried out', bn: 'কার্যকর করেছেন' },
};

/**
 * Records about children and their families. "Recent activity" is read by more
 * people than these records are, so there they are never named.
 */
export const personalRecords: ReadonlySet<AuditResource> = new Set<AuditResource>([
  'application',
  'student',
  'enrollment',
  'guardian_link',
  'student_document',
  'promotion',
  'attendance_session',
  'attendance_correction',
  'homework_follow_up',
  'discipline_case',
  'discipline_task',
  'guardian_contact',
  'guardian_meeting',
  'clearance_review',
  'discipline_export',
  'marks_register',
  'mark_adjustment',
  'result_correction',
  'admit_card',
  'guardian_request',
  // Not about a child, but nobody outside the work on a paper may learn what is in it.
  'exam_question',
  'question_paper',
  'ai_generation',
  'ai_draft',
  'ai_answer_key',
  'ai_report',
  'invoice',
  'payment',
  'concession',
  'refund',
  'fee_reminder',
  'finance_exception',
  // Who bought what, and where a supplier is paid.
  'store_sale',
  'store_return',
  'supplier_payment_info',
  // About somebody who works here, so only the full history says whose record it was.
  'employee',
  'staff_schedule',
  'staff_task',
  'staff_correction',
  'staff_event',
  'staff_leave',
  'salary',
  'payroll',
  'payroll_settlement',
  'hr_export',
]);

interface Entry {
  action: AuditAction;
  resource: AuditResource;
  resourceId: string;
  resourceName: LocalizedText;
  changes?: AuditChange[];
  reason?: string;
  /** About a child or a guardian, though the kind of record is not. */
  personal?: boolean;
}

/**
 * Writes the history of one change, inside the same save as the change itself,
 * so neither can exist without the other. Nothing here edits or removes a record.
 */
export function audit(data: Dataset, session: Actor, entry: Entry) {
  const reason = entry.reason?.trim();
  const row: AuditRow = {
    id: nextId(data, 'aud'),
    at: clock.now,
    actorId: session.user.id,
    action: entry.action,
    resource: entry.resource,
    resourceId: entry.resourceId,
    resourceName: entry.resourceName,
    changes: entry.changes ?? [],
    ...(reason ? { reason } : {}),
  };
  data.audit.unshift(row);
  const verb = verbs[entry.action];
  const kind = resourceNames[entry.resource];
  if (verb && (entry.personal || personalRecords.has(entry.resource))) {
    record(data, session, entry.resource === 'application' ? 'admission' : 'administration', {
      en: `${verb.en} one ${kind.en}`,
      bn: `একটি ${kind.bn} ${verb.bn}`,
    });
  } else if (verb && entry.action !== 'decided') {
    const { en, bn } = entry.resourceName;
    record(data, session, 'administration', {
      en: `${verb.en} ${kind.en}: ${en}`,
      bn: `${kind.bn} ${verb.bn}: ${bn}`,
    });
  }
}

const isText = (value: object): value is LocalizedText => 'en' in value && 'bn' in value;

/** Turns a saved value into words. IDs become names, so the history stays readable. */
function describe(data: Dataset, value: unknown): LocalizedText | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') return nameOfId(data, value) ?? plain(value);
  if (typeof value !== 'object') return plain(String(value));
  if (Array.isArray(value)) {
    const parts = value.map((item) => describe(data, item)).filter((item) => item !== null);
    if (parts.length === 0) return null;
    return {
      en: parts.map((item) => item.en).join('; '),
      bn: parts.map((item) => item.bn).join('; '),
    };
  }
  if (isText(value)) return value;
  const parts = Object.values(value)
    .map((item) => describe(data, item))
    .filter((item) => item !== null);
  return {
    en: parts.map((item) => item.en).join(', '),
    bn: parts.map((item) => item.bn).join(', '),
  };
}

/** The fields that differ, with the value before and after. */
export function changesBetween(data: Dataset, before: object, after: object): AuditChange[] {
  const old = before as Record<string, unknown>;
  return Object.entries(after)
    .filter(([key]) => key !== 'version' && key !== 'id')
    .filter(([key, value]) => JSON.stringify(old[key]) !== JSON.stringify(value))
    .map(([field, value]) => ({
      field,
      before: describe(data, old[field]),
      after: describe(data, value),
    }));
}
