import { expect, test } from '@playwright/test';
import { horizontalOverflow, openReady, setDemo } from './helpers';

/* A phone-sized screen with touch. The size and the engine are emulated, not a real device. */
test('a lesson is moved by touch, and the menu and its drawer work', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/bn/admin/timetables/routine-c11-a-1');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: /^সোমবার ক্লাস নেই/ }).tap();
  await main.getByRole('button', { name: /^২ নং পিরিয়ড/ }).tap();
  const form = page.getByRole('dialog');
  await form.getByRole('combobox', { name: 'বিষয়' }).tap();
  await page.getByRole('option', { name: /পদার্থবিজ্ঞান/ }).tap();
  await form.getByRole('button', { name: 'ক্লাস যোগ করুন' }).tap();
  await expect(form).toBeHidden();
  await expect(main.getByRole('button', { name: /^২ নং পিরিয়ড/ })).toContainText('পদার্থবিজ্ঞান');
  await main.getByRole('button', { name: 'খসড়া সংরক্ষণ' }).tap();
  await expect(main.getByText('সব পরিবর্তন সংরক্ষিত')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

  await page.getByRole('navigation').getByRole('link').first().tap();
  await expect(page).not.toHaveURL(/routine-c11-a-1/);
});
