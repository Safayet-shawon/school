/**
 * Work that was not saved yet, kept in this browser tab so that a reload does not lose it.
 * It belongs to one person at one school and to one record. Closing the tab or signing out
 * removes it, because school computers are shared.
 */
const prefix = 'zs-draft';

export interface DraftPlace {
  /** `contextKey` of the session: the school and the person. */
  context: string;
  /** What is being edited, for example `timetable/tt-1`. */
  record: string;
}

export interface Draft<T> {
  /** The version of the record the work began with. */
  version: number;
  /** When it was last changed, in milliseconds. */
  at: number;
  value: T;
}

const nameOf = ({ context, record }: DraftPlace) => `${prefix}:${context}:${record}`;

/** Some browsers refuse storage. Editing goes on without it, as it did before. */
function attempt<T>(work: (storage: Storage) => T): T | undefined {
  try {
    return work(window.sessionStorage);
  } catch {
    return undefined;
  }
}

/** Returns whether the work is really kept, so that the screen never promises more. */
export const keepDraft = (place: DraftPlace, draft: Draft<unknown>) =>
  attempt((storage) => {
    storage.setItem(nameOf(place), JSON.stringify(draft));
    return true;
  }) ?? false;

export const dropDraft = (place: DraftPlace) =>
  attempt((storage) => storage.removeItem(nameOf(place)));

/** What was kept, if it can still be read. Anything damaged is thrown away. */
export function findDraft<T>(
  place: DraftPlace,
  isValue: (value: unknown) => value is T,
): Draft<T> | undefined {
  const found = attempt((storage) => {
    const { version, at, value } = JSON.parse(storage.getItem(nameOf(place)) ?? 'null') ?? {};
    return Number.isInteger(version) && Number.isFinite(at) && isValue(value)
      ? { version, at, value }
      : undefined;
  });
  if (!found) dropDraft(place);
  return found;
}

/** Forgets the work of everybody, or of everybody but the person who is signed in now. */
export const dropDrafts = (exceptUserId?: string) =>
  attempt((storage) => {
    const names = Array.from({ length: storage.length }, (_, index) => storage.key(index) ?? '');
    for (const name of names) {
      const [kind, context] = name.split(':');
      const userId = context?.slice(context.indexOf('/') + 1);
      if (kind === prefix && (!exceptUserId || userId !== exceptUserId)) storage.removeItem(name);
    }
  });
