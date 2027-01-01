import { http, HttpResponse } from 'msw';
import type {
  Promotion,
  PromotionDecision,
  PromotionInput,
  PromotionLineInput,
  PromotionSummary,
  PromotionUpdate,
  Session,
  VersionedReason,
  VersionOnly,
} from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { clock } from '../clock';
import { audit } from '../data/audit';
import { closeEnrollments, openEnrollment } from '../data/lifecycle';
import { yearClosed } from '../data/links';
import { actorName, plain } from '../data/names';
import {
  enrollmentStatus,
  isOpen,
  memberOf,
  placementOf,
  sectionOf,
  studentName,
  yearRef,
} from '../data/students';
import type { Dataset, PromotionLineRow, PromotionRow } from '../data/types';
import {
  fieldsProblem,
  missing,
  nextId,
  open,
  paginate,
  problem,
  queryOf,
  reasonNeeded,
  reasonCode,
  reasonOf,
  reasonProblem,
  stale,
  url,
  type Context,
} from '../http';
import type { Fields } from '../rules/academics';
import {
  checkLines,
  doneLines,
  fromEnrollment,
  mayPromote,
  sessionFor,
  suggestLines,
} from '../rules/promotion';
import { bodyOf } from '../rules/shape';
import { shapes } from '../rules/record-shapes';

const decisions: readonly PromotionDecision[] = ['promote', 'repeat', 'complete'];

const cleanLines = (lines: unknown): PromotionLineRow[] =>
  (Array.isArray(lines) ? (lines as Partial<PromotionLineInput>[]) : []).map((line) => {
    const decision = line.decision as PromotionDecision;
    const moves = decision !== 'complete';
    return {
      studentId: String(line.studentId ?? ''),
      decision,
      sectionId: (moves && line.sectionId) || null,
      roll: moves && typeof line.roll === 'number' ? line.roll : null,
      note: reasonOf(line.note),
    };
  });

/** Said of the lines as they were sent, before they are tidied. */
const noteProblems = (lines: unknown): Fields =>
  Object.fromEntries(
    (Array.isArray(lines) ? (lines as Partial<PromotionLineInput>[]) : []).flatMap(
      (line, index) => {
        const code = reasonCode(line.note);
        return code ? [[`lines.${index}.note`, code]] : [];
      },
    ),
  );

/** A draft may hold lines with problems. It may never hold students out of the caller's reach. */
function lineProblems(data: Dataset, session: Session, lines: readonly PromotionLineRow[]): Fields {
  const fields: Fields = {};
  if (lines.length === 0) fields.lines = 'required';
  if (lines.length > 300) fields.lines = 'too_many';
  for (const [index, line] of lines.entries()) {
    const student = data.students.find((row) => row.id === line.studentId);
    if (!student || !mayPromote(data, session, student)) {
      fields[`lines.${index}.studentId`] = 'unknown';
    }
    if (!decisions.includes(line.decision)) fields[`lines.${index}.decision`] = 'required';
    if (line.sectionId && !data.sections.some((row) => row.id === line.sectionId)) {
      fields[`lines.${index}.sectionId`] = 'unknown';
    }
  }
  return fields;
}

/** Someone responsible for one part of the school sees a promotion only if all of it is theirs. */
const seesPromotion = (data: Dataset, session: Session, row: PromotionRow) =>
  canEverywhere(session, 'promotions.manage') && canEverywhere(session, 'students.view')
    ? true
    : row.lines.every((line) => {
        const student = data.students.find((item) => item.id === line.studentId);
        return student && mayPromote(data, session, student);
      });

function summaryView(data: Dataset, row: PromotionRow): PromotionSummary {
  const count = (decision: PromotionDecision) =>
    row.lines.filter((line) => line.decision === decision).length;
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    fromYear: yearRef(data, row.fromYearId),
    toYear: yearRef(data, row.toYearId),
    createdBy: actorName(data, row.createdById),
    createdAt: row.createdAt,
    ...(row.closedById ? { closedBy: actorName(data, row.closedById) } : {}),
    ...(row.closedAt ? { closedAt: row.closedAt } : {}),
    ...(row.reason ? { reason: row.reason } : {}),
    counts: { promote: count('promote'), repeat: count('repeat'), complete: count('complete') },
  };
}

function promotionView(data: Dataset, session: Session, row: PromotionRow): Promotion {
  const lines =
    row.status === 'confirmed' ? doneLines(data, row.lines) : checkLines(data, session, row);
  return {
    ...summaryView(data, row),
    lines,
    ready: row.status === 'draft' && lines.every((line) => line.problems.length === 0),
  };
}

function reach(data: Dataset, { session }: Context, promotionId: unknown) {
  const row = data.promotions.find((item) => item.id === promotionId);
  return row && seesPromotion(data, session, row) ? row : missing();
}

