import { expect, test } from '@playwright/test';
import { main, openAs } from './discipline-journey';
import { horizontalOverflow, openReady, tablesTooWide } from './helpers';

test.describe.configure({ timeout: 120_000 });
test.beforeEach(({ page }) => page.setDefaultTimeout(20_000));

const pages = [
  '',
  '/approval-centre',
  '/approval-centre?state=approved',
  '/analytics?area=academic',
  '/analytics?area=finance',
  '/analytics?area=staff&period=week',
  '/communications',
  '/communications/new',
  '/communications/ntc_review',
  '/communications/history',
];

for (const locale of ['en', 'bn']) {
  test(`the pages fit a phone: ${locale}`, async ({ page }) => {
    await openAs(page, 'usr_mahbub', `/${locale}/leadership`);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 740 });
      for (const path of pages) {
        await openReady(page, `/${locale}/leadership${path}`);
        expect(await horizontalOverflow(page), `${width} ${path}`).toBeLessThanOrEqual(0);
        expect(await tablesTooWide(page), `${width} ${path}`).toEqual([]);
      }
    }
  });
}

test('a request is approved on a phone with less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAs(page, 'usr_mahbub', '/en/leadership');
  await page.getByRole('navigation').getByRole('link', { name: 'Approvals' }).last().tap();
  await expect(page).toHaveURL(/approval-centre/);
  await openReady(page, '/en/leadership/approval-centre?domain=staff');
  const request = main(page).getByRole('article').filter({ hasText: 'Staff leave' }).first();
  await request.getByRole('button', { name: /^Approve ?:/ }).tap();
  await page
    .getByRole('dialog')
    .or(page.getByRole('alertdialog'))
    .getByRole('button', { name: 'Approve', exact: true })
    .tap();
  await expect(page.getByRole('dialog').or(page.getByRole('alertdialog'))).toBeHidden();
  await expect(main(page).getByRole('article').filter({ hasText: 'Staff leave' })).toHaveCount(0);
});
