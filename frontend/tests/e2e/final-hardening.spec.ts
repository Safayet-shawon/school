import { expect, test } from '@playwright/test';
import { zerosoftBrand } from '../../src/config/zerosoft';
import {
  openReady,
  responds,
  setDemo,
  watchMovement,
  watchPolicy,
  workspaceAccounts,
} from './helpers';

const nonceOf = (policy: string | undefined) => /'nonce-([^']+)'/.exec(policy ?? '')?.[1];

test('every page has a strict policy with a nonce of its own, on all of its scripts', async ({
  page,
  request,
}) => {
  const seen = new Set<string>();
  // The last two do not exist. Their pages are protected as well.
  for (const path of ['/en/login', '/bn/login', '/en/admission', '/en/nowhere', '/en/no.where']) {
    const response = await request.get(path);
    const policies = response
      .headersArray()
      .filter(({ name }) => name.toLowerCase() === 'content-security-policy');
    expect(policies, path).toHaveLength(1);
    const policy = policies[0]!.value;
    const scripts = policy.split('; ').find((rule) => rule.startsWith('script-src '));
    expect(scripts, path).not.toMatch(/unsafe-|https?:|\*/);
    const nonce = nonceOf(policy)!;
    expect(seen.has(nonce)).toBe(false);
    seen.add(nonce);
    const tags = (await response.text()).match(/<script\b[^>]*>/g)!;
    expect(tags.length).toBeGreaterThan(3);
    for (const tag of tags) expect(tag).toContain(`nonce="${nonce}"`);
  }
  // A visitor cannot bring a nonce along.
  const answer = await request.get('/en/login', {
    headers: { 'x-nonce': 'mine', 'content-security-policy': "script-src 'nonce-mine'" },
  });
  expect(await answer.text()).not.toContain('nonce="mine"');
  await page.goto('/en/login');
  await responds(page);
});

test('the policy stops what came in through the page', async ({ page }) => {
  const refused = await watchPolicy(page);
  // As if a field somebody filled in had been written into the page without care.
  const injected =
    '<script>window.broken = 1</script><script src="/evil.js"></script>' +
    '<script src="https://example.com/evil.js"></script><img src="/none" onerror="window.broken = 2">';
  await page.route('**/en/login', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace('</main>', `${injected}</main>`);
    await route.fulfill({ response, body });
  });
  await page.goto('/en/login');
  await expect
    .poll(() => refused.filter((text) => text.startsWith('script-src')).length)
    .toBeGreaterThanOrEqual(4);
  const broken = () => page.evaluate(() => (window as unknown as { broken?: number }).broken);
  expect(await broken()).toBeUndefined();
  // Nothing can be sent to another address either.
  const sent = page.evaluate(() => fetch('https://example.com/').then(() => 'sent'));
  await expect(sent).rejects.toThrow();
  await expect
    .poll(() => refused.some((text) => text.startsWith('connect-src https://example.com')))
    .toBe(true);
});

for (const [workspace, account] of workspaceAccounts)
  for (const locale of ['en', 'bn'])
    test(`/${locale}/${workspace} works within the policy and hardly moves while it loads`, async ({
      page,
      context,
    }) => {
      await setDemo(context, { account });
      const refused = await watchPolicy(page);
      const movement = await watchMovement(page);
      await openReady(page, `/${locale}/${workspace}`);
      expect(await movement()).toBeLessThanOrEqual(0.1);
      // Lists, menus and dialogs bring styles of their own.
      await page.keyboard.press('Control+k');
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(refused).toEqual([]);
    });

test('select lists, messages and blocked scrolling keep their styles', async ({
  page,
  context,
}) => {
  await setDemo(context, { account: 'usr_farhana' });
  const refused = await watchPolicy(page);
  await openReady(page, '/en/admin');
  const body = page.locator('body');

  await page.getByRole('button', { name: /Your account/ }).click();
  await expect(body).toHaveCSS('overflow', 'hidden');
  await page.keyboard.press('Escape');
  await expect(body).not.toHaveCSS('overflow', 'hidden');

  await page.getByRole('button', { name: 'Demo controls' }).click();
  await page.getByRole('combobox', { name: 'Network' }).click();
  await expect(page.locator('[data-radix-select-viewport]')).toHaveCSS('scrollbar-width', 'none');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  await page
    .getByRole('group', { name: 'Quick actions' })
    .getByRole('button', { name: /download/i })
    .click();
  const list = page.locator('[data-sonner-toaster]');
  await expect(list.locator('[data-sonner-toast]')).toBeVisible();
  await expect(list).toHaveCSS('position', 'fixed');
  expect(refused).toEqual([]);
});

test('the control plane has its own colours', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_platform' });
  await openReady(page, '/en/platform');
  const colour = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--brand-primary').trim(),
    );
  expect((await colour()).toLowerCase()).toBe(zerosoftBrand.theme.primary.toLowerCase());
});

test('the place of the menu is held until the menu arrives', async ({ browser }) => {
  // Without scripts nothing moves a late part into its place, so what the server sent first stays.
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 1440, height: 900 },
  });
  await setDemo(context, { account: 'usr_mahbub' });
  const page = await context.newPage();
  await page.goto('/en/leadership');
  const main = (await page.locator('main').boundingBox())!;
  expect(main.x).toBe(264);
  expect(main.width).toBe(1440 - 264);
  await context.close();
});

test('signing out works with the keyboard alone', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: /Your account/ }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/en/login');
});
