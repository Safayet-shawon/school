import { expect, test } from '@playwright/test';
import { openReady, setDemo } from './helpers';

test.beforeEach(async ({ context }) => setDemo(context, { account: 'usr_farhana' }));

test('moves between pages with the bottom menu', async ({ page }) => {
  await openReady(page, '/bn/admin');
  await page
    .getByRole('navigation', { name: 'প্রধান মেনু' })
    .getByRole('link', { name: 'নোটিশ' })
    .tap();
  await expect(page).toHaveURL('/bn/admin/notices');
});

test('opens the account drawer and switches workspace', async ({ page }) => {
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: 'More' }).tap();
  const drawer = page.getByRole('dialog', { name: 'Your account' });
  await expect(drawer.getByText('Farhana Sultana')).toBeVisible();
  await drawer.getByRole('button', { name: /Workspace/ }).tap();
  await page.getByRole('menuitemradio', { name: 'HR and staff' }).tap();
  await expect(page).toHaveURL('/en/hr');
});

test('puts what matters on the first screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openReady(page, '/en/admin');
  const top = (name: string | RegExp) =>
    page
      .getByRole('button', { name })
      .first()
      .evaluate((node) => node.getBoundingClientRect().top);
  // The bottom menu covers the last 64 px of the screen.
  expect(await top('Publish a notice')).toBeLessThan(200);
  expect(await top('Send a teacher to Class 8, Section C')).toBeLessThan(780);
  const heading = (name: string) =>
    page
      .getByRole('heading', { name })
      .evaluate((node) => node.getBoundingClientRect().top + window.scrollY);
  expect(await heading('Waiting for your decision')).toBeLessThan(1000);
  expect(await heading('Waiting for your decision')).toBeLessThan(
    await heading('Student attendance'),
  );
});

test('the timeline card grows with a long line of text', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openReady(page, '/bn/admin');
  const spill = await page
    .locator('.meridian-field')
    .first()
    .evaluate((node) => node.scrollHeight - node.clientHeight);
  // The red sun hangs 14 px below the line on purpose.
  expect(spill).toBeLessThanOrEqual(14);
});

/** Browsers place boxes on fractions of a pixel, so a 44px button can measure 43.99994. */
const smallestTarget = 44 - 0.01;

for (const path of ['', '/years', '/classes', '/calendar', '/people', '/access', '/imports']) {
  test(`main controls on /admin${path} are at least 44px tall`, async ({ page }) => {
    await openReady(page, `/en/admin${path}`);
    const small = await page.locator('header button, main button, nav a, nav button').evaluateAll(
      (nodes, least) =>
        nodes
          .map((node) => ({
            box: node.getBoundingClientRect(),
            name: node.getAttribute('aria-label') ?? node.textContent,
            // A choice is tapped through its label, which is the larger target.
            choice: ['radio', 'checkbox'].includes(node.getAttribute('role') ?? ''),
          }))
          .filter(({ box, choice }) => !choice && box.width > 0 && box.height < least)
          .map(({ box, name }) => `${name}: ${box.height}`),
      smallestTarget,
    );
    expect(small).toEqual([]);
  });
}

test('a person is added from a phone in Bangla', async ({ page }) => {
  await openReady(page, '/bn/admin/people');
  await page.getByRole('button', { name: 'ব্যক্তি যোগ করুন' }).tap();
  const form = page.getByRole('dialog');
  await form.locator('input[name="name.en"]').fill('Test Teacher');
  await form.locator('input[name="name.bn"]').fill('পরীক্ষামূলক শিক্ষক');
  await form.locator('input[name="institutionalId"]').fill('TCH-9100');
  await form.locator('input[name="title.en"]').fill('Assistant teacher');
  await form.locator('input[name="title.bn"]').fill('সহকারী শিক্ষক');
  await form.locator('button[type=submit]').tap();
  await expect(form).toBeHidden();
  await openReady(page, '/bn/admin/people');
  await page.getByRole('searchbox').fill('TCH-9100');
  await expect(page.getByText('পরীক্ষামূলক শিক্ষক').first()).toBeVisible();
});
