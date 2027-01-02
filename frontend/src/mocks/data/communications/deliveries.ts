import type {
  CommunicationChannel,
  CommunicationDelivery,
  CommunicationDeliveryStatus,
  LocalizedText,
  Session,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { clock, today } from '../../clock';
import { writesReports } from '../ai/access';
import { roleIsOpen } from '../modules';
import { actorName } from '../names';
import { guardiansOf } from '../registers';
import { accountsIn } from '../sessions';
import type { Dataset } from '../types';
import { addressed, choiceOf, groupOf, hubOf, isReleased, seesNotice } from './notices';
import type { DeliveryRow } from './types';

/**
 * Simulated messages. No provider is called and nothing leaves the browser. Whether one "fails"
 * follows from its ID alone, so the demonstration and the tests always see the same.
 */
const mark = (id: string) => {
  let hash = 0x811c9dc5;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  return hash;
};
export const mostAttempts = 3;
const outcome = (id: string, attempt: number): CommunicationDeliveryStatus => {
  if (attempt === 1) return mark(id) % 11 === 0 ? 'failed' : 'delivered';
  return attempt < mostAttempts && mark(id) % 5 === 0 ? 'failed' : 'delivered';
};

interface Source {
  key: string;
  source: DeliveryRow['source'];
  sourceId: string;
  studentId: string | null;
  title: LocalizedText;
  at: string;
  channels: readonly CommunicationChannel[];
  userIds: () => string[];
}

/** Guardians who can open a report about this child now. Without their module nobody can. */
const readersOf = (data: Dataset, studentId: string) =>
  roleIsOpen(data, 'guardian') ? guardiansOf(data, studentId) : new Set<string>();

const reportTitle = { en: 'Progress report for guardians', bn: 'অভিভাবকের জন্য অগ্রগতি প্রতিবেদন' };

const publishedReports = (data: Dataset) =>
  data.aiDrafts.flatMap((row) =>
    row.tool === 'guardian_report' && row.status === 'published' && row.publication && row.studentId
      ? [{ id: row.id, studentId: row.studentId, sectionId: row.sectionId, ...row.publication }]
      : [],
  );

/** Notices whose day has come and reports that were published, as far as they have messages. */
function sourcesOf(data: Dataset): Source[] {
  const notices = data.notices
    .filter(
      (row) => isReleased(row) && row.publishedOn <= today() && hubOf(row).channels.length > 0,
    )
    .map((row) => {
      const planned = `${row.publishedOn}T08:00:00+06:00`;
      const { channels, changedAt } = hubOf(row);
      return {
        key: `notice:${row.id}`,
        source: 'notice' as const,
        sourceId: row.id,
        studentId: null,
        title: row.title,
        at: Date.parse(changedAt) > Date.parse(planned) ? changedAt : planned,
        channels,
        userIds: () => {
          const isFor = addressed(data, groupOf(row));
          return accountsIn(data, today())
            .filter((session) => session.user.id !== row.authorId && isFor(session))
            .map(({ user }) => user.id);
        },
      };
    });
  const reports = publishedReports(data).map(({ id, studentId, publishedAt }) => ({
    key: `guardian_report:${id}:${publishedAt}`,
    source: 'guardian_report' as const,
    sourceId: id,
    studentId,
    title: reportTitle,
    at: publishedAt,
    channels: ['push'] as const,
    userIds: () => [...readersOf(data, studentId)],
  }));
  return [...notices, ...reports];
}

export const isSomethingDue = (data: Dataset) => {
  const sent = new Set(data.sentSources);
  return sourcesOf(data).some(({ key }) => !sent.has(key));
};

/** Sends what is due, once. Running it again changes nothing, however often a page is opened. */
export function sendDue(data: Dataset) {
  const sent = new Set(data.sentSources);
  const known = new Set(data.deliveries.map((row) => row.id));
  for (const { key, channels, userIds, ...source } of sourcesOf(data)) {
    if (sent.has(key)) continue;
    data.sentSources.push(key);
    for (const userId of new Set(userIds())) {
      for (const channel of channels) {
        const id = `${key}:${channel}:${userId}`;
        if (known.has(id)) continue;
        known.add(id);
        const wanted = choiceOf(data, userId)[channel];
        data.deliveries.push({
          id,
          ...source,
          channel,
          userId,
          status: wanted ? outcome(id, 1) : 'off',
          attempts: wanted ? 1 : 0,
        });
      }
    }
  }
}

/** Messages about a notice follow the notice. Those about a report need the right to write it. */
export function seesDelivery(data: Dataset, session: Session, row: DeliveryRow) {
  if (!can(session, 'notices.draft')) return false;
  if (row.source === 'notice') {
    const notice = data.notices.find((item) => item.id === row.sourceId);
    return notice !== undefined && seesNotice(session, notice);
  }
  const draft = data.aiDrafts.find((item) => item.id === row.sourceId);
  return draft?.tool === 'guardian_report' && writesReports(data, session, draft.sectionId);
}

/** Whether the person may still receive it. A link, a role or a module can end after the first attempt. */
function stillFor(data: Dataset, row: DeliveryRow) {
  if (row.source === 'guardian_report') {
    const published = publishedReports(data).some((item) => item.id === row.sourceId);
    return published && readersOf(data, row.studentId!).has(row.userId);
  }
  const notice = data.notices.find((item) => item.id === row.sourceId);
  const session = accountsIn(data, today()).find(({ user }) => user.id === row.userId);
  return Boolean(
    notice && session && isReleased(notice) && addressed(data, groupOf(notice))(session),
  );
}

export function tryAgain(data: Dataset, row: DeliveryRow): 'delivered' | 'failed' | 'stopped' {
  row.at = clock.now;
  if (!stillFor(data, row)) row.status = 'stopped';
  else if (!choiceOf(data, row.userId)[row.channel]) row.status = 'off';
  else {
    row.attempts += 1;
    row.status = outcome(row.id, row.attempts);
  }
  return row.status === 'off' ? 'stopped' : row.status;
}

export const mayRetry = (row: DeliveryRow) =>
  row.status === 'failed' && row.attempts < mostAttempts;

export const deliveryView = (data: Dataset, row: DeliveryRow): CommunicationDelivery => ({
  id: row.id,
  source: row.source,
  sourceId: row.sourceId,
  title: row.title,
  channel: row.channel,
  recipient: actorName(data, row.userId),
  status: row.status,
  attempts: row.attempts,
  at: row.at,
  mayRetry: mayRetry(row),
  simulated: true,
});
