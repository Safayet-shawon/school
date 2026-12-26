import { emptyValues, type ApplyValues } from './form-rules';

/**
 * What a family has written so far. It lives in the memory of this tab and
 * nowhere else: no storage, no cookie, no address. It outlasts a change of
 * language, and it is gone with a reload or when the admission pages are left.
 */
export interface Draft {
  cycleId: string;
  /** Sent with every attempt, so a second one cannot create a second application. */
  submissionKey: string;
  values: ApplyValues;
  /** Furthest step the answers so far allow, and the one that was open. */
  reached: number;
  step: number;
}

let draft: Draft | null = null;

/** Works on plain http as well, where crypto.randomUUID does not exist. */
const newKey = () =>
  [...crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

export function draftFor(cycleId: string): Draft {
  if (draft?.cycleId !== cycleId) {
    draft = { cycleId, submissionKey: newKey(), values: emptyValues(), reached: 0, step: 0 };
  }
  return draft;
}

/** Keeps up with the form. After sending there is no draft left to keep up. */
export function rememberDraft(change: Partial<Pick<Draft, 'values' | 'reached' | 'step'>>) {
  if (draft) draft = { ...draft, ...change };
}

export const draftedCycle = () => draft?.cycleId;

export const forgetDraft = () => {
  draft = null;
};

/** For a component that goes away: a new language keeps the draft, another page does not. */
export function forgetDraftOutside() {
  if (!/\/admission(\/|$)/.test(window.location.pathname)) forgetDraft();
}
