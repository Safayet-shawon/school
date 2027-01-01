import { http, HttpResponse } from 'msw';
import type {
  GuardianRevocation,
  GuardianVerification,
  RevocationBasis,
  VerificationMethod,
  VersionOnly,
} from '@/api/types';
import { latinDigits } from '@/shared/digits';
import { clock } from '../clock';
import { audit } from '../data/audit';
import { createIdentity, endRole, startRole, tellAbout } from '../data/lifecycle';
import { plain } from '../data/names';
import { guardianLinkView, reachesStudent, studentName } from '../data/students';
import type { Dataset, GuardianLinkRow } from '../data/types';
import {
  fieldsProblem,
  missing,
  open,
  outOfScope,
  paginate,
  problem,
  queryOf,
  reasonNeeded,
  reasonOf,
  reasonProblem,
  stale,
  url,
  type Context,
} from '../http';
import type { Fields } from '../rules/academics';
import { bodyOf } from '../rules/shape';
import { shapes } from '../rules/record-shapes';

import { cleanId, idProblem } from '../rules/enrollment';

const methods: readonly VerificationMethod[] = ['seen_in_person', 'school_record', 'court_order'];
const bases: readonly RevocationBasis[] = [
  'family_request',
  'court_order',
  'wrong_person',
  'other',
];

const studentOf = (data: Dataset, link: GuardianLinkRow) =>
  data.students.find((row) => row.id === link.studentId)!;

