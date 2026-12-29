import type { AssetReference } from '@/api/types';

/**
 * What the asset register of a later phase may read about goods that were bought here: one entry
 * for each line of an issue with an item of the kind `asset`. The ID is stable, so an asset can
 * keep it for good. The register writes nothing back, and this module knows nothing about assets
 * after they were handed out: tags, depreciation and disposal belong to that phase.
 */
export type AssetSource = (query: { page: number; pageSize: number }) => Promise<{
  items: AssetReference[];
}>;
