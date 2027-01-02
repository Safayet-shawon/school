import { expect, test, type Page } from '@playwright/test';
import { institutions } from '../../src/mocks/fixtures/institutions';
import { horizontalOverflow, setDemo } from './helpers';

/** Leaves the page first: an open page notices that the account changed and reloads by itself. */
async function become(page: Page, account: string) {
  await page.goto('about:blank');
  await setDemo(page.context(), { account });
}

/** Takes modules away as an operator of Zerosoft26 does, in the records of this browser only. */
async function closeModules(page: Page, ...off: string[]) {
  await become(page, 'usr_platform');
  await page.goto('/en/platform');
  const status = await page.evaluate(
    async (modules) => {
      const at = '/api/v1/platform/tenants/inst_rajarbag';
      const { tenant } = await (await fetch(at)).json();
      const answer = await fetch(`${at}/entitlements`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: tenant.version,
          submissionKey: 'phase-15-modules',
          modules,
          reason: 'Agreed with the school',
        }),
      });
      return answer.status;
    },
    institutions[0]!.enabledWorkspaces.filter((id) => !off.includes(id)),
  );
  expect(status).toBe(200);
}

test('a closed module leaves the menu, its pages and the portals', async ({ page }) => {
  const menu = page.getByRole('navigation', { name: 'Main menu' }).first();
  const entry = (name: string) => menu.getByRole('link', { name, exact: true });
  await become(page, 'usr_tahmid');
  await page.goto('/en/student/attendance');
  await expect(entry('Results')).toBeVisible();
  await expect(entry('Fees')).toBeVisible();

  await closeModules(page, 'finance', 'examinations');
  await become(page, 'usr_tahmid');
  await page.goto('/en/student/attendance');
  await expect(entry('Attendance')).toBeVisible();
  await expect(entry('Results')).toHaveCount(0);
  await expect(entry('Fees')).toHaveCount(0);

  await page.goto('/en/student');
  await expect(page.getByRole('main').getByRole('region', { name: 'Homework' })).toBeVisible();
  // Nothing on the first page asks for what is closed, so nothing on it fails.
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  for (const path of ['/en/student/fees', '/en/student/results', '/en/student/exams']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/en\/unauthorized$/);
  }

  await become(page, 'usr_shirin');
  await page.goto('/en/guardian/children/std_rajarbag_tahmid');
  const tabs = page.getByRole('navigation', { name: 'About this child' });
  await expect(tabs.getByRole('link', { name: 'Homework' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Fees' })).toHaveCount(0);

  await become(page, 'usr_jahangir');
  await page.goto('/en/finance/invoices');
  await expect(page).toHaveURL(/\/en\/unauthorized$/);
});

test.describe('installed as an app', () => {
  test.use({ serviceWorkers: 'allow' });

  test('carries the school, and keeps nothing but the page without connection', async ({
    page,
    context,
  }) => {
    await setDemo(context, { account: 'usr_tahmid', tenant: 'rajarbag' });
    await page.goto('/en/student/fees');
    const manifest = await page.evaluate(async () => {
      const { href } = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!;
      return (await fetch(href)).json();
    });
    expect(manifest).toMatchObject({ display: 'standalone', start_url: '/' });
    expect(manifest.name).toContain('Rajarbag');
    await page.evaluate(() => navigator.serviceWorker.ready);
    // The first page was opened before the worker ran. These go through it.
    await page.reload();
    await page.goto('/en/student/results');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const kept = await page.evaluate(async () => {
      const names = await caches.keys();
      const all = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
      return all.flat().map(({ url }) => new URL(url).pathname);
    });
    expect(kept).toEqual(['/offline.html']);

    await context.setOffline(true);
    await expect(page.getByText('You are offline.')).toBeVisible();
    await page.goto('/en/student/fees');
    await expect(page.getByRole('heading', { name: 'No connection' })).toBeVisible();
    await expect(page.getByText('Tahmid')).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

    await context.setOffline(false);
    await page.getByRole('link', { name: /Try again/ }).click();
    await expect(page).toHaveURL(/\/en\/student\/fees$/);
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('You are offline.')).toHaveCount(0);
  });

  test('another school is installed under its own name', async ({ page, context }) => {
    await setDemo(context, { tenant: 'shapla' });
    await page.goto('/en/login');
    const answer = await page.request.get('/manifest.webmanifest');
    expect((await answer.json()).name).toBe('Shapla Model School');
    expect(answer.headers()['cache-control']).toContain('no-cache');
    const session = await context.newCDPSession(page);
    const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
    // Playwright's own windows are private ones, where no site can be installed.
    const errors = installabilityErrors.map(({ errorId }) => errorId);
    expect(errors.filter((id) => id !== 'in-incognito')).toEqual([]);
  });
});
