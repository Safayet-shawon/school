import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api/client';
import { keepaliveBytes } from '@/api/keepalive';
import { ApiProblem, readProblem } from '@/api/problem';
import { decodeCookie, isOwnerId, newOwnerId } from '@/config/demo';
import { parseCsv, toCsv } from '@/platform/imports/csv';
import {
  draftLastsMs,
  dropDrafts,
  findDraft,
  keepDraft,
  whenForgotten,
} from '@/platform/session/drafts';
import { csvOf } from '@/shared/records/csv';
import { daysBetween } from '@/shared/school-time';

const sent: RequestInit[] = [];
let respond: () => Promise<Response>;
beforeEach(() => {
  sent.length = 0;
  respond = async () => new Response(null, { status: 204 });
  vi.stubGlobal('fetch', (_: string, init: RequestInit) => {
    sent.push(init);
    return respond();
  });
});
afterEach(() => void vi.unstubAllGlobals());

const notice = (body: string) =>
  api.post('/notices', {
    body: { title: 'x', body, audience: 'everyone', publishOn: '2026-11-17', important: false },
  });

describe('a change that is sent', () => {
  it('outlives the page when it is small', async () => {
    await notice('short');
    expect(sent[0]!.keepalive).toBe(true);
    await api.get('/session').catch(() => null);
    expect(sent[1]!.keepalive).toBe(false);
  });

  it('is counted in bytes, so Bengali text is not taken for a small one', async () => {
    // 20,000 letters are fewer than the limit, but 60,000 bytes.
    await notice('ক'.repeat(20_000));
    expect(sent[0]!.keepalive).toBe(false);
    expect(new TextEncoder().encode(sent[0]!.body as string).length).toBeGreaterThan(60_000);
    await notice('a'.repeat(200_000));
    expect(sent[1]!.keepalive).toBe(false);
  });

  it('shares the room with others under way and gives it back, also after a failure', async () => {
    const half = 'a'.repeat(keepaliveBytes / 2);
    let finish = () => {};
    respond = () =>
      new Promise((resolve) => (finish = () => resolve(new Response(null, { status: 204 }))));
    const first = notice(half);
    respond = () => Promise.reject(new TypeError('Failed to fetch'));
    const other = 'b'.repeat(half.length);
    await expect(notice(other)).rejects.toMatchObject({ code: 'network_error' });
    finish();
    await first;
    await expect(notice(half)).rejects.toThrow(ApiProblem);
    await expect(notice(half)).rejects.toThrow(ApiProblem);
    expect(sent.map((item) => item.keepalive)).toEqual([true, false, true, true]);
  });

  it('is sent once. A lost answer is never a reason to send it again', async () => {
    respond = () => Promise.reject(new TypeError('Failed to fetch'));
    await expect(notice('x'.repeat(100_000))).rejects.toMatchObject({ status: 0 });
    expect(sent).toHaveLength(1);
  });

  it('is sent once for a double click, and again when it was answered', async () => {
    const finish: (() => void)[] = [];
    respond = () =>
      new Promise((resolve) => finish.push(() => resolve(Response.json({ id: 'ntc_1' }))));
    const both = [notice('same'), notice('same')];
    const other = notice('something else');
    expect(sent).toHaveLength(2);
    finish.forEach((answer) => answer());
    expect(await Promise.all(both)).toEqual([{ id: 'ntc_1' }, { id: 'ntc_1' }]);
    await other;

    respond = () => Promise.reject(new TypeError('Failed to fetch'));
    const lost = await Promise.allSettled([notice('same'), notice('same')]);
    expect(lost.map(({ status }) => status)).toEqual(['rejected', 'rejected']);
    expect(sent).toHaveLength(3);
    await expect(notice('same')).rejects.toThrow(ApiProblem);
    expect(sent).toHaveLength(4);
  });

  it('asks before the page closes while a large one is under way, and only then', async () => {
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    let during = false;
    respond = async () => {
      during = closing();
      return new Response(null, { status: 204 });
    };
    await notice('x'.repeat(100_000));
    expect(during).toBe(true);
    expect(closing()).toBe(false);
    await notice('short');
    expect(during).toBe(false);
  });
});

describe('an answer that is not ours', () => {
  const read = (body: string, status: number) => readProblem(new Response(body, { status }));

  it.each([
    ['<html>Bad gateway</html>', 502, 'server_error'],
    ['null', 500, 'server_error'],
    ['{"code":"toString"}', 500, 'server_error'],
    ['{"error":"expired"}', 401, 'session_expired'],
    ['[]', 403, 'forbidden'],
    ['', 413, 'validation_failed'],
  ])('becomes a plain problem: %s', async (body, status, code) => {
    expect(await read(body, status)).toMatchObject({ status, code });
  });

  it('keeps what the API said, and only words as the codes of fields', async () => {
    const fields = { name: 'required', other: { html: '<b>' } };
    expect(await read(JSON.stringify({ code: 'duplicate', title: 'T', fields }), 409)).toEqual({
      status: 409,
      code: 'duplicate',
      title: 'T',
      fields: { name: 'required' },
    });
  });

  it('is a problem also when a good status carries something unreadable', async () => {
    respond = async () => new Response('<html>', { status: 200 });
    await expect(api.get('/session')).rejects.toMatchObject({ code: 'server_error' });
  });
});

