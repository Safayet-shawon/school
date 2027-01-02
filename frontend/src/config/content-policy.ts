/**
 * What a page may load and run. Every page is answered with a nonce of its own, which only the
 * scripts that Next.js and this app write into it carry. A script that came in any other way,
 * such as through a field somebody filled in, does not run.
 */

/**
 * The list of messages (sonner) writes its own style sheet into the page and knows no nonce. Its
 * text is allowed by its fingerprint. tests/unit/content-policy.test.ts compares it with the
 * installed version, so an update cannot lose the style unnoticed.
 */
export const toastStyleHash = 'sha256-StEaX+se6YS7pqjzrzMIA0KaX9zF/8zAhvQXZAe5epY=';

/** It also adds that sheet before it writes the text into it, so an empty one is allowed too. */
const emptyStyleHash = 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=';

/** Holds for every answer, also for files. */
const everywhere = [
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
];

/** An API at another address has to be named. At the usual `/api/v1` there is nothing to add. */
function apiOrigin(base: string | undefined) {
  return base && /^https?:/.test(base) ? ` ${new URL(base).origin}` : '';
}

interface PageOptions {
  /** React needs `eval` for its messages to developers, and Next.js writes styles without a nonce. */
  development?: boolean;
  apiBaseUrl?: string;
}

export function pagePolicy(nonce: string, { development, apiBaseUrl }: PageOptions = {}) {
  const api = apiOrigin(apiBaseUrl);
  return [
    "default-src 'self'",
    // With strict-dynamic only the nonce counts, and what a script with it loads itself.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    development
      ? "style-src 'self' 'unsafe-inline'"
      : `style-src 'self' 'nonce-${nonce}' '${toastStyleHash}' '${emptyStyleHash}'`,
    // The colours of the school and the widths of bars are style attributes. They run nothing.
    "style-src-attr 'unsafe-inline'",
    `img-src 'self' blob: data:${api}`,
    "font-src 'self'",
    `connect-src 'self'${development ? ' ws:' : ''}${api}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'none'",
    ...everywhere,
  ].join('; ');
}

/** For files, the API of the demo and the page without a connection, which brings its own style. */
export const filePolicy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  ...everywhere,
].join('; ');

/** 128 random bits. */
export const newNonce = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
