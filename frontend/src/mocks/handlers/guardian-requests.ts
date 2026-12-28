import { http, HttpResponse } from 'msw';
import type {
  GuardianRequestAnswer,
  GuardianRequestInput,
  GuardianRequestStatus,
  VersionOnly,
} from '@/api/types';
import { clock, today } from '../clock';
import { audit } from '../data/audit';
import {
  isOpenRequest,
  nextStates,
  reachesRequest,
  requestView,
  staffRequestView,
  tellOffice,
  tellRequester,
} from '../data/guardian-requests';
import { resourceNames } from '../data/names';
import type { Dataset, GuardianRequestRow } from '../data/types';
import {
  fieldsProblem,
  missing,
  nextId,
  open,
  paginate,
  problem,
  queryOf,
  stale,
  url,
  type Context,
} from '../http';
import type { Fields } from '../rules/academics';
import { portalShapes as shapes } from '../rules/portal-shapes';
import { bodyAs } from '../rules/shape';
import { bodyForPrint, printOf, sentBefore } from '../sent-requests';
import { forbidden, holdsRole, linksInForce } from './own-records';

/**
 * Appointments and complaints. A guardian writes about a child whose link is in force and reads
 * only what they sent themselves. The office answers inside its own part of the school.
 */
const mine = (data: Dataset, context: Context) => {
  const children = new Set(linksInForce(data, context).map((row) => row.studentId));
  return data.guardianRequests.filter(
    (row) => row.byId === context.session.user.id && children.has(row.studentId),
  );
};

function addStep(
  data: Dataset,
  { session }: Context,
  row: GuardianRequestRow,
  status: GuardianRequestStatus,
  note = '',
) {
  row.status = status;
  row.history.push({ at: clock.now, status, note, byId: session.user.id });
  audit(data, session, {
    action: status === 'submitted' ? 'submitted' : 'updated',
    resource: 'guardian_request',
    resourceId: row.id,
    // The matter itself stays with the request. The history only says that something was sent.
    resourceName: resourceNames.guardian_request,
  });
}

const refused = (reason: string) =>
  problem(409, 'conflict', 'Not possible in the present state of this request', {
    request: reason,
  });

export const guardianRequestHandlers = [
  http.get(url('/me/requests'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!holdsRole(context, 'guardian')) return forbidden();
    const data = context.read();
    return HttpResponse.json(
      context.empty ? [] : mine(data, context).map((row) => requestView(data, row)),
    );
  }),

  http.post(url('/me/children/:studentId/requests'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!holdsRole(context, 'guardian')) return forbidden();
    const { request } = info;
    const print = printOf(request, await bodyForPrint(request));
    const body = await bodyAs<GuardianRequestInput>(request, shapes.request);
    if (body instanceof Response) return body;
    const studentId = String(info.params.studentId);
    return context.change((data) => {
      // Asked before anything else, so a link that ended also ends what can be sent again.
      if (!linksInForce(data, context).some((row) => row.studentId === studentId)) return missing();
      const before = sentBefore(data.familyRequests, context.session, body.submissionKey, print);
      if (before instanceof Response) return before;
      if (before) {
        const row = mine(data, context).find((item) => item.id === before);
        return row ? HttpResponse.json(requestView(data, row), { status: 201 }) : missing();
      }
      const fields: Fields = {};
      if (body.preferredOn && body.preferredOn < today()) fields.preferredOn = 'past';
      if (body.kind === 'complaint') {
        if (body.preferredOn) fields.preferredOn = 'only_appointment';
        if (body.preferredTime) fields.preferredTime = 'only_appointment';
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const waiting = mine(data, context).some(
        (row) =>
          row.studentId === studentId &&
          row.kind === body.kind &&
          row.topic === body.topic &&
          isOpenRequest(row),
      );
      if (waiting) return refused('already_open');
      const row: GuardianRequestRow = {
        id: nextId(data, 'grq'),
        version: 1,
        kind: body.kind,
        topic: body.topic,
        status: 'submitted',
        studentId,
        byId: context.session.user.id,
        message: body.message.trim(),
        preferredOn: body.preferredOn,
        preferredTime: body.preferredTime,
        sentAt: clock.now,
        appointment: null,
        history: [],
      };
      addStep(data, context, row, 'submitted');
      data.guardianRequests.unshift(row);
      data.familyRequests.push({
        key: body.submissionKey,
        byId: context.session.user.id,
        print,
        recordId: row.id,
      });
      tellOffice(data, row);
      return HttpResponse.json(requestView(data, row), { status: 201 });
    });
  }),

  http.post(url('/me/requests/:requestId/withdrawal'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!holdsRole(context, 'guardian')) return forbidden();
    const body = await bodyAs<VersionOnly>(info.request, shapes.withdrawal);
    if (body instanceof Response) return body;
    return context.change((data) => {
      const row = mine(data, context).find((item) => item.id === info.params.requestId);
      if (!row) return missing();
      // Taking it back twice is still taking it back once.
      if (row.status === 'withdrawn') return HttpResponse.json(requestView(data, row));
      if (row.version !== body.version) return stale();
      if (!requestView(data, row).mayWithdraw) return refused('too_far');
      row.version += 1;
      addStep(data, context, row, 'withdrawn');
      return HttpResponse.json(requestView(data, row));
    });
  }),

  http.get(url('/guardian-requests'), async (info) => {
    const context = await open(info, 'guardians.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const { session } = context;
    const params = queryOf(info.request);
    const items = data.guardianRequests
      .filter(
        (row) =>
          reachesRequest(data, session, row) &&
          (!params.get('status') || row.status === params.get('status')) &&
          (!params.get('kind') || row.kind === params.get('kind')),
      )
      .sort(
        (a, b) =>
          Number(isOpenRequest(b)) - Number(isOpenRequest(a)) || b.sentAt.localeCompare(a.sentAt),
      );
    const page = paginate(context.empty ? [] : items, info.request);
    return HttpResponse.json({
      ...page,
      items: page.items.map((row) => staffRequestView(data, session, row)),
    });
  }),

  http.post(url('/guardian-requests/:requestId/answer'), async (info) => {
    const context = await open(info, 'guardians.manage', { everywhere: false });
    if (context instanceof Response) return context;
    const body = await bodyAs<GuardianRequestAnswer>(info.request, shapes.answer);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const row = data.guardianRequests.find((item) => item.id === info.params.requestId);
      if (!row || !reachesRequest(data, session, row)) return missing();
      if (row.version !== body.version) return stale();
      const note = body.note.trim();
      const fields: Fields = {};
      if (body.status === 'scheduled') {
        if (row.kind !== 'appointment') fields.status = 'only_appointment';
        else if (!body.appointment) fields.appointment = 'required';
        else if (body.appointment.date < today()) fields['appointment.date'] = 'past';
      } else if (body.appointment) fields.appointment = 'only_scheduled';
      if ((body.status === 'closed' || body.status === 'declined') && !note) {
        fields.note = 'required';
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      if (!nextStates[row.status].includes(body.status)) return refused('finished');
      row.version += 1;
      if (body.appointment) {
        row.appointment = { ...body.appointment, place: body.appointment.place.trim() };
      }
      addStep(data, context, row, body.status, note);
      tellRequester(data, row);
      return HttpResponse.json(staffRequestView(data, session, row));
    });
  }),
];
