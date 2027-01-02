import type {
  CommunicationChannel,
  CommunicationNotice,
  CommunicationReach,
  CommunicationStage,
  CommunicationTarget,
  LocalizedText,
  Session,
} from '@/api/types';
import { can, canEverywhere, scopesOf } from '@/platform/access/permissions';
import { coversScope, reachesSection } from '@/platform/access/scopes';
import { clock, today } from '../../clock';
import { sameContent } from '../../sent-requests';
import { audit, record } from '../audit';
import { openRoles } from '../modules';
import { actorName, plain } from '../names';
import { guardiansOf } from '../registers';
import { sectionRef } from '../schedule';
import { accountsIn } from '../sessions';
import { classRef } from '../students';
import type { Dataset, NoticeRecord } from '../types';
import type { ChannelChoice, NoticeHub, NoticeStep } from './types';

export const channels: readonly CommunicationChannel[] = ['sms', 'email', 'push'];

type Group = Pick<CommunicationTarget, 'audience' | 'classIds' | 'sectionIds' | 'roles'>;

/** A notice from the plain notice page has no such part. It was out as soon as it was written. */
export const hubOf = (notice: NoticeRecord): NoticeHub =>
  notice.hub ?? {
    version: 1,
    stage: 'released',
    classIds: [],
    sectionIds: [],
    roles: [],
    channels: [],
    templateId: null,
    changedAt: `${notice.publishedOn}T08:00:00+06:00`,
    history: [],
  };

export const isReleased = (notice: NoticeRecord) => hubOf(notice).stage === 'released';
export const groupOf = (notice: NoticeRecord): Group => {
  const { classIds, sectionIds, roles } = hubOf(notice);
  return { audience: notice.audience, classIds, sectionIds, roles };
};

/* -------------------------------------------------------------- Recipients */

/** Sections of running years. A class counts with all sections it has on the day it is asked. */
function sectionsIn(data: Dataset, { classIds, sectionIds }: Group) {
  const years = new Set(data.years.filter((row) => row.status === 'active').map((row) => row.id));
  return new Set(
    data.sections
      .filter(
        (row) =>
          years.has(row.yearId) && (classIds.includes(row.classId) || sectionIds.includes(row.id)),
      )
      .map((row) => row.id),
  );
}

/** The user IDs a choice of classes and sections stands for, kind by kind. */
function peopleIn(data: Dataset, group: Group) {
  const sections = sectionsIn(data, group);
  const studentIds = new Set(
    data.enrollments
      .filter((row) => row.closedAs === null && sections.has(row.sectionId))
      .map((row) => row.studentId),
  );
  const users = new Map(data.members.map((row) => [row.id, row.userId]));
  return {
    sections,
    students: new Set(
      data.students.filter((row) => studentIds.has(row.id)).map((row) => users.get(row.memberId)),
    ),
    guardians: new Set([...studentIds].flatMap((id) => [...guardiansOf(data, id)])),
  };
}

/**
 * Who a notice is for. The list of notices, the notifications and the simulated messages all ask
 * this one question, so nobody is sent something that they may not read.
 */
export function addressed(data: Dataset, group: Group) {
  const { audience, classIds, sectionIds, roles } = group;
  const narrow = classIds.length + sectionIds.length > 0;
  const people = narrow ? peopleIn(data, group) : null;
  return (session: Session) => {
    const { membership } = session;
    if (membership?.status !== 'active' || !can(session, 'notices.view')) return false;
    const kinds = membership.audiences.filter(
      (kind) => audience === 'everyone' || kind === audience,
    );
    return kinds.some((kind) => {
      if (people && kind === 'students') return people.students.has(session.user.id);
      if (people && kind === 'guardians') return people.guardians.has(session.user.id);
      // Staff belong to a section by teaching it or by being its class teacher.
      const duties = openRoles(data, session).filter(
        ({ role }) => roles.length === 0 || roles.includes(role),
      );
      if (kind === 'staff' && (people || roles.length > 0)) {
        return duties.some(
          ({ scope }) =>
            !people ||
            ((scope.kind === 'sections' || scope.kind === 'subject') &&
              scope.sectionIds.some((id) => people.sections.has(id))),
        );
      }
      return true;
    });
  };
}

