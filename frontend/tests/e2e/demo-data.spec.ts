import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { openReady, setDemo } from './helpers';

const admin = 'usr_farhana';

async function publish(page: Page, title: string, audience: string, date?: string) {
  await openReady(page, '/en/admin/notices');
  await page.getByRole('button', { name: 'Publish a notice' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Publish on')).toHaveValue('2026-11-17');
  await dialog.getByLabel('Title').fill(title);
  await dialog.getByLabel('Message').fill('Details follow.');
  await dialog.getByRole('combobox', { name: 'Who should see it' }).click();
  await page.getByRole('option', { name: audience }).click();
  if (date) await dialog.getByLabel('Publish on').fill(date);
  await dialog.getByRole('button', { name: 'Publish notice' }).click();
  await expect(dialog).toBeHidden();
}

async function openAs(context: BrowserContext, page: Page, account: string, path: string) {
  await setDemo(context, { account });
  await openReady(page, path);
}

test('changes survive a reload, another account and another school until a reset', async ({
  page,
  context,
}) => {
  await openAs(context, page, admin, '/en/admin/approvals');
  // The row leaves before the server has answered, so wait for the answer as well.
  const saved = page.waitForResponse((response) => response.url().endsWith('/decision'));
  await page.getByRole('button', { name: 'Approve: Casual leave, 2 days' }).click();
  await expect(page.getByText('1 to 6 of 8')).toBeVisible();
  expect((await saved).ok()).toBe(true);
  await openReady(page, '/en/admin/approvals');
  await expect(page.getByText('1 to 6 of 8')).toBeVisible();

  await openAs(context, page, 'usr_mahbub', '/en/admin/approvals');
  await expect(page.getByText('1 to 6 of 8')).toBeVisible();

  await setDemo(context, { tenant: 'shapla' });
  await openAs(context, page, admin, '/en/admin/approvals');
  await expect(page.getByText('1 to 6 of 9')).toBeVisible();

  await setDemo(context, { tenant: 'rajarbag' });
  await openReady(page, '/en/admin/approvals');
  await page.getByRole('button', { name: 'Demo controls' }).click();
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await page.getByRole('button', { name: 'Reset now' }).click();
  await expect(page.getByText('1 to 6 of 9')).toBeVisible();
});

test('a decision is saved even if the page reloads at once', async ({ page, context }) => {
  await openAs(context, page, admin, '/en/admin/approvals');
  await page.getByRole('button', { name: 'Approve: Casual leave, 2 days' }).click();
  await expect(page.getByText('1 to 6 of 8')).toBeVisible();
  await page.reload();
  await expect(async () => {
    await page.reload();
    await expect(page.getByText('1 to 6 of 8')).toBeVisible({ timeout: 2000 });
  }).toPass();
});

test('a notice reaches only the people it is for', async ({ page, context }) => {
  await setDemo(context, { account: admin });
  await publish(page, 'Book list for guardians', 'Guardians');
  const heading = page.getByRole('heading', { name: 'Book list for guardians' });
  await expect(heading).toBeVisible();

  await openAs(context, page, 'usr_shirin', '/en/guardian/notices');
  await expect(heading).toBeVisible();
  for (const [account, path] of [
    ['usr_tahmid', '/en/student/notices'],
    ['usr_nasrin', '/en/teacher/notices'],
  ] as const) {
    await openAs(context, page, account, path);
    await expect(page.getByRole('article').first()).toBeVisible();
    await expect(heading).toHaveCount(0);
  }
});

test('a scheduled notice is marked for its author and hidden from readers', async ({
  page,
  context,
}) => {
  await setDemo(context, { account: admin });
  await publish(page, 'Sports day', 'Everyone', '2026-12-03');
  await expect(
    page.getByRole('article').filter({ hasText: 'Sports day' }).getByText('Scheduled'),
  ).toBeVisible();

  await openAs(context, page, 'usr_tahmid', '/en/student/notices');
  await expect(page.getByRole('article').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sports day' })).toHaveCount(0);
});

test('reading notifications does not mark them for anyone else', async ({ page, context }) => {
  await openAs(context, page, admin, '/en/admin');
  await page.getByRole('button', { name: 'Notifications, 3 unread' }).click();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeHidden();

  await openAs(context, page, 'usr_mahbub', '/en/leadership');
  await page.getByRole('button', { name: /Notifications, [1-9]\d* unread/ }).click();
  // The leadership workspace has no approvals page, so the link opens the one that exists.
  await page.getByRole('link', { name: /asked for leave/ }).click();
  await expect(page).toHaveURL('/en/admin/approvals');

  await openAs(context, page, admin, '/en/admin');
  await expect(page.getByRole('button', { name: 'Notifications, none unread' })).toBeVisible();
});

test('a delegated administrator sees only what was delegated', async ({ page, context }) => {
  await openAs(context, page, 'usr_kamrul', '/en/admin');
  await expect(page.getByRole('heading', { name: 'Student attendance' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Send a teacher/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publish a notice' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Approvals/ })).toHaveCount(0);
  await page.goto('/en/admin/approvals');
  await expect(page).toHaveURL('/en/unauthorized');
});

test('platform staff have no school pages', async ({ page, context }) => {
  await openAs(context, page, 'usr_platform', '/en/platform');
  await expect(page.getByRole('button', { name: /^Notifications/ })).toHaveCount(0);
  for (const path of ['/en/platform/notices', '/en/admin', '/en/student']) {
    await page.goto(path);
    await expect(page).toHaveURL('/en/unauthorized');
  }
});

test('a page notices when another tab changed the person', async ({ page, context }) => {
  await openAs(context, page, admin, '/en/admin');
  await setDemo(context, { account: 'usr_kamrul' });
  await page.getByRole('button', { name: 'Morning' }).click();
  await expect(page.getByRole('button', { name: 'Publish a notice' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Student attendance' })).toBeVisible();
});
