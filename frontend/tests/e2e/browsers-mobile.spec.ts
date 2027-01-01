import { expect, test } from '@playwright/test';
import { openDraft, planPaper } from './ai-journey';
import { openAs } from './discipline-journey';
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

test('attendance is taken by touch', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_nasrin' });
  await openReady(page, '/bn/teacher/attendance/2026-11-17~routine-c9-b-2~c9-b-2-5');
  const main = page.getByRole('main');
  await main.locator('[data-status=absent]').nth(1).tap();
  await main.getByRole('button', { name: /জনকে উপস্থিত দিন/ }).tap();
  await main.getByRole('button', { name: 'মিলিয়ে দেখুন' }).tap();
  const check = page.getByRole('dialog');
  await expect(check.getByText('সামিয়া করিম')).toBeVisible();
  await check.getByRole('button').last().tap();
  await expect(check).toBeHidden();
  await expect(main.locator('[data-status]')).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('corrective work is reviewed by touch', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_nasrin' });
  await openReady(page, '/bn/teacher/classroom/2026-11-17~routine-c9-b-2~c9-b-2-5');
  const open = page.getByRole('main').getByRole('button', { name: 'কাজ যাচাই করুন' });
  await open.tap();
  const form = page.getByRole('dialog');
  await form.getByRole('radio').first().tap();
  await form.locator('button[type=submit]').tap();
  await expect(form).toBeHidden();
  await expect(open).toHaveCount(0);
});

test('a simulated AI paper is planned by touch', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/questions');
  await planPaper(page, { official: false });
  await page.getByRole('main').getByRole('button', { name: 'Write the draft' }).tap();
  await openDraft(page);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});
