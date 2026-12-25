import type { ActivityEntry, AppNotification, Approval, Notice, SchoolDay } from '@/api/types';
import { activitySeeds, approvalSeeds, noticeSeeds, notificationSeeds } from './fixtures/feeds';
import { schoolDay } from './fixtures/school';

interface SchoolStore {
  approvals: Approval[];
  notices: Notice[];
  activity: ActivityEntry[];
  notifications: AppNotification[];
  schoolDay: SchoolDay;
}

const stores = new Map<string, SchoolStore>();

/** One set of records per institution. Changes last until the page reloads. */
export function storeFor(slug: string): SchoolStore {
  let store = stores.get(slug);
  if (!store) {
    store = {
      ...structuredClone({
        approvals: approvalSeeds,
        notices: noticeSeeds,
        activity: activitySeeds,
        notifications: notificationSeeds,
      }),
      schoolDay: schoolDay(slug),
    };
    stores.set(slug, store);
  }
  return store;
}

export function resetStores() {
  stores.clear();
}
