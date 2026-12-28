import { http, HttpResponse } from 'msw';
import type {
  ChildDiscipline,
  ContactAcknowledgement,
  MeetingAnswerInput,
  Session,
} from '@/api/types';
import { clock } from '../clock';
import { audit } from '../data/audit';
import { addEvent, tell } from '../data/discipline';
import { yearClosed } from '../data/links';
import { plain } from '../data/names';
import { guardiansOf } from '../data/registers';
import { sectionBy } from '../data/schedule';
import { studentName } from '../data/students';
import type { Dataset, DisciplineCaseRow } from '../data/types';
import { fieldsProblem, missing, open, problem, stale, url, type Context } from '../http';
import { disciplineShapes as shapes } from '../rules/discipline-shapes';
import { bodyAs } from '../rules/shape';

/**
 * What a guardian reads and answers about discipline. The permission says that somebody is a
 * guardian; which child it is about follows from a verified link, asked again on every request.
 * A message goes to the people who were verified when it was sent, so somebody linked later does
 * not read what was written before, and somebody whose link ended reads nothing at all.
 */
const isGuardian = ({ session }: Context) =>
  session.membership?.assignments.some(({ role }) => role === 'guardian') ?? false;

const forbidden = () => problem(403, 'forbidden', 'Only for a linked guardian');

const linked = (data: Dataset, session: Session, studentId: string) =>
  guardiansOf(data, studentId).has(session.user.id);

function childView(data: Dataset, session: Session, studentId: string): ChildDiscipline {
  const me = session.user.id;
  const rows = data.disciplineCases.filter((row) => row.studentId === studentId);
  return {
    child: {
      id: studentId,
      name: studentName(
        data,
        data.students.find((row) => row.id === studentId)!,
      ),
    },
    contacts: rows
      .flatMap((row) => row.contacts)
      .filter((contact) => contact.toIds.includes(me))
      .map(({ id, kind, message, sentAt, answerBy, answers }) => ({
        id,
        kind,
        message,
        sentAt,
        answerBy,
        acknowledgedAt: answers.find((item) => item.userId === me)?.at ?? null,
      }))
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt)),
    meetings: rows
      .flatMap((row) => row.meetings)
      .filter((meeting) => meeting.invitedIds.includes(me))
      .map((meeting) => ({
        id: meeting.id,
        version: meeting.version,
        status: meeting.status,
        purpose: meeting.purpose,
        date: meeting.date,
        startsAt: meeting.startsAt,
        endsAt: meeting.endsAt,
        place: meeting.place,
        outcome: meeting.outcome,
        followUp: meeting.followUp,
        mayAnswer: meeting.status === 'scheduled' || meeting.status === 'confirmed',
      }))
      .reverse(),
  };
}

const locked = (data: Dataset, row: DisciplineCaseRow) =>
  yearClosed(data, sectionBy(data, row.sectionId)!.yearId)
    ? problem(409, 'record_locked', 'The academic year is closed', { case: 'year_closed' })
    : null;

export const disciplineFamilyHandlers = [
  http.get(url('/me/discipline'), async (info) => {
    const context = await open(info, 'discipline.acknowledge');
    if (context instanceof Response) return context;
    if (!isGuardian(context)) return forbidden();
    const data = context.read();
    const { session } = context;
    return HttpResponse.json(
      context.empty
        ? []
        : data.students
            .filter((student) => linked(data, session, student.id))
            .map((student) => childView(data, session, student.id)),
    );
  }),

  http.post(url('/me/discipline/contacts/:contactId/acknowledgement'), async (info) => {
    const context = await open(info, 'discipline.acknowledge');
    if (context instanceof Response) return context;
    if (!isGuardian(context)) return forbidden();
    const body = await bodyAs<ContactAcknowledgement>(info.request, shapes.acknowledgement);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const row = data.disciplineCases.find((item) =>
        item.contacts.some((contact) => contact.id === info.params.contactId),
      );
      const contact = row?.contacts.find((item) => item.id === info.params.contactId);
      if (
        !row ||
        !contact?.toIds.includes(session.user.id) ||
        !linked(data, session, row.studentId)
      ) {
        return missing();
      }
      // Reading it twice is still reading it once.
      if (contact.answers.some((item) => item.userId === session.user.id)) {
        return HttpResponse.json(childView(data, session, row.studentId));
      }
      const no = locked(data, row);
      if (no) return no;
      contact.answers.push({ userId: session.user.id, at: clock.now, note: body.note.trim() });
      addEvent(data, session, row, 'guardian_acknowledged', { reason: body.note });
      tell(
        data,
        { en: 'A guardian read your message', bn: 'একজন অভিভাবক আপনার বার্তা পড়েছেন' },
        { caseId: row.id, personId: contact.sentById },
      );
      audit(data, session, {
        action: 'updated',
        resource: 'guardian_contact',
        resourceId: contact.id,
        resourceName: plain(row.reference),
      });
      return HttpResponse.json(childView(data, session, row.studentId));
    });
  }),

  http.post(url('/me/discipline/meetings/:meetingId/answer'), async (info) => {
    const context = await open(info, 'discipline.acknowledge');
    if (context instanceof Response) return context;
    if (!isGuardian(context)) return forbidden();
    const body = await bodyAs<MeetingAnswerInput>(info.request, shapes.answer);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const row = data.disciplineCases.find((item) =>
        item.meetings.some((meeting) => meeting.id === info.params.meetingId),
      );
      const meeting = row?.meetings.find((item) => item.id === info.params.meetingId);
      if (
        !row ||
        !meeting?.invitedIds.includes(session.user.id) ||
        !linked(data, session, row.studentId)
      ) {
        return missing();
      }
      const no = locked(data, row);
      if (no) return no;
      if (meeting.status !== 'scheduled' && meeting.status !== 'confirmed') {
        return problem(409, 'conflict', 'This meeting cannot be answered now', {
          meeting: 'not_scheduled',
        });
      }
      if (meeting.version !== body.version) return stale();
      const note = body.note.trim();
      if (body.answer === 'other_time') {
        if (!note) return fieldsProblem({ note: 'required' });
        Object.assign(meeting, { status: 'requested', answer: note });
      } else if (meeting.status === 'confirmed') {
        return HttpResponse.json(childView(data, session, row.studentId));
      } else meeting.status = 'confirmed';
      meeting.version += 1;
      const confirmed = body.answer === 'confirmed';
      addEvent(data, session, row, confirmed ? 'meeting_confirmed' : 'meeting_other_time', {
        reason: note,
      });
      tell(
        data,
        confirmed
          ? { en: 'A guardian confirmed a meeting', bn: 'একজন অভিভাবক সভার সময় নিশ্চিত করেছেন' }
          : {
              en: 'A guardian asks for another meeting time',
              bn: 'একজন অভিভাবক সভার জন্য অন্য সময় চেয়েছেন',
            },
        { caseId: row.id, personId: meeting.requestedById },
      );
      audit(data, session, {
        action: 'updated',
        resource: 'guardian_meeting',
        resourceId: meeting.id,
        resourceName: plain(row.reference),
      });
      return HttpResponse.json(childView(data, session, row.studentId));
    });
  }),
];
