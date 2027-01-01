import type {
  ApprovalPolicy,
  AttendancePolicy,
  CorrectionPolicy,
  DisciplinePolicy,
  ExamRules,
  GradeBand,
  GradingPolicy,
  GradingTemplate,
  PolicyKind,
  PolicyRevision,
  RoleId,
  WarningPolicy,
} from '@/api/types';
import { isCalendarDay } from '@/shared/calendar-day';

/**
 * The checks a policy must pass. The form uses them while someone types and the
 * API uses them again on save, so both always agree.
 */
export interface BandIssue {
  code: 'gap' | 'overlap' | 'start' | 'end' | 'order' | 'points' | 'duplicate' | 'number';
  /** The marks concerned, lowest first. */
  from: number;
  to: number;
}

const whole = (value: number, low: number, high: number) =>
  Number.isInteger(value) && value >= low && value <= high;

/** Finds marks that no grade covers, marks that two grades cover, and points out of order. */
export function bandIssues(bands: readonly GradeBand[], maxPoint: number): BandIssue[] {
  const issues: BandIssue[] = [];
  const sorted = [...bands].sort((a, b) => a.from - b.from);
  const seen = new Set<string>();
  for (const { grade, from, to, point } of sorted) {
    if (!whole(from, 0, 100) || !whole(to, 0, 100)) issues.push({ code: 'number', from, to });
    else if (from > to) issues.push({ code: 'order', from, to });
    if (!Number.isFinite(point) || point < 0 || point > maxPoint) {
      issues.push({ code: 'points', from, to });
    }
    const name = grade.trim().toUpperCase();
    if (!name || seen.has(name)) issues.push({ code: 'duplicate', from, to });
    seen.add(name);
  }
  if (issues.length > 0 || sorted.length === 0) return issues;
  if (sorted[0]!.from > 0) issues.push({ code: 'start', from: 0, to: sorted[0]!.from - 1 });
  sorted.forEach((band, index) => {
    const next = sorted[index + 1];
    if (!next) {
      if (band.to < 100) issues.push({ code: 'end', from: band.to + 1, to: 100 });
      return;
    }
    if (next.from > band.to + 1) {
      issues.push({ code: 'gap', from: band.to + 1, to: next.from - 1 });
    } else if (next.from <= band.to) {
      issues.push({ code: 'overlap', from: next.from, to: Math.min(band.to, next.to) });
    }
    if (next.point < band.point) issues.push({ code: 'points', from: next.from, to: next.to });
  });
  return issues;
}

const named = (text: { en: string; bn: string }) => Boolean(text.en.trim() && text.bn.trim());

function templateProblem(template: GradingTemplate): string | null {
  if (!named(template.name)) return 'required';
  if (template.bands.length < 2) return 'bands';
  if (bandIssues(template.bands, template.maxPoint).length > 0) return 'bands';
  // Passing must begin where a grade begins, or one grade would both pass and fail.
  return template.bands.some((band) => band.from === template.passPercent) ? null : 'pass';
}

type Fields = Record<string, string>;

const attendance = (policy: AttendancePolicy): Fields => {
  const fields: Fields = {};
  if (!whole(policy.targetPercent, 1, 100)) fields.targetPercent = 'percent';
  if (!whole(policy.minimumPercent, 0, 100)) fields.minimumPercent = 'percent';
  else if (policy.minimumPercent > policy.targetPercent) fields.minimumPercent = 'above_target';
  if (!whole(policy.lateAfterMinutes, 0, 240)) fields.lateAfterMinutes = 'number';
  if (!whole(policy.absentAfterMinutes, 1, 480)) fields.absentAfterMinutes = 'number';
  else if (policy.absentAfterMinutes <= policy.lateAfterMinutes) {
    fields.absentAfterMinutes = 'before_late';
  }
  if (!whole(policy.opensBeforeMinutes, 0, 240)) fields.opensBeforeMinutes = 'number';
  if (!whole(policy.submitWithinDays, 0, 60)) fields.submitWithinDays = 'number';
  if (!isCalendarDay(policy.registersFrom)) fields.registersFrom = 'required';
  // A choice nobody offered is refused, never read as one of the others.
  const choices = {
    countBy: ['day', 'session'],
    officialCheckpoint: ['start_of_day', 'after_break'],
    excused: ['left_out', 'absent'],
  } as const;
  for (const key of ['countBy', 'officialCheckpoint', 'excused'] as const) {
    if (!(choices[key] as readonly string[]).includes(policy[key])) fields[key] = 'malformed';
  }
  for (const key of [
    'lateCountsAsPresent',
    'secondCheckpoint',
    'lessonAttendance',
    'trackEarlyExit',
    'tellGuardians',
  ] as const) {
    if (typeof policy[key] !== 'boolean') fields[key] = 'malformed';
  }
  return fields;
};