export const recipientsOf = (data: Dataset, group: Group): Session[] =>
  accountsIn(data, today()).filter(addressed(data, group));

/** Everything arrives until somebody says otherwise. */
export const choiceOf = (data: Dataset, userId: string): ChannelChoice =>
  data.channelChoices[userId] ?? { version: 1, sms: true, email: true, push: true };

export function reachOf(
  data: Dataset,
  target: Group & Pick<CommunicationTarget, 'channels'>,
): CommunicationReach {
  const people = recipientsOf(data, target);
  const of = (kind: 'students' | 'guardians' | 'staff') =>
    people.filter(({ membership }) => membership!.audiences.includes(kind)).length;
  return {
    people: people.length,
    students: of('students'),
    guardians: of('guardians'),
    staff: of('staff'),
    channels: target.channels.map((channel) => {
      const reached = people.filter(({ user }) => choiceOf(data, user.id)[channel]).length;
      return { channel, reached, off: people.length - reached };
    }),
  };
}

/* ------------------------------------------------------------------ Rights */

/** May address the whole school. Anybody else has to name classes or sections they look after. */
export const draftsEverywhere = (session: Session) => canEverywhere(session, 'notices.draft');
export const publishes = (session: Session) =>
  draftsEverywhere(session) && canEverywhere(session, 'notices.publish');

/** Classes somebody may address as a whole. New sections of a class are included later on. */
export const draftsForClass = (data: Dataset, session: Session, classId: string) =>
  coversScope(
    scopesOf(session, 'notices.draft'),
    { kind: 'classes', classIds: [classId] },
    data.sections,
  );
export const draftsForSection = (data: Dataset, session: Session, sectionId: string) => {
  const section = data.sections.find((row) => row.id === sectionId);
  return (
    section !== undefined &&
    scopesOf(session, 'notices.draft').some((scope) => reachesSection(scope, section))
  );
};

export function mayAddress(data: Dataset, session: Session, { classIds, sectionIds }: Group) {
  if (draftsEverywhere(session)) return true;
  return (
    classIds.length + sectionIds.length > 0 &&
    classIds.every((id) => draftsForClass(data, session, id)) &&
    sectionIds.every((id) => draftsForSection(data, session, id))
  );
}

/** A publisher works with every notice. Anybody else only ever learns of their own. */
export const seesNotice = (session: Session, notice: NoticeRecord) =>
  can(session, 'notices.draft') && (publishes(session) || notice.authorId === session.user.id);

const submitterOf = (notice: NoticeRecord) =>
  hubOf(notice)
    .history.filter(({ step }) => step === 'submit')
    .at(-1)?.byId;

export function mayOf(
  data: Dataset,
  session: Session,
  notice: NoticeRecord,
): CommunicationNotice['may'] {
  const { stage } = hubOf(notice);
  const sees = seesNotice(session, notice);
  const works = sees && stage === 'draft' && mayAddress(data, session, groupOf(notice));
  return {
    edit: sees && stage === 'draft',
    submit: works,
    // Two people for every notice that was sent for review.
    decide: stage === 'in_review' && publishes(session) && submitterOf(notice) !== session.user.id,
    publish: works && publishes(session),
    archive: sees && (stage === 'draft' || (stage === 'released' && publishes(session))),
  };
}

/* ------------------------------------------------------------------- Views */

export const stageOf = (notice: NoticeRecord): CommunicationStage => {
  const { stage } = hubOf(notice);
  if (stage !== 'released') return stage;
  return notice.publishedOn > today() ? 'scheduled' : 'published';
};

