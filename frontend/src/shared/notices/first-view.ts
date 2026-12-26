import type { NoticeQuery } from '@/api/services/notices';

/** The notices the card asks for. The server prepares exactly the same list. */
export const firstNotices = { page: 1, pageSize: 3 };

/** People who publish also see what is scheduled and what other groups receive. */
export const noticeViewFor = (mayPublish: boolean): NoticeQuery['view'] =>
  mayPublish ? 'managed' : 'received';
