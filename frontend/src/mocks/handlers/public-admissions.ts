import { http, HttpResponse } from 'msw';
import type {
  ApplicationAnswer,
  ApplicationLookup,
  ApplicationProgress,
  ApplicationReceipt,
  ApplicationSubmission,
  DocumentUpload,
  PublicAdmission,
  SeatState,
} from '@/api/types';
import { latinDigits } from '@/shared/digits';
import { clock } from '../clock';
import { audit } from '../data/audit';
import { tellAbout } from '../data/lifecycle';
import { actorName, plain, publicActor } from '../data/names';
import {
  campusRef,
  classRef,
  groupRef,
  placeOfApplication,
  sessionRef,
  shiftRef,
  yearRef,
} from '../data/students';
import type { ApplicationRow, CycleRow, Dataset } from '../data/types';
import { referenceLetters } from '../fixtures/admissions';
import {
  bodyOf,
  fieldsProblem,
  nextId,
  openPublic,
  problem,
  reasonOf,
  reasonProblem,
  url,
} from '../http';
import {
  admissionState,
  applicationProblems,
  choicesOf,
  cleanApplicant,
  cleanGuardian,
  cleanUploads,
  maxUploads,
  onlyAsked,
  sameApplication,
  seatsOf,
  sectionsFor,
  uploadProblem,
} from '../rules/admissions';

const seatState = (available: number, capacity: number): SeatState => {
  if (available === 0) return 'full';
  return available <= Math.max(3, capacity * 0.1) ? 'few' : 'available';
};

function publicView(data: Dataset, cycle: CycleRow): PublicAdmission {
  const { id, name, opensOn, closesOn, instructions, fields, documents, assessment } = cycle;
  const choices = choicesOf(data, cycle);
  return {
    id,
    name,
    year: yearRef(data, cycle.yearId),
    session: sessionRef(data, cycle.sessionId),
    opensOn,
    closesOn,
    state: admissionState(cycle),
    instructions,
    offers: cycle.offers.map(({ classId }) => ({
      class: classRef(data, classId),
      choices: choices
        .filter((choice) => choice.classId === classId)
        .map((choice) => {
          const { available, capacity } = seatsOf(data, cycle, choice);
          return {
            group: groupRef(data, choice.groupId),
            shift: shiftRef(data, choice.shiftId),
            campus: campusRef(data, choice.campusId),
            // How many seats are left is the school's business. A family needs to know if any are.
            seats: seatState(available, capacity),
          };
        }),
    })),
    fields: fields.filter((item) => item.rule !== 'hidden'),
    documents,
    assessment,
  };
}

/** Random and long enough that nobody can find an application by trying references. */
function newReference(data: Dataset): string {
  const bytes = crypto.getRandomValues(new Uint32Array(8));
  const code = [...bytes]
    .map((value) => referenceLetters[value % referenceLetters.length])
    .join('');
  const reference = `APP-${code.slice(0, 4)}-${code.slice(4)}`;
  return data.applications.some((row) => row.reference === reference)
    ? newReference(data)
    : reference;
}

const receiptOf = (data: Dataset, row: ApplicationRow): ApplicationReceipt => ({
  reference: row.reference,
  submittedAt: row.submittedAt,
  class: classRef(data, row.classId),
  year: yearRef(data, data.cycles.find((cycle) => cycle.id === row.cycleId)!.yearId),
});

const cleanReference = (value: unknown) => {
  const plainCode = latinDigits(String(value ?? ''))
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^APP/, '');
  return `APP-${plainCode.slice(0, 4)}-${plainCode.slice(4)}`;
};

const find = (data: Dataset, { reference, dateOfBirth }: Partial<ApplicationLookup>) =>
  data.applications.find(
    (row) => row.reference === cleanReference(reference) && row.student.dateOfBirth === dateOfBirth,
  );

/** The same words whether the reference, the birthday or both are wrong. */
const nothingFound = () => problem(404, 'not_found', 'No application matches these details');

function progressOf(data: Dataset, row: ApplicationRow): ApplicationProgress {
  const planned = row.assessments.find((item) => item.status === 'scheduled');
  return {
    reference: row.reference,
    submittedAt: row.submittedAt,
    updatedAt: row.events.at(-1)!.at,
    status: row.status,
    class: classRef(data, row.classId),
    year: yearRef(data, data.cycles.find((cycle) => cycle.id === row.cycleId)!.yearId),
    assessmentOn: row.status === 'assessment_pending' ? (planned?.heldOn ?? null) : null,
    request: row.status === 'needs_information' ? row.request : null,
  };
}

const family = (data: Dataset) => ({
  user: { id: publicActor, name: actorName(data, publicActor) },
});

const receive = (data: Dataset, applicationId: string, list: readonly DocumentUpload[]) => {
  for (const { kind, contentType, size } of list) {
    data.documents.push({
      id: nextId(data, 'doc'),
      kind,
      contentType,
      size,
      status: 'submitted',
      receivedAt: clock.now,
      applicationId,
      studentId: null,
    });
  }
};

const readBody = async <T extends object>(request: Request) =>
  ((await bodyOf<unknown>(request).catch(() => null)) ?? {}) as Partial<T>;

