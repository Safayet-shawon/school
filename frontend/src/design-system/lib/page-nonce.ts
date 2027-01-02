/**
 * The nonce of the page that is open, for a style sheet that a part writes into it. The name is
 * the one the overlays of Radix look for by themselves. See src/i18n/warm-up.tsx.
 */
export const pageNonce = () =>
  (globalThis as { __webpack_nonce__?: string }).__webpack_nonce__ || undefined;