const nameOf = (data: Dataset, row: PromotionRow) => {
  const [from, to] = [yearRef(data, row.fromYearId).name, yearRef(data, row.toYearId).name];
  return { en: `${from.en} → ${to.en}`, bn: `${from.bn} → ${to.bn}` };
};

/** Promotion shows names and classes, so seeing students is needed as well as promoting them. */
async function openPromotion(info: Parameters<typeof open>[0]) {
  const seeing = await open(info, 'students.view', { everywhere: false });
  if (seeing instanceof Response) return seeing;
  const holds = seeing.session.membership!.grants.some(
    (grant) => grant.permission === 'promotions.manage',
  );
  return holds ? seeing : problem(403, 'forbidden', 'Requires promotions.manage');
}

/** The year to go to: a later one that is not finished. */
function yearProblems(data: Dataset, fromYearId: string, toYearId: string): Fields {
  const [from, to] = [fromYearId, toYearId].map((id) => data.years.find((row) => row.id === id));
  const fields: Fields = {};
  if (!from) fields.fromYearId = 'required';
  if (!to) fields.toYearId = 'required';
  else if (yearClosed(data, to.id) || !['active', 'upcoming'].includes(to.status)) {
    fields.toYearId = 'inactive_year';
  } else if (from && to.startsOn <= from.startsOn) fields.toYearId = 'not_later';
  return fields;
}