const targetNames = (data: Dataset, { classIds, sectionIds }: Group): LocalizedText[] => [
  ...classIds.map((id) => classRef(data, id).name),
  ...sectionIds.map((id) => sectionRef(data, id).name),
];

export function communicationView(
  data: Dataset,
  session: Session,
  notice: NoticeRecord,
): CommunicationNotice {
  const { history, ...hub } = hubOf(notice);
  const deliveries = { delivered: 0, failed: 0, off: 0, stopped: 0 };
  for (const row of data.deliveries) {
    if (row.source === 'notice' && row.sourceId === notice.id) deliveries[row.status] += 1;
  }
  return {
    id: notice.id,
    audience: notice.audience,
    title: notice.title,
    body: notice.body,
    publishOn: notice.publishedOn,
    important: notice.important,
    ...hub,
    stage: stageOf(notice),
    targets: targetNames(data, groupOf(notice)),
    author: actorName(data, notice.authorId),
    reach: reachOf(data, { ...groupOf(notice), channels: hub.channels }),
    deliveries,
    history: history.map(({ byId, ...item }) => ({ ...item, by: actorName(data, byId) })),
    may: mayOf(data, session, notice),
  };
}

/* ----------------------------------------------------------------- Release */

/** Why a notice cannot go out yet. */
export function releaseProblem(data: Dataset, notice: NoticeRecord): Record<string, string> | null {
  for (const field of ['title', 'body'] as const) {
    if (!notice[field].en.trim() || !notice[field].bn.trim()) return { [field]: 'both_languages' };
  }
  if (recipientsOf(data, groupOf(notice)).length === 0) return { audience: 'nobody_reached' };
  const facts = (row: NoticeRecord) => {
    const { classIds, sectionIds, roles, audience } = groupOf(row);
    return {
      title: row.title,
      body: row.body,
      audience,
      classIds: [...classIds].sort(),
      sectionIds: [...sectionIds].sort(),
      roles: [...roles].sort(),
    };
  };
  const twice = data.notices.some(
    (row) => row.id !== notice.id && isReleased(row) && sameContent(facts(row), facts(notice)),
  );
  return twice ? { notice: 'already_sent' } : null;
}

/** Tells the people a notice is for. Both ways to publish one end here. */
export function announce(
  data: Dataset,
  session: Session,
  notice: NoticeRecord,
  nextId: (data: Dataset, prefix: string) => string,
) {
  const { title, publishedOn } = notice;
  const scheduled = publishedOn > today();
  audit(data, session, {
    action: 'published',
    resource: 'notice',
    resourceId: notice.id,
    resourceName: title,
    changes: [{ field: 'publishOn', before: null, after: plain(publishedOn) }],
  });
  // It reaches people through the notice, so it stays hidden until the notice's own date.
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'notice',
    title: { en: `New notice: ${title.en}`, bn: `নতুন নোটিশ: ${title.bn}` },
    at: scheduled ? `${publishedOn}T08:00:00+06:00` : clock.now,
    target: 'notices',
    to: { noticeId: notice.id },
  });
  record(data, session, 'notice', {
    en: `${scheduled ? 'scheduled' : 'published'} “${title.en}”`,
    bn: `“${title.bn}” ${scheduled ? 'প্রকাশের সময় ঠিক করেছেন' : 'প্রকাশ করেছেন'}`,
  });
}

/** Moves the notice on and keeps who did it. The only place where its stage changes. */
export function moveTo(
  notice: NoticeRecord,
  session: Session,
  step: NoticeStep,
  stage: NoticeHub['stage'],
  note = '',
) {
  const hub = hubOf(notice);
  notice.hub = {
    ...hub,
    version: hub.version + 1,
    stage,
    changedAt: clock.now,
    history: [...hub.history, { at: clock.now, byId: session.user.id, step, note: note.trim() }],
  };
}