/** Who may approve marks. Whoever enters or verifies them is no choice, so the work stays apart. */
export const markApprovers: readonly RoleId[] = ['school_admin', 'principal', 'assistant_head'];

function examinations(rules: ExamRules): Fields {
  if (typeof rules !== 'object' || rules === null) return { examinations: 'malformed' };
  const fields: Fields = {};
  const choices = {
    fractions: ['down', 'half_up'],
    absent: ['fail', 'zero', 'incomplete'],
    gpaMethod: ['equal', 'weighted'],
    gpaRounding: ['down', 'half_up'],
    failedCompulsory: ['fails_overall', 'counts_only'],
  } as const;
  for (const key of Object.keys(choices) as (keyof typeof choices)[]) {
    if (!(choices[key] as readonly string[]).includes(rules[key])) {
      fields[`examinations.${key}`] = 'malformed';
    }
  }
  for (const key of ['allowExempt', 'componentPassing'] as const) {
    if (typeof rules[key] !== 'boolean') fields[`examinations.${key}`] = 'malformed';
  }
  if (!whole(rules.marksDecimals, 0, 2)) fields['examinations.marksDecimals'] = 'number';
  if (!whole(rules.gpaDecimals, 0, 3)) fields['examinations.gpaDecimals'] = 'number';
  const above = rules.optionalAbovePoint;
  if (!Number.isFinite(above) || above < 0 || above > 10) {
    fields['examinations.optionalAbovePoint'] = 'number';
  }
  if (!Array.isArray(rules.approvalBy) || rules.approvalBy.length === 0) {
    fields['examinations.approvalBy'] = 'required';
  } else if (!rules.approvalBy.every((role) => markApprovers.includes(role))) {
    fields['examinations.approvalBy'] = 'malformed';
  }
  return fields;
}

const grading = ({ templates, examinations: rules }: GradingPolicy): Fields => {
  const fields: Fields = {};
  if (templates.length === 0) return { templates: 'required' };
  templates.forEach((template, index) => {
    const problem = templateProblem(template);
    if (problem) fields[`templates.${index}`] = problem;
  });
  if (templates.filter((item) => item.isDefault).length !== 1) fields.templates = 'one_default';
  // Revisions from before the examinations have none, and stay as they are.
  if (rules !== undefined) Object.assign(fields, examinations(rules));
  return fields;
};

const staff: ReadonlySet<RoleId> = new Set<RoleId>([
  'school_admin',
  'principal',
  'delegated_admin',
  'assistant_head',
  'class_teacher',
  'subject_teacher',
]);

/** Without anybody a case would stop for good, so every level and decision needs a role. */
const rolesProblem = (roles: readonly RoleId[] | undefined) => {
  if (!Array.isArray(roles) || roles.length === 0) return 'required';
  return roles.every((role) => staff.has(role)) ? null : 'malformed';
};

