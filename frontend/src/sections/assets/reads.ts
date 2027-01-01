import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type {
  AssetDisposalQuery,
  AssetEventQuery,
  AssetLineQuery,
  AssetMaintenanceQuery,
  AssetQuery,
  AssetSourceQuery,
  AssetVerificationQuery,
} from '@/api/services/assets';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** What the server can prepare for the pages about assets. The names are the ones in `queries.ts`. */
export function assetReads(session: Session) {
  const keys = queryKeys(cacheContext(session)).admin.assets;
  const list = (name: string, query: object, queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey: keys.list(name, query),
    queryFn,
  });
  return {
    overview: list('overview', {}, () => serverGet('/assets/overview')),
    setup: list('setup', {}, () => serverGet('/assets/setup')),
    mine: list('mine', {}, () => serverGet('/assets/mine')),
    records: (query: AssetQuery) =>
      list('records', query, () => serverGet('/assets/records', { query })),
    record: (assetId: string): ServerRead => ({
      queryKey: keys.one('records', assetId),
      queryFn: () => serverGet('/assets/records/{assetId}', { path: { assetId } }),
    }),
    sources: (query: AssetSourceQuery) =>
      list('sources', query, () => serverGet('/assets/sources', { query })),
    events: (query: AssetEventQuery) =>
      list('events', query, () => serverGet('/assets/events', { query })),
    maintenance: (query: AssetMaintenanceQuery) =>
      list('maintenance', query, () => serverGet('/assets/maintenance', { query })),
    verifications: (query: AssetVerificationQuery) =>
      list('verifications', query, () => serverGet('/assets/verifications', { query })),
    verification: (verificationId: string): ServerRead => ({
      queryKey: keys.one('verifications', verificationId),
      queryFn: () =>
        serverGet('/assets/verifications/{verificationId}', { path: { verificationId } }),
    }),
    lines: (verificationId: string, query: AssetLineQuery) =>
      list(`lines:${verificationId}`, query, () =>
        serverGet('/assets/verifications/{verificationId}/lines', {
          path: { verificationId },
          query,
        }),
      ),
    disposals: (query: AssetDisposalQuery) =>
      list('disposals', query, () => serverGet('/assets/disposals', { query })),
  };
}
