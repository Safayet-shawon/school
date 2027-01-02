import { expect, test } from '@playwright/test';
import { dialog, main, openAs } from './discipline-journey';
import { answerOf, openReady } from './helpers';
import { askForState, onboard } from './platform-journey';

const head = 'usr_platform';
const reviewer = 'usr_platform_review';

test('a school is opened in five steps and made active by somebody else', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, head, '/en/platform/tenants');
  await main(page).getByRole('link', { name: 'Open an institution' }).click();
  await onboard(page);
  const path = new URL(page.url()).pathname;
  await expect(main(page).getByText('Trial', { exact: true }).first()).toBeVisible();

  await askForState(page, 'Active', 'The agreement is signed.');
  await openReady(page, `${path}?tab=requests`);
  // Whoever asked can hold every right and still not decide.
  await expect(main(page).getByText(/Another operator with the right/)).toBeVisible();
  await expect(main(page).getByRole('button', { name: /^Approve/ })).toHaveCount(0);

  await openAs(page, reviewer, '/en/platform/approvals?status=pending');
  const entry = main(page).getByRole('listitem').filter({ hasText: 'Halda River School' });
  await entry.getByRole('button', { name: /^Approve/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(entry).toHaveCount(0);

  await openReady(page, `${path}?tab=history`);
  await expect(main(page).getByText('Trial → Active').first()).toBeVisible();
  await openAs(page, head, '/en/platform/invoices?q=Halda');
  await expect(main(page).getByRole('row').filter({ hasText: 'Halda' })).toHaveCount(1);
});

test('a suspended school is closed to its people and keeps its records', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, 'usr_farhana', '/en/admin');
  await openAs(page, head, '/en/platform/tenants/inst_rajarbag');
  await askForState(page, 'Suspended', 'The school asked for a pause.');
  await openAs(page, reviewer, '/en/platform/tenants/inst_rajarbag?tab=requests');
  await main(page)
    .getByRole('button', { name: /^Approve/ })
    .first()
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(main(page).getByText('Suspended', { exact: true }).first()).toBeVisible();
  await openAs(page, 'usr_farhana', '/en/login');
  expect((await answerOf(page, '/students?page=1&pageSize=10')).status).not.toBe(200);
});

test('terms, usage, renewal and payment of a subscription', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, 'usr_platform_billing', '/en/platform/subscriptions/sub_padma');
  await main(page).getByRole('button', { name: 'Change terms' }).click();
  await dialog(page).getByLabel('Discount in percent').fill('25');
  await dialog(page).getByLabel('Reason').fill('Agreed for the second year.');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('25%').first()).toBeVisible();

  await main(page).getByRole('button', { name: 'Simulate usage' }).click();
  await dialog(page).getByRole('radio', { name: 'SMS' }).click();
  await dialog(page).getByLabel('How many').fill('1000000');
  await dialog(page).getByRole('button', { name: 'Add usage' }).click();
  // Above the limit nothing is counted, and the form says why.
  await expect(dialog(page).getByText('This would go above the limit.').first()).toBeVisible();
  await dialog(page).getByLabel('How many').fill('10');
  await dialog(page).getByRole('button', { name: 'Add usage' }).click();
  await expect(dialog(page)).toBeHidden();

  await openReady(page, '/en/platform/invoices?status=overdue');
  await main(page).getByRole('row').nth(1).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/invoices\/pinv_/);
  await main(page).getByRole('button', { name: 'Record a payment' }).click();
  await dialog(page).getByLabel('Reference').fill('DEMO-1');
  await dialog(page).getByRole('button', { name: 'Record payment' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('Paid', { exact: true }).first()).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Record a payment' })).toHaveCount(0);
});

test('the dashboard filters and leads to the records behind a figure', async ({ page }) => {
  await openAs(page, head, '/en/platform');
  await expect(page).toHaveTitle(/Zerosoft26/);
  await main(page)
    .getByRole('link', { name: /^Suspended/ })
    .click();
  await expect(page).toHaveURL(/tenants\?state=suspended/);
  await expect(main(page).getByRole('row')).toHaveCount(2);
  await openReady(page, '/en/platform?months=3');
  await expect(main(page).getByRole('slider', { name: 'AI credits by month' })).toHaveAttribute(
    'aria-valuemax',
    '2',
  );
  const bars = main(page)
    .getByRole('slider', { name: 'AI credits by month' })
    .locator('[style*=height]');
  expect((await bars.last().boundingBox())!.width).toBeGreaterThan(4);
});

test('each operator sees and reaches only what their rights cover', async ({ page }) => {
  await openAs(page, 'usr_platform_support', '/en/platform/tenants');
  await expect(main(page).getByRole('row')).toHaveCount(4);
  await expect(page.getByRole('link', { name: 'Invoices' })).toHaveCount(0);
  await expect(main(page).getByRole('link', { name: 'Open an institution' })).toHaveCount(0);
  for (const path of ['invoices', 'audit', 'operators', 'tenants/new']) {
    await page.goto(`/en/platform/${path}`);
    await expect(page).toHaveURL('/en/unauthorized');
  }
  expect((await answerOf(page, '/platform/tenants/inst_padma')).status).toBe(404);
});

test('the platform and the schools stay apart', async ({ page }) => {
  await openAs(page, head, '/en/platform');
  expect((await answerOf(page, '/students?page=1&pageSize=10')).status).toBe(403);
  await page.goto('/en/admin');
  await expect(page).toHaveURL('/en/unauthorized');

  await openAs(page, 'usr_farhana', '/en/admin');
  await expect(page.getByRole('link', { name: 'Support tickets' })).toHaveCount(0);
  for (const path of ['', '/tenants', '/tenants/inst_rajarbag', '/operators']) {
    await page.goto(`/en/platform${path}`);
    await expect(page).toHaveURL('/en/unauthorized');
  }
  expect((await answerOf(page, '/platform/tenants')).status).toBe(403);
});
