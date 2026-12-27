import { expect, test } from '@playwright/test';
import { horizontalOverflow, openReady, responds, setDemo } from './helpers';

test.beforeEach(async ({ context }) => setDemo(context, { account: 'usr_nasrin' }));

const next = '2026-11-17~routine-c9-b-2~c9-b-2-5';

test('attendance is taken with one thumb, in Bangla', async ({ page }) => {
  await openReady(page, '/bn/teacher');
  const main = page.getByRole('main');
  const open = main.getByRole('link', { name: 'ক্লাস খুলুন' });
  // The one obvious thing to do is on the first screen.
  expect((await open.boundingBox())!.y).toBeLessThan(560);
  await open.tap();
  await expect(page).toHaveURL(new RegExp(`classroom/${next}`));
  await main.getByRole('link', { name: 'হাজিরা নিন' }).tap();
  await expect(page).toHaveURL(new RegExp(`attendance/${next}`));
  await responds(page);

  const rows = main.getByRole('group').filter({ has: page.locator('[data-status]') });
  await rows.nth(0).locator('[data-status=present]').tap();
  await rows.nth(1).locator('[data-status=absent]').tap();
  await rows.nth(2).locator('[data-status=late]').tap();
  await main.getByRole('button', { name: /জনকে উপস্থিত দিন/ }).tap();
  const review = main.getByRole('button', { name: 'মিলিয়ে দেখুন' });
  // It stays in reach wherever the list is.
  await expect(review).toBeInViewport();
  await rows.nth(8).scrollIntoViewIfNeeded();
  await expect(review).toBeInViewport();
  await review.tap();
  const check = page.getByRole('dialog');
  await expect(check.getByText('সামিয়া করিম')).toBeVisible();
  await check.getByRole('button').last().tap();
  await expect(check).toBeHidden();
  await expect(rows).toHaveCount(0);
  await expect(main.getByText('নাসরিন জাহান').first()).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

for (const path of [
  '/teacher',
  '/teacher/classes/c9-b',
  `/teacher/classroom/${next}`,
  `/teacher/attendance/${next}`,
  '/teacher/attendance',
  '/teacher/attendance/history?tab=reports',
]) {
  test(`every control on ${path} is at least 44px tall`, async ({ page }) => {
    await openReady(page, `/en${path}`);
    const small = await page
      .locator('header button, main button, nav a, nav button')
      .evaluateAll((nodes) =>
        nodes
          .map((node) => ({ height: node.getBoundingClientRect().height, name: node.textContent }))
          .filter(({ height }) => height > 0 && height < 43.99)
          .map(({ height, name }) => `${name}: ${height}`),
      );
    expect(small).toEqual([]);
  });
}