describe('a file for a spreadsheet', () => {
  const formulas = [
    '=SUM(A1)',
    '+8801000200300',
    '-1+cmd',
    '@SUM(A1)',
    ' =1+1',
    '\t=1+1',
    '\r=1',
    '\n=1',
    '\u00a0=1',
    '\u200b=1',
    '\ufeff=1',
    '\u0000=1',
    '＝1+1',
    '＋1',
    '－1',
    '＠a',
    '=HYPERLINK("http://x","ক")',
    '\tabc',
  ];
  const plain = [
    'ক',
    'বাংলা, "উদ্ধৃতি"',
    'Anika',
    "O'Neil",
    "'quoted'",
    'a=b',
    '2026-11-17',
    'two\nlines',
    '12',
    '',
  ];

  it.each(formulas)('marks %j as text in both kinds of export', (value) => {
    expect(parseCsvRaw(csvOf([[value]]))).toBe(`'${value}`);
    expect(parseCsvRaw(toCsv([[value]]))).toBe(`'${value}`);
  });

  it.each(plain)('leaves %j as it is', (value) => {
    expect(parseCsvRaw(csvOf([[value]]))).toBe(value);
    expect(parseCsvRaw(toCsv([[value]]))).toBe(value);
  });

  it('keeps a number a number, and marks words that look like one', () => {
    expect(csvOf([[-5, 3.5, '-5']])).toBe('"-5","3.5","\'-5"');
  });

  it('is read back as it was meant, however often it is written', () => {
    const values = ['=SUM(A1)', '+8801000200300', "'=already", "''+twice", ...plain.slice(0, -1)];
    let cells = values;
    for (let round = 0; round < 3; round += 1) {
      cells = parseCsv(toCsv([cells]))[0]!.cells;
      expect(cells).toEqual(values);
      expect(parseCsv(csvOf([cells]))[0]!.cells).toEqual(values);
    }
  });

  /** The one cell of a file, with nothing trimmed or taken off. */
  function parseCsvRaw(text: string) {
    const body = text.replace(/^\ufeff/, '').replace(/\r\n$/, '');
    return body.startsWith('"') ? body.slice(1, -1).replaceAll('""', '"') : body;
  }
});

describe('work left on a shared computer', () => {
  const isText = (value: unknown): value is string => typeof value === 'string';
  const place = { context: 'inst-1/usr_farhana', record: 'marks/a' };
  beforeEach(() => sessionStorage.clear());

  it('is not offered any more after a school day', () => {
    keepDraft(place, { version: 1, at: Date.now() - draftLastsMs + 60_000, value: 'work' });
    expect(findDraft(place, isText)?.value).toBe('work');
    keepDraft(place, { version: 1, at: Date.now() - draftLastsMs, value: 'work' });
    expect(findDraft(place, isText)).toBeUndefined();
    expect(sessionStorage).toHaveLength(0);
  });

  it('is removed when its owner comes back too late, and what is newer stays', () => {
    keepDraft(place, { version: 1, at: Date.now() - draftLastsMs, value: 'old' });
    keepDraft({ ...place, record: 'marks/b' }, { version: 1, at: Date.now(), value: 'new' });
    sessionStorage.setItem('zs-draft:inst-1/usr_farhana:marks/c', '{broken');
    dropDrafts('usr_farhana');
    expect(sessionStorage).toHaveLength(1);
    expect(findDraft({ ...place, record: 'marks/b' }, isText)?.value).toBe('new');
  });

  it('leaves the memory as well when somebody signs out, not when they only move on', () => {
    const forget = vi.fn();
    whenForgotten(forget);
    dropDrafts('usr_farhana');
    expect(forget).not.toHaveBeenCalled();
    dropDrafts();
    expect(forget).toHaveBeenCalledOnce();
  });
});

describe('the ID of a browser', () => {
  it('has one form, and a cookie that cannot be decoded is none', () => {
    expect(isOwnerId(newOwnerId())).toBe(true);
    for (const value of [undefined, '', 'shared', '../x', 'A'.repeat(32), `${'a'.repeat(32)}\n`]) {
      expect(isOwnerId(value)).toBe(false);
    }
    expect(decodeCookie('%')).toBeUndefined();
    expect(decodeCookie('%E0%A6%95')).toBe('ক');
  });
});

describe('a list of days', () => {
  it('ends, also where the calendar does', () => {
    expect(daysBetween('2026-02-27', '2026-03-01')).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
    ]);
    expect(daysBetween('9999-12-30', '9999-12-31')).toEqual(['9999-12-30', '9999-12-31']);
    expect(daysBetween('2026-03-01', '2026-02-27')).toEqual([]);
  });
});