function warnings(policy: WarningPolicy): Fields {
  if (typeof policy !== 'object' || policy === null) return { warnings: 'malformed' };
  const fields: Fields = {};
  if (!Array.isArray(policy.levels) || policy.levels.length !== 4) {
    fields['warnings.levels'] = 'malformed';
  } else {
    policy.levels.forEach((level, index) => {
      const at = `warnings.levels.${index}`;
      const roles = rolesProblem(level.handledBy);
      if (!level.name || !named(level.name)) fields[`${at}.name.en`] = 'required';
      if (roles) fields[`${at}.handledBy`] = roles;
      if (!whole(level.reviewWithinDays, 1, 60)) fields[`${at}.reviewWithinDays`] = 'number';
    });
  }
  const numbers = {
    mostDeferrals: [0, 10],
    guardianAnswerWithinDays: [1, 60],
    warningEndsAfterDays: [0, 366],
    informGuardianFromLevel: [1, 4],
    clearanceFromLevel: [1, 4],
  } as const;
  for (const key of Object.keys(numbers) as (keyof typeof numbers)[]) {
    const [low, high] = numbers[key];
    if (!whole(policy[key], low, high)) fields[`warnings.${key}`] = 'number';
  }
  for (const key of [
    'requireVerification',
    'escalateWhenIncomplete',
    'escalateWhenOverdue',
    'escalateWhenNotImproved',
    'allowSkipping',
    'allowRestriction',
  ] as const) {
    if (typeof policy[key] !== 'boolean') fields[`warnings.${key}`] = 'malformed';
  }
  for (const key of ['clearanceBy', 'overrideBy'] as const) {
    const roles = rolesProblem(policy[key]);
    if (roles) fields[`warnings.${key}`] = roles;
  }
  return fields;
}

const discipline = ({ countWithinDays, steps, warnings: levels }: DisciplinePolicy): Fields => {
  const fields: Fields = {};
  if (!whole(countWithinDays, 1, 366)) fields.countWithinDays = 'number';
  if (steps.length === 0) fields.steps = 'required';
  steps.forEach((step, index) => {
    if (!named(step.name)) fields[`steps.${index}`] = 'required';
    else if (!whole(step.afterIncidents, 1, 100)) fields[`steps.${index}`] = 'number';
    else if (index > 0 && step.afterIncidents <= steps[index - 1]!.afterIncidents) {
      fields[`steps.${index}`] = 'step_order';
    }
  });
  // Revisions from before the levels have none, and stay as they are.
  if (levels !== undefined) Object.assign(fields, warnings(levels));
  return fields;
};

const approvals = ({ rules }: ApprovalPolicy): Fields => {
  const fields: Fields = {};
  rules.forEach((rule, index) => {
    if (rule.approvers.length === 0) fields[`rules.${index}`] = 'required';
    else if (rule.secondApprover && rule.approvers.includes(rule.secondApprover)) {
      fields[`rules.${index}`] = 'same_approver';
    } else if (!whole(rule.answerWithinDays, 1, 60)) fields[`rules.${index}`] = 'number';
  });
  return fields;
};

const corrections = (policy: CorrectionPolicy): Fields => {
  const fields: Fields = {};
  if (policy.requestedBy.length === 0) fields.requestedBy = 'required';
  if (policy.approvedBy.length === 0) fields.approvedBy = 'required';
  if (!whole(policy.windowDays, 1, 366)) fields.windowDays = 'number';
  return fields;
};

export type PolicyBody = Partial<Pick<PolicyRevision, PolicyKind>>;

/** What is wrong with a policy, by field. Empty when it can be saved. */
export function policyProblems(kind: PolicyKind, body: PolicyBody): Fields {
  switch (kind) {
    case 'attendance':
      return body.attendance ? attendance(body.attendance) : { attendance: 'required' };
    case 'grading':
      return body.grading ? grading(body.grading) : { grading: 'required' };
    case 'discipline':
      return body.discipline ? discipline(body.discipline) : { discipline: 'required' };
    case 'approvals':
      return body.approvals ? approvals(body.approvals) : { approvals: 'required' };
    case 'corrections':
      return body.corrections ? corrections(body.corrections) : { corrections: 'required' };
  }
}