export const promotionHandlers = [
  http.get(url('/promotions'), async (info) => {
    const context = await openPromotion(info);
    if (context instanceof Response) return context;
    const data = context.read();
    const status = queryOf(info.request).get('status');
    const rows = data.promotions
      .filter((row) => seesPromotion(data, context.session, row))
      .filter((row) => !status || row.status === status);
    const page = paginate(context.empty ? [] : rows, info.request);
    return HttpResponse.json({ ...page, items: page.items.map((row) => summaryView(data, row)) });
  }),

  http.get(url('/promotions/candidates'), async (info) => {
    const context = await openPromotion(info);
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const section = data.sections.find((row) => row.id === params.get('sectionId'));
    if (!section) return missing();
    const toYearId = params.get('toYearId') ?? '';
    const fields = yearProblems(data, section.yearId, toYearId);
    if (Object.keys(fields).length > 0) return fieldsProblem(fields);
    const rows = data.enrollments
      .filter((row) => {
        const student = data.students.find((item) => item.id === row.studentId)!;
        return (
          row.sectionId === section.id &&
          enrollmentStatus(data, row) !== 'ended' &&
          student.status === 'active' &&
          mayPromote(data, context.session, student)
        );
      })
      .sort((a, b) => a.roll - b.roll);
    const suggested = suggestLines(data, rows, toYearId);
    return HttpResponse.json(
      (context.empty ? [] : rows).map((row, index) => {
        const student = data.students.find((item) => item.id === row.studentId)!;
        return {
          studentId: student.id,
          name: studentName(data, student),
          institutionalId: memberOf(data, student).institutionalId,
          from: placementOf(data, row),
          roll: row.roll,
          enrolledAlready: data.enrollments.some(
            (item) =>
              item.studentId === student.id &&
              isOpen(data, item) &&
              sectionOf(data, item).yearId === toYearId,
          ),
          suggested: suggested[index]!,
        };
      }),
    );
  }),

  http.post(url('/promotions'), async (info) => {
    const context = await openPromotion(info);
    if (context instanceof Response) return context;
    const body = await bodyOf<PromotionInput>(info.request, shapes.promotion);
    const { session } = context;
    return context.change((data) => {
      const lines = cleanLines(body.lines);
      const fields = {
        ...yearProblems(data, body.fromYearId, body.toYearId),
        ...lineProblems(data, session, lines),
        ...noteProblems(body.lines),
      };
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const row: PromotionRow = {
        id: nextId(data, 'prm'),
        version: 1,
        status: 'draft',
        fromYearId: body.fromYearId,
        toYearId: body.toYearId,
        createdById: session.user.id,
        createdAt: clock.now,
        lines,
      };
      data.promotions.unshift(row);
      audit(data, session, {
        action: 'created',
        resource: 'promotion',
        resourceId: row.id,
        resourceName: nameOf(data, row),
        changes: [{ field: 'students', before: null, after: plain(String(lines.length)) }],
      });
      return HttpResponse.json(promotionView(data, session, row), { status: 201 });
    });
  }),

  http.get(url('/promotions/:promotionId'), async (info) => {
    const context = await openPromotion(info);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = reach(data, context, info.params.promotionId);
    return row instanceof Response
      ? row
      : HttpResponse.json(promotionView(data, context.session, row));
  }),

  http.put(url('/promotions/:promotionId'), async (info) => {
    const context = await openPromotion(info);
    if (context instanceof Response) return context;
    const body = await bodyOf<PromotionUpdate>(info.request, shapes.promotionUpdate);
    const { session } = context;
    return context.change((data) => {
      const row = reach(data, context, info.params.promotionId);
      if (row instanceof Response) return row;
      if (row.version !== body.version) return stale();
      if (row.status !== 'draft') return problem(409, 'record_locked', 'Already finished');
      const lines = cleanLines(body.lines);
      const fields = { ...lineProblems(data, session, lines), ...noteProblems(body.lines) };
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      if (JSON.stringify(lines) !== JSON.stringify(row.lines)) {
        const before = row.lines.length;
        row.lines = lines;
        row.version += 1;
        audit(data, session, {
          action: 'updated',
          resource: 'promotion',
          resourceId: row.id,
          resourceName: nameOf(data, row),
          changes: [
            {
              field: 'students',
              before: plain(String(before)),
              after: plain(String(lines.length)),
            },
          ],
        });
      }
      return HttpResponse.json(promotionView(data, session, row));
    });
  }),

  /** Every line or none. The enrollments students already have are left as they are. */
  http.post(url('/promotions/:promotionId/confirmation'), async (info) => {
    const context = await openPromotion(info);
    if (context instanceof Response) return context;
    const body = await bodyOf<VersionOnly>(info.request, shapes.versionOnly);
    const { session } = context;
    return context.change((data) => {
      const row = reach(data, context, info.params.promotionId);
      if (row instanceof Response) return row;
      if (row.version !== body.version) return stale();
      if (row.status !== 'draft') return problem(409, 'conflict', 'Already finished');
      const years = yearProblems(data, row.fromYearId, row.toYearId);
      if (Object.keys(years).length > 0) return fieldsProblem(years);
      const wrong = checkLines(data, session, row).flatMap((line, index) =>
        line.problems.map((code) => [`lines.${index}`, code]),
      );
      if (wrong.length > 0) {
        const fields = Object.fromEntries(wrong) as Fields;
        return problem(409, 'conflict', 'Some students cannot be promoted', fields);
      }
      const reason = `Promotion ${row.id}`;
      for (const line of row.lines) {
        const student = data.students.find((item) => item.id === line.studentId)!;
        line.fromEnrollmentId = fromEnrollment(data, student.id, row.fromYearId)!.id;
        if (line.decision === 'complete') {
          closeEnrollments(data, session, student, 'completed', reason);
          student.status = 'completed';
          student.version += 1;
          audit(data, session, {
            action: 'status_changed',
            resource: 'student',
            resourceId: student.id,
            resourceName: studentName(data, student),
            changes: [{ field: 'status', before: plain('active'), after: plain('completed') }],
            reason,
          });
          continue;
        }
        const section = data.sections.find((item) => item.id === line.sectionId)!;
        const place = {
          sectionId: section.id,
          sessionId: sessionFor(data, section),
          roll: line.roll!,
        };
        const next = openEnrollment(data, session, student, place, 'promotion', reason);
        line.toEnrollmentId = next.id;
        student.version += 1;
      }
      row.status = 'confirmed';
      row.closedById = session.user.id;
      row.closedAt = clock.now;
      row.version += 1;
      audit(data, session, {
        action: 'promoted',
        resource: 'promotion',
        resourceId: row.id,
        resourceName: nameOf(data, row),
        changes: decisions.flatMap((decision) => {
          const count = row.lines.filter((line) => line.decision === decision).length;
          return count === 0
            ? []
            : [{ field: decision, before: null, after: plain(String(count)) }];
        }),
      });
      return HttpResponse.json(promotionView(data, session, row));
    });
  }),

  http.post(url('/promotions/:promotionId/cancellation'), async (info) => {
    const context = await openPromotion(info);
    if (context instanceof Response) return context;
    const body = await bodyOf<VersionedReason>(info.request, shapes.versionedReason);
    return context.change((data) => {
      const row = reach(data, context, info.params.promotionId);
      if (row instanceof Response) return row;
      if (row.version !== body.version) return stale();
      const unfit = reasonProblem(body.reason);
      if (unfit) return unfit;
      if (row.status !== 'draft') return problem(409, 'conflict', 'Already finished');
      const reason = reasonOf(body.reason);
      if (!reason) return reasonNeeded();
      row.status = 'cancelled';
      row.closedById = context.session.user.id;
      row.closedAt = clock.now;
      row.reason = reason;
      row.version += 1;
      audit(data, context.session, {
        action: 'status_changed',
        resource: 'promotion',
        resourceId: row.id,
        resourceName: nameOf(data, row),
        changes: [{ field: 'status', before: plain('draft'), after: plain('cancelled') }],
        reason,
      });
      return HttpResponse.json(promotionView(data, context.session, row));
    });
  }),
];
