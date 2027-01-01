import { expect, test, type Page } from '@playwright/test';
import { main, openAs } from './discipline-journey';
import { horizontalOverflow, openReady, setDemo } from './helpers';
import { keeper, money, payInCash } from './inventory-journey';

const narrow = { width: 320, height: 640 };

const starts = [
  ['/admin', 'usr_farhana'],
  ['/student', 'usr_tahmid'],
  ['/guardian', 'usr_shirin'],
  ['/teacher', 'usr_nasrin'],
  ['/finance', 'usr_jahangir'],
  ['/inventory/sell', 'usr_selina'],
  ['/hr', 'usr_anis'],
] as const;

for (const locale of ['en', 'bn'])
  for (const [path, account] of starts) {
    test(`/${locale}${path} fits 320px and shows the whole name of the school`, async ({
      page,
      context,
    }) => {
      await setDemo(context, { account });
      await page.setViewportSize(narrow);
      await openReady(page, `/${locale}${path}`);
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      const name = page
        .getByRole('banner')
        .getByText(locale === 'en' ? 'Rajarbag Police Lines' : /^রাজারবাগ পুলিশ লাইন্\u200c?স$/)
        .first();
      const cut = await name.evaluate((node) => ({
        sideways: node.scrollWidth - node.clientWidth,
        below: node.scrollHeight - node.clientHeight,
      }));
      expect(cut.sideways).toBeLessThanOrEqual(1);
      expect(cut.below).toBeLessThanOrEqual(3);
    });
  }

test('the tabs of a section say on which side they go on', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin/students');
  const row = main(page).locator('.scroll-row').first();
  await expect(row).toHaveAttribute('data-more', 'after');
  await row.evaluate((node) => node.scrollTo({ left: node.scrollWidth }));
  await expect(row).toHaveAttribute('data-more', 'before');
  // The open tab is in view after a visit to the last one.
  await row.getByRole('link').last().tap();
  const open = main(page).locator('.scroll-row [aria-current=page]');
  await expect(open).toHaveCount(1);
  await expect(open).toBeInViewport({ ratio: 1 });
});

const bar = (page: Page) => main(page).getByRole('button', { name: /Go to cart/ });

test('the sum stays in sight while goods are chosen, and leads to the payment', async ({
  page,
}) => {
  await openAs(page, keeper, '/en/inventory/sell');
  // The keyboard of the phone stays closed over the goods.
  await expect(main(page).getByRole('searchbox', { name: 'Search or scan' })).not.toBeFocused();
  await expect(bar(page)).toHaveCount(0);
  const badge = main(page)
    .getByRole('button', { name: /School badge/ })
    .first();
  await badge.tap();
  await badge.tap();
  await expect(bar(page)).toBeInViewport({ ratio: 1 });
  await expect(bar(page)).toContainText(money(12_000));
  await expect(badge).toContainText('2 in the cart');
  await bar(page).tap();
  const counter = main(page).getByRole('group', { name: 'Cart and payment' });
  await expect(counter).toBeFocused();
  await expect(counter.getByText('School badge').first()).toBeInViewport();
  // Without the cash the question stays closed, and the cursor goes to what is missing.
  await counter.getByRole('button', { name: /Check and pay/ }).tap();
  await expect(main(page).getByLabel('Cash received')).toBeFocused();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await payInCash(page, '200');
  await expect(main(page).getByText(`${money(12_000)} paid`)).toBeVisible();
});

test('a phone does not enlarge the page for a field', async ({ page }) => {
  await openReady(page, '/en/login');
  const sizes = await page
    .locator('main input')
    .evaluateAll((nodes) => nodes.map((node) => parseFloat(getComputedStyle(node).fontSize)));
  expect(sizes.length).toBeGreaterThan(0);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
});

test('text at twice its size stays on the page', async ({ page, context }) => {
  await page.setViewportSize({ width: 640, height: 900 });
  for (const [path, account] of starts) {
    await context.clearCookies({ name: 'zs_demo_account' });
    await setDemo(context, { account });
    await openReady(page, `/en${path}`);
    await page.addStyleTag({ content: 'html { font-size: 200% !important }' });
    expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
  }
});
