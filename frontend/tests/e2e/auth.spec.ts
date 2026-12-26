import { expect, test } from '@playwright/test';
import { openReady, setDemo } from './helpers';

test('explains empty fields, a wrong password, then signs in', async ({ page }) => {
  await page.goto('/en/login');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Enter your institutional ID')).toBeVisible();
  await expect(page.getByLabel('Institutional ID')).toBeFocused();

  await page.getByLabel('Institutional ID').fill('adm-1001');
  await page.getByLabel('Password', { exact: true }).fill('nope');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('The ID or password is not correct.')).toBeVisible();

  await page.getByLabel('Password', { exact: true }).fill('demo-pass-2026');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/en/admin');
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
});

test('fills the form from a demo account', async ({ page }) => {
  await page.goto('/en/login');
  await page.getByRole('combobox', { name: 'Sign in as' }).click();
  await page.getByRole('option', { name: /Accounts officer/ }).click();
  await expect(page.getByLabel('Institutional ID')).toHaveValue('ACC-1007');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/en/finance');
});

test('recovers a password', async ({ page }) => {
  await page.goto('/en/forgot-password');
  await page.getByLabel('Institutional ID').fill('TCH-2041');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByRole('heading', { name: 'Enter the code' })).toBeFocused();
  await page.getByLabel('6-digit code').fill('111111');
  await page.getByLabel('New password').fill('a-new-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('That code is not correct.')).toBeVisible();
  await page.getByLabel('6-digit code').fill('246810');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('heading', { name: 'Password changed' })).toBeVisible();
});

test('sends strangers to sign in and other roles to the no-access page', async ({
  page,
  context,
}) => {
  await page.goto('/en/admin');
  await expect(page).toHaveURL('/en/login');
  await setDemo(context, { account: 'usr_tahmid' });
  await page.goto('/en/admin');
  await expect(page).toHaveURL('/en/unauthorized');
  await page.getByRole('link', { name: 'Go to my workspace' }).click();
  await expect(page).toHaveURL('/en/student');
});

test('a session that ends mid-use leads to the expired page', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin');
  await context.clearCookies({ name: 'zs_demo_account' });
  await page.getByRole('button', { name: 'Morning' }).click();
  await expect(page).toHaveURL('/en/session-expired');
});

test('signs out', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: /Your account/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL('/en/login');
  await page.goto('/en/admin');
  await expect(page).toHaveURL('/en/login');
});

test('never puts a password in the address before scripts run', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of ['/en/login', '/en/forgot-password']) {
    await page.goto(path);
    await expect(page.locator('form')).toHaveAttribute('method', 'post');
    await expect(page.locator('form button[type="submit"]')).toBeDisabled();
  }
  await context.close();
});

for (const tenant of ['rajarbag', 'shapla', 'meghna']) {
  test(`every demo account at ${tenant} can sign in`, async ({ page, context }) => {
    test.setTimeout(120_000);
    await setDemo(context, { tenant });
    const picker = page.getByRole('combobox', { name: 'Sign in as' });
    await openReady(page, '/en/login');
    await picker.click();
    await expect(page.getByRole('option').first()).toBeVisible();
    const count = await page.getByRole('option').count();
    expect(count).toBeGreaterThan(5);
    for (let index = 0; index < count; index += 1) {
      await context.clearCookies({ name: 'zs_demo_account' });
      await openReady(page, '/en/login');
      await picker.click();
      await page.getByRole('option').nth(index).click();
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(page).not.toHaveURL(/login/);
      await expect(page).not.toHaveURL(/unauthorized/);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
  });
}

test('signs in even if the connection drops after the page has loaded', async ({
  page,
  context,
}) => {
  await page.goto('/en/login');
  await page.waitForLoadState('networkidle');
  await page.route(/_next\/static/, (route) => route.abort());
  await page.getByLabel('Institutional ID').fill('ADM-1001');
  await page.getByLabel('Password', { exact: true }).fill('demo-pass-2026');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect
    .poll(async () => (await context.cookies()).some(({ name }) => name === 'zs_demo_account'))
    .toBe(true);
});
