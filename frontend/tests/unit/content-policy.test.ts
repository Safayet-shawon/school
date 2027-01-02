// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import { filePolicy, newNonce, pagePolicy, toastStyleHash } from '@/config/content-policy';
import { zerosoftBrand } from '@/config/zerosoft';
import proxy, { config } from '@/proxy';

// Node cannot load the original here. It passes the headers on in the same way, which
// tests/e2e/final-hardening.spec.ts sees in a browser.
vi.mock('next-intl/middleware', async () => {
  const { NextResponse } = await import('next/server');
  return {
    default: () => (request: NextRequest) =>
      NextResponse.next({ request: { headers: new Headers(request.headers) } }),
  };
});

const rules = (policy: string) =>
  Object.fromEntries(
    policy.split('; ').map((rule) => {
      const [name, ...sources] = rule.split(' ');
      return [name, sources];
    }),
  );

describe('the policy of a page', () => {
  it('runs only scripts with the nonce of this answer', () => {
    const { 'script-src': scripts } = rules(pagePolicy('abc'));
    expect(scripts).toEqual(["'self'", "'nonce-abc'", "'strict-dynamic'"]);
  });

  it('allows eval to developers only, and nobody inline scripts', () => {
    expect(pagePolicy('abc')).not.toContain('unsafe-eval');
    const development = rules(pagePolicy('abc', { development: true }));
    expect(development['script-src']).toContain("'unsafe-eval'");
    expect(development['script-src']).not.toContain("'unsafe-inline'");
  });

  it('names every kind of source, and leaves style attributes as the only inline part', () => {
    const page = rules(pagePolicy('abc', { apiBaseUrl: '/api/v1' }));
    expect(page).toMatchObject({
      'default-src': ["'self'"],
      'connect-src': ["'self'"],
      'font-src': ["'self'"],
      'frame-ancestors': ["'none'"],
      'frame-src': ["'none'"],
      'img-src': ["'self'", 'blob:', 'data:'],
      'object-src': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
    });
    const inline = Object.keys(page).filter((name) => page[name]!.includes("'unsafe-inline'"));
    expect(inline).toEqual(['style-src-attr']);
  });

  it('adds the address of an API that stands elsewhere, and nothing that is no address', () => {
    const page = rules(pagePolicy('abc', { apiBaseUrl: 'https://api.school.example/v1' }));
    expect(page['connect-src']).toEqual(["'self'", 'https://api.school.example']);
    expect(pagePolicy('abc', { apiBaseUrl: 'C:/somewhere/api' })).toBe(pagePolicy('abc'));
  });

  it('knows the style sheet of the installed list of messages', () => {
    const source = readFileSync('node_modules/sonner/dist/index.mjs', 'utf8');
    const sheets = [...source.matchAll(/__insertCSS\(("(?:[^"\\]|\\.)*")\)/g)];
    expect(sheets).toHaveLength(1);
    const text = JSON.parse(sheets[0]![1]!) as string;
    expect(toastStyleHash).toBe(`sha256-${createHash('sha256').update(text).digest('base64')}`);
  });
});

it('paints the control plane in the colours of its brand, from a file', () => {
  const sheet = readFileSync('src/app/[locale]/(workspace)/platform/platform.css', 'utf8');
  for (const [name, colour] of Object.entries(zerosoftBrand.theme))
    expect(sheet).toContain(`--brand-${name}: ${colour.toLowerCase()} !important;`);
});

it('gives files a policy without inline scripts', () => {
  expect(rules(filePolicy)['script-src']).toEqual(["'self'"]);
});

it('never gives the same nonce twice, each of 128 bits', () => {
  const nonces = Array.from({ length: 200 }, newNonce);
  expect(new Set(nonces).size).toBe(200);
  for (const nonce of nonces) expect(Buffer.from(nonce, 'base64')).toHaveLength(16);
});

describe('the proxy', () => {
  const ask = (headers: Record<string, string> = {}) =>
    proxy(new NextRequest('http://localhost/en/login', { headers }));
  const nonceOf = (policy: string | null) => /'nonce-([^']+)'/.exec(policy ?? '')?.[1];

  it('sends the same new nonce to the browser and to the page', () => {
    const answers = [ask(), ask()];
    const nonces = answers.map(({ headers }) => nonceOf(headers.get('content-security-policy')));
    expect(nonces[0]).not.toBe(nonces[1]);
    for (const [index, { headers }] of answers.entries()) {
      expect(headers.get('x-middleware-request-x-nonce')).toBe(nonces[index]);
      expect(nonceOf(headers.get('x-middleware-request-content-security-policy'))).toBe(
        nonces[index],
      );
    }
  });

  it('takes no nonce from a visitor', () => {
    const { headers } = ask({
      'x-nonce': 'mine',
      'content-security-policy': "script-src 'nonce-mine'",
    });
    expect(headers.get('x-middleware-request-x-nonce')).not.toBe('mine');
    expect(headers.get('content-security-policy')).not.toContain('mine');
  });

  it('also answers for a page with a dot in its address', () => {
    expect(config.matcher).toContain('/(en|bn)/:path*');
  });
});
