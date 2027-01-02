import { expect, test } from '@playwright/test';
import { dialog, main, openAs } from './discipline-journey';
import { horizontalOverflow, openReady, tablesTooWide } from './helpers';
import { onboard } from './platform-journey';

const pages = [
  '',
  '/tenants',
  '/tenants/new',
  '/tenants/inst_padma',
  '/tenants/inst_padma?tab=setup',
  '/tenants/inst_padma?tab=requests',
  '/approvals',
  '/subscriptions',
  '/subscriptions/sub_padma',
  '/invoices',
  '/plans',
  '/tickets',
  '/tickets/tkt_1043',
  '/operations',
  '/operators',
  '/audit',
];

for (const language of ['en', 'bn']) {
  test(`every page fits a phone (${language})`, async ({ page }) => {
    test.setTimeout(180_000);
    const missing: string[] = [];
    page.on('console', (message) => {
      if (/MISSING_MESSAGE|FORMATTING_ERROR/.test(message.text())) missing.push(message.text());
    });
    await openAs(page, 'usr_platform', `/${language}/platform`);
    for (const path of pages) {
      await openReady(page, `/${language}/platform${path}`);
      expect.soft(await horizontalOverflow(page), `${path} is too wide`).toBeLessThanOrEqual(0);
      expect.soft(await tablesTooWide(page), path).toEqual([]);
      const small = await main(page)
        .locator('button, input:not([type=hidden]), [role=combobox]')
        .evaluateAll((nodes) =>
          nodes.flatMap((node) => {
            const box = node.getBoundingClientRect();
            const mark = /checkbox|radio/.test(node.getAttribute('role') ?? '');
            return !mark && box.height > 0 && box.height < 43.5
              ? [`${node.textContent || node.getAttribute('aria-label')}: ${box.height}`]
              : [];
          }),
        );
      expect.soft(small, `${path} has small controls`).toEqual([]);
    }
    expect(missing).toEqual([]);
  });
}

test('a school is opened on a phone', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, 'usr_platform_onboarding', '/en/platform/tenants/new');
  await onboard(page);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('a payment is recorded on a phone', async ({ page }) => {
  await openAs(page, 'usr_platform_billing', '/en/platform/invoices?status=overdue');
  await main(page).getByRole('link', { name: /\d/ }).first().click();
  await main(page).getByRole('button', { name: 'Record a payment' }).click();
  await dialog(page).getByLabel('Reference').fill('DEMO-2');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await dialog(page).getByRole('button', { name: 'Record payment' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('Paid', { exact: true }).first()).toBeVisible();
});
