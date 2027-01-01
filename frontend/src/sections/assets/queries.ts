'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { assetsService as service, type AssetLineQuery } from '@/api/services/assets';
import { useQueryKeys } from '@/platform/workspace-context';

const useKeys = () => useQueryKeys().admin.assets;
export const useAssetKey = (assetId: string) => useKeys().one('records', assetId);

/** One hook for every list. The old answer stays in sight while the next one is loading. */
const list =
  <Query extends object, Rows>(
    name: string,
    read: (query: Query, signal?: AbortSignal) => Promise<Rows>,
  ) =>
  (query: Query, enabled = true) =>
    useQuery({
      queryKey: useKeys().list(name, query),
      queryFn: ({ signal }) => read(query, signal),
      placeholderData: keepPreviousData,
      enabled,
    });

/** The same for one record. It never shows another record while it is loading. */
const single =
  <Row>(name: string, read: (id: string, signal?: AbortSignal) => Promise<Row>) =>
  (id: string) =>
    useQuery({
      queryKey: useKeys().one(name, id),
      queryFn: ({ signal }) => read(id, signal),
    });

const whole =
  <Row>(name: string, read: (signal?: AbortSignal) => Promise<Row>) =>
  () =>
    useQuery({ queryKey: useKeys().list(name, {}), queryFn: ({ signal }) => read(signal) });

export const useAssetOverview = whole('overview', service.overview);
export const useAssetSetup = whole('setup', service.setup);
export const useMyAssets = whole('mine', service.mine);
export const useAssets = list('records', service.records);
export const useAsset = single('records', service.record);
export const useSources = list('sources', service.sources);
export const useCustodians = list('custodians', service.custodians);
export const useEvents = list('events', service.events);
export const useWork = list('maintenance', service.maintenance);
export const useChecks = list('verifications', service.verifications);
export const useCheck = single('verifications', service.verification);
export const useCheckLines = (verificationId: string, query: AssetLineQuery) =>
  useQuery({
    queryKey: useKeys().list(`lines:${verificationId}`, query),
    queryFn: ({ signal }) => service.lines(verificationId, query, signal),
    placeholderData: keepPreviousData,
  });
export const useDisposals = list('disposals', service.disposals);
