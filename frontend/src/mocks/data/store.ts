import { isOwnerId } from '@/config/demo';
import { withPlan } from './modules';
import { createDataset, datasetVersion } from './seed';
import { createPlatform, platformVersion } from '../platform/seed';
import type { PlatformData } from '../platform/types';
import { fileStorage, memoryStorage, type Storage } from './storage';
import type { Dataset } from './types';

let storage: Storage =
  process.env.NODE_ENV === 'test'
    ? memoryStorage()
    : fileStorage(process.env.DEMO_DATA_DIR ?? '.demo-data');

export function setStorage(next: Storage) {
  storage = next;
}

/**
 * A browser without a proper ID owns no records. It reads the starting ones and can change
 * nothing, because whatever it saved would be seen by everybody else without an ID.
 */
const ownerless = () =>
  Response.json(
    { status: 409, code: 'context_changed', title: 'This browser has no demo records yet' },
    { status: 409, headers: { 'Content-Type': 'application/problem+json' } },
  );

const starting = new Map<string, Dataset>();

/**
 * The starting records of a school. They are always the same, so they are put together once.
 * Everyone gets a copy, because a handler may change what it reads. Each list is copied when it
 * is first read, because most requests need only a few of them.
 */
function startingRecords(slug: string): Dataset {
  let dataset = starting.get(slug);
  if (!dataset) starting.set(slug, (dataset = createDataset(slug)));
  const copy = {} as Dataset;
  for (const [name, original] of Object.entries(dataset)) {
    const set = (value: unknown) =>
      Object.defineProperty(copy, name, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
    Object.defineProperty(copy, name, {
      enumerable: true,
      configurable: true,
      get: () => {
        const own: unknown = structuredClone(original);
        set(own);
        return own;
      },
      set,
    });
  }
  return copy;
}

/**
 * The records of one school as one browser sees them. Each browser has its own
 * copy, so two reviewers never disturb each other. Nothing is saved until
 * something changes.
 */
export const readDataset = (owner: string | undefined, slug: string): Dataset =>
  withPlan(
    savedOrStarting(owner, slug),
    () => readPlatform(owner).tenants.find((tenant) => tenant.slug === slug)?.modules,
  );

function savedOrStarting(owner: string | undefined, slug: string): Dataset {
  // The owner becomes a folder name, so anything but a plain ID never reaches the storage.
  const saved = isOwnerId(owner) ? storage.read(owner, slug) : null;
  if (saved) {
    try {
      const lists = JSON.parse(saved) as Partial<Dataset>;
      if (lists.version === datasetVersion) return Object.assign(startingRecords(slug), lists);
    } catch {
      // A file someone edited by hand is treated like one from an older version.
    }
  }
  return startingRecords(slug);
}

/** Only what was used is written down. A list nobody read is still the starting one. */
function toSave(dataset: Dataset) {
  const used = Object.entries(Object.getOwnPropertyDescriptors(dataset)).filter(
    ([, property]) => !property.get,
  );
  return JSON.stringify({
    ...Object.fromEntries(used.map(([name, property]) => [name, property.value as unknown])),
    version: datasetVersion,
  });
}

/**
 * Reads, changes and saves without a pause, so two requests cannot lose each
 * other's work. A request that ends in a refusal saves nothing at all. Without an owner it
 * throws the refusal, which MSW sends as the answer.
 */
export function changeDataset<T>(
  owner: string | undefined,
  slug: string,
  change: (dataset: Dataset) => T,
): T {
  if (!isOwnerId(owner)) throw ownerless();
  const dataset = readDataset(owner, slug);
  const result = change(dataset);
  if (result instanceof Response && !result.ok) return result;
  storage.write(owner, slug, toSave(dataset));
  return result;
}

/** No school can have this name, because an underscore is not allowed in one. */
const platformFile = '_platform';

let platformStart: PlatformData | undefined;

/** The records of Zerosoft26. They lie beside those of the schools, never inside them. */
export function readPlatform(owner: string | undefined): PlatformData {
  const saved = isOwnerId(owner) ? storage.read(owner, platformFile) : null;
  if (saved) {
    try {
      const data = JSON.parse(saved) as PlatformData;
      if (data.version === platformVersion) return data;
    } catch {
      // A file someone edited by hand is treated like one from an older version.
    }
  }
  return structuredClone((platformStart ??= createPlatform()));
}

export function changePlatform<T>(owner: string | undefined, change: (data: PlatformData) => T): T {
  if (!isOwnerId(owner)) throw ownerless();
  const data = readPlatform(owner);
  const result = change(data);
  if (result instanceof Response && !result.ok) return result;
  storage.write(owner, platformFile, JSON.stringify(data));
  return result;
}

/** Puts every school back to its starting records for this browser, and for no other. */
export function resetDatasets(owner: string | undefined) {
  if (isOwnerId(owner)) storage.clear(owner);
}