export const publicAdmissionHandlers = [
  http.get(url('/public/admissions'), async (info) => {
    const context = await openPublic(info);
    if (context instanceof Response) return context;
    const data = context.read();
    const shown = data.cycles.filter((row) => row.status !== 'draft');
    const newest = [...shown].sort((a, b) => b.opensOn.localeCompare(a.opensOn));
    // An old admission says nothing to a family once a newer one has been announced.
    const items = newest.filter((row, index) => index === 0 || admissionState(row) === 'open');
    return HttpResponse.json(context.empty ? [] : items.map((row) => publicView(data, row)));
  }),

  http.post(url('/public/admissions/applications'), async (info) => {
    const context = await openPublic(info);
    if (context instanceof Response) return context;
    const body = await readBody<ApplicationSubmission>(info.request);
    return context.change((data) => {
      const submissionKey = String(body.submissionKey ?? '');
      if (!/^[\w-]{16,64}$/.test(submissionKey)) {
        return fieldsProblem({ submissionKey: 'required' });
      }
      // The answer was lost on the way and the form was sent again: the same receipt.
      const before = data.applications.find((row) => row.submissionKey === submissionKey);
      if (before) return HttpResponse.json(receiptOf(data, before));

      const cycle = data.cycles.find((row) => row.id === body.cycleId);
      if (!cycle || cycle.status === 'draft') return nothingFound();
      if (admissionState(cycle) !== 'open') {
        return problem(409, 'conflict', 'This admission takes no applications now', {
          cycleId: 'admission_closed',
        });
      }
      const choice = {
        classId: String(body.classId ?? ''),
        groupId: body.groupId || null,
        shiftId: String(body.shiftId ?? ''),
        campusId: String(body.campusId ?? ''),
      };
      const { student, guardians } = onlyAsked(
        cycle,
        cleanApplicant(body.student),
        (Array.isArray(body.guardians) ? body.guardians : []).map(cleanGuardian),
      );
      const documents = cleanUploads(body.documents);
      const fields = applicationProblems(cycle, student, guardians, documents);
      const offered = choicesOf(data, cycle).some(
        (item) => JSON.stringify(item) === JSON.stringify(choice),
      );
      if (!offered || sectionsFor(data, cycle, choice).length === 0) fields.classId = 'unknown';
      if (body.declaration?.accurate !== true || body.declaration.privacy !== true) {
        fields.declaration = 'declaration';
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      if (sameApplication(data, cycle.id, choice.classId, student)) {
        return fieldsProblem({ application: 'duplicate' });
      }

      const row: ApplicationRow = {
        id: nextId(data, 'apl'),
        version: 1,
        reference: newReference(data),
        submissionKey,
        cycleId: cycle.id,
        status: 'submitted',
        submittedAt: clock.now,
        ...choice,
        student,
        guardians,
        assessments: [],
        request: null,
        answer: null,
        events: [
          {
            id: nextId(data, 'ape'),
            at: clock.now,
            actorId: publicActor,
            from: null,
            to: 'submitted',
            exceptional: false,
          },
        ],
        studentId: null,
      };
      data.applications.unshift(row);
      receive(data, row.id, documents);
      audit(data, family(data), {
        action: 'submitted',
        resource: 'application',
        resourceId: row.id,
        resourceName: student.name,
        changes: [{ field: 'status', before: null, after: plain('submitted') }],
      });
      const level = classRef(data, row.classId).name;
      tellAbout(
        data,
        { permission: 'admissions.view', within: placeOfApplication(data, row) },
        'applications',
        { en: `New application for ${level.en}`, bn: `${level.bn}-র জন্য নতুন আবেদন` },
      );
      return HttpResponse.json(receiptOf(data, row), { status: 201 });
    });
  }),

  // A POST, so that neither the reference nor the birthday ends up in an address or a log.
  http.post(url('/public/admissions/progress'), async (info) => {
    const context = await openPublic(info);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = find(data, await readBody<ApplicationLookup>(info.request));
    return row ? HttpResponse.json(progressOf(data, row)) : nothingFound();
  }),

  http.post(url('/public/admissions/answers'), async (info) => {
    const context = await openPublic(info);
    if (context instanceof Response) return context;
    const body = await readBody<ApplicationAnswer>(info.request);
    return context.change((data) => {
      const row = find(data, body);
      if (!row) return nothingFound();
      const unfit = reasonProblem(body.note, 'note');
      if (unfit) return unfit;
      if (row.status !== 'needs_information' || !row.request) {
        return problem(409, 'conflict', 'The school is not waiting for an answer');
      }
      const documents = cleanUploads(body.documents);
      const note = reasonOf(body.note);
      const fields: Record<string, string> = {};
      if (documents.length > maxUploads) fields.documents = 'too_many_documents';
      const asked = row.request.documents;
      for (const item of documents) {
        const wrong = uploadProblem(item) ?? (asked.includes(item.kind) ? null : 'unknown_value');
        if (wrong) fields[`documents.${asked.includes(item.kind) ? item.kind : 'other'}`] = wrong;
      }
      for (const kind of asked) {
        if (!documents.some((item) => item.kind === kind)) {
          fields[`documents.${kind}`] ??= 'document_missing';
        }
      }
      if (asked.length === 0 && !note) fields.note = 'required';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      receive(data, row.id, documents);
      row.answer = note || null;
      row.request = null;
      row.status = 'under_review';
      row.version += 1;
      row.events.push({
        id: nextId(data, 'ape'),
        at: clock.now,
        actorId: publicActor,
        from: 'needs_information',
        to: 'under_review',
        ...(note ? { reason: note } : {}),
        exceptional: false,
      });
      audit(data, family(data), {
        action: 'status_changed',
        resource: 'application',
        resourceId: row.id,
        resourceName: row.student.name,
        changes: [
          { field: 'status', before: plain('needs_information'), after: plain('under_review') },
        ],
      });
      tellAbout(
        data,
        { permission: 'admissions.review', within: placeOfApplication(data, row) },
        'applications',
        {
          en: 'A family answered a request for information',
          bn: 'একটি পরিবার চাওয়া তথ্য পাঠিয়েছে',
        },
      );
      return HttpResponse.json(progressOf(data, row));
    });
  }),
];