/** A link follows its student: out of reach, it does not exist for this person. */
function reachLink(data: Dataset, { session }: Context, linkId: unknown) {
  const link = data.guardianLinks.find((row) => row.id === linkId);
  if (!link || !reachesStudent(data, session, 'guardians.view', studentOf(data, link))) {
    return missing();
  }
  return reachesStudent(data, session, 'guardians.manage', studentOf(data, link))
    ? link
    : outOfScope();
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const guardianHandlers = [
  http.get(url('/guardian-links'), async (info) => {
    const context = await open(info, 'guardians.view', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const params = queryOf(info.request);
    const q = latinDigits(params.get('q')?.trim().toLowerCase() ?? '');
    const items = data.guardianLinks
      .filter((row) => {
        const student = studentOf(data, row);
        if (!reachesStudent(data, context.session, 'guardians.view', student)) return false;
        if (params.get('status') && row.status !== params.get('status')) return false;
        const child = studentName(data, student);
        return (
          !q || `${row.name.en} ${row.name.bn} ${child.en} ${child.bn}`.toLowerCase().includes(q)
        );
      })
      .sort(
        // What waits for a decision comes first.
        (a, b) =>
          Number(b.status === 'pending') - Number(a.status === 'pending') ||
          b.requestedAt.localeCompare(a.requestedAt) ||
          a.name.en.localeCompare(b.name.en),
      );
    const page = paginate(context.empty ? [] : items, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => guardianLinkView(data, row)),
    });
  }),

  /**
   * The decision that gives a guardian access. A name or a phone number that
   * matches is never enough: someone authorised states how it was established,
   * and an account that exists already is only used by its exact ID.
   */
  http.post(url('/guardian-links/:linkId/verification'), async (info) => {
    const context = await open(info, 'guardians.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<GuardianVerification>(info.request, shapes.verification);
    return context.change((data) => {
      const link = reachLink(data, context, info.params.linkId);
      if (link instanceof Response) return link;
      if (link.version !== body.version) return stale();
      const unfit = reasonProblem(body.note, 'note');
      if (unfit) return unfit;
      if (link.status !== 'pending') return problem(409, 'conflict', 'Already decided');
      const note = reasonOf(body.note);
      const refused = body.decision === 'rejected';
      if (!refused && body.decision !== 'verified') {
        return fieldsProblem({ decision: 'required' });
      }
      const student = studentOf(data, link);
      if (refused) {
        if (!note) return fieldsProblem({ note: 'required' });
      } else {
        const fields: Fields = {};
        if (!methods.includes(body.method)) fields.method = 'required';
        if (body.method === 'court_order' && !note) fields.note = 'required';
        const code = cleanId(body.institutionalId);
        const known = body.existing
          ? data.members.find((row) => row.institutionalId.toUpperCase() === code)
          : undefined;
        if (body.existing) {
          const taken = data.guardianLinks.some(
            (row) =>
              row.memberId === known?.id &&
              row.studentId === student.id &&
              row.status === 'verified',
          );
          if (!known || known.category === 'student') fields.institutionalId = 'unknown_code';
          else if (known.userId === context.session.user.id) fields.institutionalId = 'self';
          else if (known.status === 'suspended') fields.institutionalId = 'suspended';
          else if (taken) fields.institutionalId = 'already_linked';
          else {
            const { en, bn } = data.people[known.userId]!.name;
            const matches = sameName(en, link.name.en) || sameName(bn, link.name.bn);
            if (!matches && !note) fields.note = 'name_differs';
          }
        } else {
          const wrong = idProblem(data, code);
          if (wrong) fields.institutionalId = wrong;
          if (body.start !== 'active' && body.start !== 'invited') fields.start = 'required';
        }
        if (Object.keys(fields).length > 0) return fieldsProblem(fields);
        const member =
          known ??
          createIdentity(data, context.session, 'guardian', {
            name: link.name,
            institutionalId: code,
            start: body.start,
          });
        startRole(data, context.session, member.id, 'guardian', `Guardian link ${link.id}`);
        link.memberId = member.id;
        link.method = body.method;
        tellAbout(data, { userId: member.userId }, 'overview', {
          en: 'You can now see the record of a student linked to you',
          bn: 'আপনার সঙ্গে যুক্ত একজন শিক্ষার্থীর তথ্য এখন দেখতে পারবেন',
        });
      }
      link.status = refused ? 'rejected' : 'verified';
      if (refused) link.primary = false;
      link.decidedById = context.session.user.id;
      link.decidedAt = clock.now;
      if (note) link.note = note;
      link.version += 1;
      audit(data, context.session, {
        action: refused ? 'rejected' : 'verified',
        resource: 'guardian_link',
        resourceId: link.id,
        resourceName: link.name,
        changes: [
          { field: 'student', before: null, after: studentName(data, student) },
          { field: 'status', before: plain('pending'), after: plain(link.status) },
          ...(link.method ? [{ field: 'method', before: null, after: plain(link.method) }] : []),
        ],
        reason: note,
      });
      return HttpResponse.json(guardianLinkView(data, link));
    });
  }),

  http.post(url('/guardian-links/:linkId/revocation'), async (info) => {
    const context = await open(info, 'guardians.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<GuardianRevocation>(info.request, shapes.revocation);
    return context.change((data) => {
      const link = reachLink(data, context, info.params.linkId);
      if (link instanceof Response) return link;
      if (link.version !== body.version) return stale();
      const unfit = reasonProblem(body.reason);
      if (unfit) return unfit;
      if (link.status !== 'verified') return problem(409, 'conflict', 'This link is not in force');
      if (!bases.includes(body.basis)) return fieldsProblem({ basis: 'required' });
      const reason = reasonOf(body.reason);
      if (!reason) return reasonNeeded();
      link.status = 'revoked';
      link.primary = false;
      link.basis = body.basis;
      link.endedById = context.session.user.id;
      link.endedAt = clock.now;
      link.endReason = reason;
      link.version += 1;
      // The guardian role follows the links. Without any left there is nothing it could open.
      const others = data.guardianLinks.some(
        (row) => row.memberId === link.memberId && row.status === 'verified',
      );
      if (!others) endRole(data, context.session, link.memberId!, 'guardian', reason);
      audit(data, context.session, {
        action: 'revoked',
        resource: 'guardian_link',
        resourceId: link.id,
        resourceName: link.name,
        changes: [
          { field: 'student', before: studentName(data, studentOf(data, link)), after: null },
          { field: 'status', before: plain('verified'), after: plain('revoked') },
          { field: 'basis', before: null, after: plain(body.basis) },
        ],
        reason,
      });
      return HttpResponse.json(guardianLinkView(data, link));
    });
  }),

  http.post(url('/guardian-links/:linkId/primary'), async (info) => {
    const context = await open(info, 'guardians.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyOf<VersionOnly>(info.request, shapes.versionOnly);
    return context.change((data) => {
      const link = reachLink(data, context, info.params.linkId);
      if (link instanceof Response) return link;
      if (link.version !== body.version) return stale();
      if (link.primary || !['pending', 'verified'].includes(link.status)) {
        return problem(409, 'conflict', 'This cannot be the first contact');
      }
      const before = data.guardianLinks.find(
        (row) => row.studentId === link.studentId && row.primary,
      );
      if (before) {
        before.primary = false;
        before.version += 1;
      }
      link.primary = true;
      link.version += 1;
      audit(data, context.session, {
        action: 'updated',
        resource: 'guardian_link',
        resourceId: link.id,
        resourceName: link.name,
        changes: [{ field: 'primary', before: before?.name ?? null, after: link.name }],
      });
      return HttpResponse.json(guardianLinkView(data, link));
    });
  }),
];
