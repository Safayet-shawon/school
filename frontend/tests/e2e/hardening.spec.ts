import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { openReady, setDemo, signInAs, totalOf } from './helpers';

const admin = 'usr_farhana';
const ownerCookie = 'zs_demo_data';
const url = `http://localhost:${process.env.PW_PORT ?? '3000'}`;
const ownerOf = async (context: BrowserContext) =>
  (await context.cookies()).find(({ name }) => name === ownerCookie)?.value;

const approve = (page: Page, id = 'apr_001') =>
  page.request.post(`/api/v1/approvals/${id}/decision`, { data: { decision: 'approved' } });
const waiting = (page: Page) => totalOf(page, '/approvals?status=pending');

/** As many rows as one import may have, with long names in Bengali. */
const rows = 500;
const line = (index: number) =>
  [
    `TCH-7${String(index).padStart(4, '0')}`,
    `Imported Teacher ${index} of the morning shift`,
    `আমদানি করা প্রভাতি শাখার শিক্ষক নম্বর ${index}`,
    'teacher',
    'Assistant teacher',
    'সহকারী শিক্ষক',
    'Academic affairs',
    'শিক্ষা বিষয়ক বিভাগ',
  ].join(',');
const file = [
  'institutional_id,name_en,name_bn,category,title_en,title_bn,department_en,department_bn',
  ...Array.from({ length: rows }, (_, index) => line(index)),
].join('\n');

test('the largest import, in Bengali, is checked, added once and can be sent again', async ({
  page,
  context,
}) => {
  test.slow();
  await setDemo(context, { account: admin });
  await openReady(page, '/en/admin/imports');
  const before = await totalOf(page, '/members');
  await page.getByRole('radio', { name: /accounts/i }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'teachers.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(file),
  });
  const checked = page.waitForRequest(/imports\/preview$/);
  await page.getByRole('button', { name: 'Check rows' }).click();
  const body = (await checked).postData()!;
  // More than a browser sends with `keepalive`, which used to fail as a lost connection.
  expect(Buffer.byteLength(body)).toBeGreaterThan(64 * 1024);
  expect(body).toContain('আমদানি করা');
  const refused = await page.evaluate(
    (text) =>
      fetch('/api/v1/imports/preview', { method: 'POST', body: text, keepalive: true }).then(
        () => false,
        () => true,
      ),
    body,
  );
  expect(refused).toBe(true);

  const sent: string[] = [];
  page.on('request', (request) => {
    if (/\/imports$/.test(request.url()) && request.method() === 'POST') sent.push(request.url());
  });
  const added = page.waitForResponse(
    (response) => /\/imports$/.test(response.url()) && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: `Add ${rows} rows` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Add records' }).dblclick();
  const answer = await added;
  expect(answer.status()).toBe(201);
  expect((await answer.json()).counts).toMatchObject({ valid: rows, duplicate: 0, invalid: 0 });
  await expect(page.getByRole('main').getByRole('table')).toContainText('teachers.csv');
  expect(sent).toHaveLength(1);
  expect(await totalOf(page, '/members')).toBe(before + rows);

  // The answer was lost and somebody sends the file again: every row is known already.
  const again = await page.request.post('/api/v1/imports', {
    data: body,
    headers: { 'Content-Type': 'application/json' },
  });
  expect((await again.json()).counts).toMatchObject({ valid: 0, duplicate: rows });
  expect(await totalOf(page, '/members')).toBe(before + rows);
});

test('an import that is cut off says so, and nothing is sent again by itself', async ({
  page,
  context,
}) => {
  await setDemo(context, { account: admin });
  await openReady(page, '/en/admin/imports');
  let tries = 0;
  await page.route(/imports\/preview$/, (route) => {
    tries += 1;
    return tries === 1 ? route.abort('connectionreset') : route.continue();
  });
  await page.getByRole('radio', { name: /accounts/i }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'teachers.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(file),
  });
  const check = page.getByRole('button', { name: 'Check rows' });
  await check.click();
  await expect(check).toBeEnabled();
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
  expect(tries).toBe(1);
  await check.click();
  await expect(page.getByRole('button', { name: `Add ${rows} rows` })).toBeVisible();
});

test('two browsers never share records, and a reset reaches one of them', async ({ browser }) => {
  const [one, two] = await Promise.all([browser.newContext(), browser.newContext()]);
  const [first, second] = await Promise.all([one.newPage(), two.newPage()]);
  for (const [context, page] of [
    [one, first],
    [two, second],
  ] as const) {
    await setDemo(context, { account: admin });
    await page.goto(`${url}/en/admin`);
  }
  expect(await ownerOf(one)).not.toBe(await ownerOf(two));
  const api = (page: Page, path: string) => page.request.post(`${url}${path}`, { data: {} });
  const decide = (page: Page) =>
    page.request.post(`${url}/api/v1/approvals/apr_001/decision`, {
      data: { decision: 'approved' },
    });
  const pending = async (page: Page) =>
    (await (await page.request.get(`${url}/api/v1/approvals?status=pending`)).json()).pageInfo
      .total as number;
  expect((await decide(first)).status()).toBe(200);
  expect([await pending(first), await pending(second)]).toEqual([8, 9]);
  expect((await decide(second)).status()).toBe(200);
  await api(first, '/api/demo/reset');
  expect([await pending(first), await pending(second)]).toEqual([9, 8]);
  await Promise.all([one.close(), two.close()]);
});

test('a damaged ID is replaced by the page and by the API, and reaches nobody’s records', async ({
  page,
  context,
}) => {
  await setDemo(context, { account: admin });
  for (const value of ['shared', '%E0%A4%A', '..%2F..%2Foutside']) {
    // An open page fetches by itself, and would have the ID replaced before the next request.
    await page.goto('about:blank');
    await context.addCookies([{ name: ownerCookie, value, url }]);
    const refused = await approve(page);
    expect(refused.status()).toBe(409);
    expect((await refused.json()).code).toBe('context_changed');
    // The refusal brought an ID, so the next attempt is this browser's own.
    expect(await ownerOf(context)).toMatch(/^[a-f0-9]{32}$/);
    expect((await approve(page)).status()).toBe(200);
    expect(await waiting(page)).toBe(8);

    await context.addCookies([{ name: ownerCookie, value, url }]);
    await openReady(page, '/en/admin/approvals');
    expect(await ownerOf(context)).toMatch(/^[a-f0-9]{32}$/);
    expect(await waiting(page)).toBe(9);
  }
});

test('whoever signs out leaves no records behind, and “back” shows none', async ({
  page,
  context,
}) => {
  await setDemo(context, { account: admin });
  await openReady(page, '/en/admin/people');
  const name = await page.getByRole('table').getByRole('row').nth(1).innerText();
  await page.getByRole('button', { name: /Your account/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goBack();
  await expect(page).not.toHaveURL(/admin\/people/);
  await expect(page.getByText(name.split('\n')[0]!)).toHaveCount(0);

  const answer = await page.request.get('/api/v1/members');
  expect(answer.status()).toBe(401);
  expect(answer.headers()['cache-control']).toBe('private, no-store');
  await signInAs(context, 'usr_tahmid');
  expect((await page.request.get('/api/v1/members')).status()).toBe(403);
});

test('pages carry the headers that protect them', async ({ page }) => {
  const response = await page.goto('/en/login');
  const headers = response!.headers();
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['content-security-policy']).toContain("object-src 'none'");
  expect(headers['cross-origin-opener-policy']).toBe('same-origin');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['cache-control']).toContain('no-store');
  expect(headers['x-powered-by']).toBeUndefined();
});
