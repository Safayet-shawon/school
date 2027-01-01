import type {
  ApprovalCentrePage,
  CommunicationDeliveryPage,
  CommunicationNotice,
  CommunicationNoticeCreation,
  LeadershipOverview,
} from '@/api/types';
import type { Caller } from './mock-api';
import { get, post } from './phase-03';
import { ok } from './phase-06';

export const farhana = { account: 'usr_farhana' };
export const mahbub = { account: 'usr_mahbub' };
/** Assistant head of the morning shift, and of no other. */
export const nurjahan = { account: 'usr_nurjahan' };
/** Assistant head of the day shift, and of no other. */
export const lutfor = { account: 'usr_lutfor' };
export const nasrin = { account: 'usr_nasrin' };
export const shirin = { account: 'usr_shirin' };
export const tahmid = { account: 'usr_tahmid' };

let count = 0;
export const key = () => `leadership-test-${(count += 1)}`;

export const overview = (caller: Caller, query = ''): Promise<LeadershipOverview> =>
  ok(get(`/leadership/overview?${query}`, caller));
export const centre = (caller: Caller, query = ''): Promise<ApprovalCentrePage> =>
  ok(get(`/approval-centre?pageSize=100&${query}`, caller));
export const deliveries = (caller: Caller, query = ''): Promise<CommunicationDeliveryPage> =>
  ok(get(`/communications/deliveries?pageSize=100&${query}`, caller));
export const noticeOf = (id: string, caller: Caller): Promise<CommunicationNotice> =>
  ok(get(`/communications/notices/${id}`, caller));

export const words = (
  more: Partial<CommunicationNoticeCreation> = {},
): CommunicationNoticeCreation => ({
  submissionKey: key(),
  audience: 'guardians',
  classIds: [],
  sectionIds: ['c9-b'],
  roles: [],
  channels: ['push'],
  title: { en: 'Bring a calculator', bn: 'ক্যালকুলেটর আনুন' },
  body: { en: 'It is needed on Thursday.', bn: 'বৃহস্পতিবার লাগবে।' },
  publishOn: '2026-11-17',
  important: false,
  templateId: null,
  ...more,
});

export const draft = (
  more: Partial<CommunicationNoticeCreation> = {},
  caller: Caller = farhana,
): Promise<CommunicationNotice> => ok(post('/communications/notices', words(more), caller), 201);

export const step = (
  { id, version }: Pick<CommunicationNotice, 'id' | 'version'>,
  name: string,
  caller: Caller = farhana,
  note = '',
) =>
  post(
    `/communications/notices/${id}/steps`,
    { version, submissionKey: key(), step: name, note },
    caller,
  );
export const moved = (...sent: Parameters<typeof step>): Promise<CommunicationNotice> =>
  ok(step(...sent));
