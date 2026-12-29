import { expect, test } from '@playwright/test';
import { openReady, responds, setDemo } from './helpers';

test.beforeEach(async ({ context }) => setDemo(context, { account: 'usr_farhana' }));

test('sends a teacher to an uncovered class', async ({ page }) => {
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: 'Send a teacher to Class 10, Section A' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Send teacher' }).click();
  await expect(dialog.getByText('Choose a teacher')).toBeVisible();
  await dialog.getByRole('radio', { name: /Golam Mostafa/ }).click();
  await dialog.getByRole('button', { name: 'Send teacher' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('12 of 14 classes have a teacher')).toBeVisible();
  await expect(page.getByRole('heading', { name: '2 classes have no teacher' })).toBeVisible();
});

test('approves one request and declines another with a reason', async ({ page }) => {
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: 'Approve: Casual leave, 2 days' }).click();
  await expect(page.getByText('Approved: Casual leave, 2 days')).toBeVisible();

  await page.getByRole('button', { name: 'Decline: New admission, Class 9' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Decline' }).click();
  await expect(dialog.getByText('Write a reason so Shirin Rahman knows why')).toBeVisible();
  await dialog.getByLabel('Reason').fill('Two documents are missing');
  await dialog.getByRole('button', { name: 'Decline' }).click();
  await expect(page.getByText('Declined: New admission, Class 9')).toBeVisible();

  await page.getByRole('link', { name: 'View all: Approvals' }).click();
  await expect(page.getByText('1 to 6 of 7')).toBeVisible();
  await page.getByRole('tab', { name: 'Declined' }).click();
  await expect(page.getByText('Reason: Two documents are missing')).toBeVisible();
});

test('publishes a notice', async ({ page }) => {
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: 'Publish a notice' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Publish on')).toHaveValue('2026-11-17');
  await dialog.getByRole('button', { name: 'Publish notice' }).click();
  await expect(dialog.getByText('Write a title')).toBeVisible();
  await dialog.getByLabel('Title').fill('Sports day moved');
  await dialog.getByLabel('Message').fill('It is now on 3 December.');
  await dialog.getByRole('combobox', { name: 'Who should see it' }).click();
  await page.getByRole('option', { name: 'Guardians' }).click();
  await dialog.getByRole('button', { name: 'Publish notice' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Sports day moved' })).toBeVisible();
});

test('reads the chart by keyboard and as a table', async ({ page }) => {
  await openReady(page, '/en/admin');
  const chart = page.getByRole('slider');
  await chart.focus();
  await page.keyboard.press('Home');
  await expect(chart).toHaveAttribute('aria-valuetext', /2 Nov/);
  await page.getByRole('button', { name: 'Show as table' }).click();
  await expect(
    page.getByRole('table', { name: 'Student attendance' }).getByRole('row'),
  ).toHaveCount(13);
});

test('downloads attendance', async ({ page }) => {
  await openReady(page, '/en/admin');
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download attendance' }).click();
  expect((await file).suggestedFilename()).toBe('attendance-all-2026-11-17.csv');
});

test('marks notifications as read', async ({ page }) => {
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: 'Notifications, 3 unread' }).click();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(
    page.getByRole('button', { name: 'Notifications, none unread', includeHidden: true }),
  ).toBeAttached();
});

test('finds a page with the keyboard', async ({ page }) => {
  await openReady(page, '/en/admin');
  await expect(page.getByText('5,284', { exact: true })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByPlaceholder('Find a page or action').fill('appro');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/en/admin/approvals');
});

test('remembers a collapsed menu', async ({ page }) => {
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: 'Collapse menu' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Expand menu' })).toBeVisible();
});

test('switches language and keeps the page', async ({ page }) => {
  await openReady(page, '/en/admin/approvals');
  await page.getByRole('button', { name: 'Change language to Bangla' }).click();
  await expect(page).toHaveURL('/bn/admin/approvals');
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  await expect(page.getByRole('heading', { name: 'অনুমোদন', level: 1 })).toBeVisible();
});

test('switches between authorised workspaces', async ({ page }) => {
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: /Workspace School administration/ }).click();
  await page.getByRole('menuitemradio', { name: 'HR and staff' }).click();
  await expect(page).toHaveURL('/en/hr');
  // Phase 10 built it. Until then an introduction stood here.
  await expect(page.getByRole('heading', { name: 'HR today', level: 1 })).toBeVisible();
});

test('demo controls change the account and the school', async ({ page }) => {
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: 'Demo controls' }).click();
  await page.getByRole('combobox', { name: 'School' }).click();
  await page.getByRole('option', { name: 'Shapla Model School' }).click();
  // Only inside the page: a page that is still arriving holds its text a second time, hidden.
  const students = page.getByRole('main').getByText('1,269', { exact: true });
  await expect(students).toBeVisible();
  await responds(page);
  const primary = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--brand-primary'),
  );
  expect(primary).toBe('#0B6B4F');

  await page.getByRole('button', { name: 'Demo controls' }).click();
  await page.getByRole('combobox', { name: 'Sign in as' }).click();
  await page.getByRole('option', { name: /Subject teacher, Mathematics/ }).click();
  await expect(page).toHaveURL('/en/teacher');
});

test('recovers after the server fails', async ({ page, context }) => {
  await setDemo(context, { network: 'failing' });
  await page.goto('/en/admin');
  await expect(page.getByText('School day could not be loaded')).toBeVisible({ timeout: 15_000 });
  await setDemo(context, { network: 'normal' });
  await page
    .getByRole('region', { name: 'School day' })
    .getByRole('button', { name: 'Try again' })
    .click();
  await expect(page.getByRole('heading', { name: 'Now: Period 4' })).toBeVisible();
});
